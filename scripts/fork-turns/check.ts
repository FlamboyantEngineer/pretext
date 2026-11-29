// Two width sources or two languages used by turns, as two editors on one page use them: checks in
// real browsers that the candidate (this checkout's src/) breaks every line as a base build does and
// as one width source does, and times both builds.
//
//   bun scripts/fork-turns/check.ts [--base <git ref>] [--browsers chromium,firefox,webkit]
//                                   [--count 600] [--passes 5] [--json <file>]
//
// It needs Playwright and the browsers it names (`bun add --no-save playwright`, then
// `bunx playwright install`); CHROMIUM_PATH names another Chromium. A pass lays out every paragraph
// once for each of two editors, in turns; the first pass measures, the later ones find their widths
// cached. It fails where a line differs, or where the candidate's width sources are asked to measure
// anything in a later pass with two sources or two languages, or more in its first pass than twice
// what one source measures: counts, not times, which a shared runner makes too noisy to gate on. Times
// are printed.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import type { TurnsOptions, TurnsResult } from './page.ts'

// What this script uses of Playwright, which the repository doesn't depend on.
type Page = {
  route: (url: string, handler: (route: Route) => Promise<void>) => Promise<void>
  goto: (url: string) => Promise<unknown>
  addScriptTag: (options: { content: string }) => Promise<unknown>
  evaluate: <R, A>(fn: (arg: A) => R | Promise<R>, arg: A) => Promise<R>
}
type Route = { request: () => { url: () => string }, fulfill: (response: { contentType: string, body: string }) => Promise<void> }
type Browser = { newPage: () => Promise<Page>, version: () => string, close: () => Promise<void> }
type BrowserType = { launch: (options: { executablePath?: string }) => Promise<Browser> }
type Row = { engine: string, way: string, base: { first: number, later: number }, candidate: { first: number, later: number } }

const ROOT = resolve(import.meta.dir, '../..')
const args = process.argv.slice(2)
function option(name: string, fallback: string): string {
  const at = args.indexOf(`--${name}`)
  return at === -1 ? fallback : args[at + 1] ?? fallback
}
const base = option('base', 'origin/main')
const browsers = option('browsers', 'chromium').split(',')
const count = Number(option('count', '600'))
const passes = Number(option('passes', '5'))
const jsonOut = option('json', '')
const engines = ['blink', 'gecko', 'webkit', 'native'] as const
const BUILDS = ['candidate', 'base'] as const

const work = mkdtempSync(join(tmpdir(), 'fork-turns-'))
function bundle(entry: string, out: string, format: 'esm' | 'iife'): string {
  execFileSync('bun', ['build', entry, `--format=${format}`, '--target=browser', `--outfile=${out}`], { stdio: 'pipe' })
  return readFileSync(out, 'utf8')
}
const baseTree = join(work, 'base')
execFileSync('git', ['-C', ROOT, 'worktree', 'add', '--detach', baseTree, base], { stdio: 'pipe' })
const builds: Record<string, string> = {
  base: bundle(join(baseTree, 'src/layout.ts'), join(work, 'base.js'), 'esm'),
  candidate: bundle(join(ROOT, 'src/layout.ts'), join(work, 'candidate.js'), 'esm'),
}
execFileSync('git', ['-C', ROOT, 'worktree', 'remove', '--force', baseTree], { stdio: 'pipe' })
const pageScript = bundle(join(import.meta.dir, 'page.ts'), join(work, 'page.js'), 'iife')

const median = (values: number[]): number => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!
const playwright = createRequire(import.meta.url)('playwright') as Record<string, BrowserType>
const report: Record<string, { version: string, rows: Row[] }> = {}
const failures: string[] = []

for (const name of browsers) {
  const type = playwright[name]
  if (type === undefined) throw new Error(`Playwright has no browser ${name}`)
  const chromiumPath = process.env['CHROMIUM_PATH']
  const browser = await type.launch(name === 'chromium' && chromiumPath !== undefined ? { executablePath: chromiumPath } : {})
  const page = await browser.newPage()
  await page.route('https://turns.test/**', async route => {
    const path = new URL(route.request().url()).pathname.slice(1)
    const body = path === '' ? '<!doctype html><html lang="en"><body></body></html>' : builds[path.replace(/\.js$/, '')]
    if (body === undefined) throw new Error(`no build ${path}`)
    await route.fulfill({ contentType: path === '' ? 'text/html' : 'text/javascript', body })
  })
  await page.goto('https://turns.test/')
  await page.addScriptTag({ content: pageScript })
  const rows: Row[] = []
  for (const engine of engines) {
    const got: Partial<Record<(typeof BUILDS)[number], TurnsResult>> = {}
    // Each build in a module instance of its own.
    for (const build of BUILDS) {
      const options: TurnsOptions = { url: `https://turns.test/${build}.js`, engine, count, passes, width: 300 }
      got[build] = await page.evaluate(
        async (o: TurnsOptions) => await (Reflect.get(globalThis, 'runTurns') as (o: TurnsOptions) => Promise<TurnsResult>)(o),
        options,
      )
    }
    const candidate = got.candidate!
    const baseline = got.base!
    for (const way of Object.keys(candidate.lines)) {
      const lines = candidate.lines[way]!
      const differ = lines.findIndex((text, i) => text !== baseline.lines[way]![i])
      if (differ !== -1) failures.push(`${name} ${engine} ${way}: paragraph ${differ >> 1} breaks otherwise than in the base build`)
      const own = lines.findIndex((text, i) => text !== candidate.lines['one']![i])
      if (own !== -1 && way === 'sources') failures.push(`${name} ${engine}: paragraph ${own >> 1} breaks otherwise with two sources than with one`)
      const timesOf = (result: TurnsResult): { first: number, later: number } => {
        const times = result.times[way]!
        return { first: times[0]!, later: median(times.slice(1)) }
      }
      rows.push({ engine, way, base: timesOf(baseline), candidate: timesOf(candidate) })
    }
    const one = candidate.calls['one']![0]!
    for (const way of ['sources', 'languages']) {
      const [first = 0, ...later] = candidate.calls[way]!
      const again = later.reduce((sum, count) => sum + count, 0)
      if (again > 0) failures.push(`${name} ${engine} ${way}: ${again} texts measured again in later passes`)
      if (first > 2 * one) failures.push(`${name} ${engine} ${way}: ${first} texts measured in the first pass, against ${one} with one source`)
    }
  }
  const version = browser.version()
  await browser.close()
  report[name] = { version, rows }
  console.log(`\n${name} ${version}: ${count} paragraphs, two editors, ms (first pass / median later pass)`)
  console.log('engine  way        base first  base later  cand first  cand later')
  const cell = (value: number): string => value.toFixed(1).padStart(10)
  for (const row of rows) {
    console.log(`${row.engine.padEnd(7)} ${row.way.padEnd(10)} ${cell(row.base.first)}  ${cell(row.base.later)}  ${cell(row.candidate.first)}  ${cell(row.candidate.later)}`)
  }
}

rmSync(work, { recursive: true, force: true })
if (jsonOut !== '') writeFileSync(jsonOut, JSON.stringify({ base, count, passes, browsers: report, failures }, null, 2))
if (failures.length > 0) {
  console.error(`\n${failures.length} failure(s):\n${failures.join('\n')}`)
  process.exit(1)
}
console.log(`\nEvery line matches the base build and one width source in ${browsers.join(', ')}.`)
