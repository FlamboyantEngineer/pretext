// Runs in the browser, bundled by check.ts: lays the corpus out with one build of Pretext under one
// engine profile, three ways, and gives each paragraph's lines and each pass's time.

type Pretext = typeof import('../../src/layout.ts')
type Way = { start: (pretext: Pretext) => void, select: (pretext: Pretext, editor: number) => void }
export type TurnsOptions = { url: string, engine: 'blink' | 'gecko' | 'webkit' | 'native', count: number, passes: number, width: number }
export type TurnsResult = { times: Record<string, number[]>, calls: Record<string, number[]>, lines: Record<string, string[]> }

// Words of several scripts, with numbers, emoji, soft hyphens and a URL, so the caches hold what an
// editor's paragraphs hold.
const WORDS = [
  'the', 'quiet', 'river', 'carried', 'a', 'small', 'boat', 'past', 'harbour', 'lights', 'into', 'evening',
  'measurement', 'over­whelming', 'state-of-the-art', 'co-operate', 'naïve', 'café', 'Zürich', 'déjà',
  'résumé', 'Ελλάδα', 'Москва', 'привет', 'мир', 'שלום', 'עולם', 'مرحبا', 'بالعالم', 'हिन्दी', 'नमस्ते',
  '日本語', 'テキスト', 'かな', '中文', '排版', '한국어', '문장', 'ไทย', 'ภาษา', '😀', '👍🏽', '2026', '3.14159',
  '(brackets)', '“quoted”', 'https://example.com/a/b?c=1', 'x²', '—', '…',
]

function corpus(count: number, seed: number): string[] {
  let state = seed
  const next = (): number => (state = (state * 1103515245 + 12345) % 2147483648) / 2147483648
  const paragraphs: string[] = []
  for (let i = 0; i < count; i++) {
    const length = 12 + Math.floor(next() * 60)
    const words: string[] = []
    for (let w = 0; w < length; w++) words.push(WORDS[Math.floor(next() * WORDS.length)]!)
    paragraphs.push(words.join(next() < 0.1 ? '  ' : ' '))
  }
  return paragraphs
}

// The texts the width sources were asked to measure, which only a cache Pretext lost makes it ask again.
let calls = 0

// A width source as an editor makes one: a Canvas measuring unhinted, counting what it measures.
function unhinted(): OffscreenCanvasRenderingContext2D {
  const context = new OffscreenCanvas(1, 1).getContext('2d')
  if (context === null) throw new Error('no 2D context')
  context.textRendering = 'geometricPrecision'
  const measure = context.measureText.bind(context)
  context.measureText = (text: string) => {
    calls++
    return measure(text)
  }
  return context
}

// Two editors' sources: each makes contexts its own way, as two measurers do.
const first = (): OffscreenCanvasRenderingContext2D => unhinted()
const second = (): OffscreenCanvasRenderingContext2D => unhinted()

// Each way lays out every paragraph twice, once for each editor, in the order the editors take
// turns: paragraph i in the first, then in the second. An editor selects its width source and
// language before it lays out, as two editors sharing the module must; one editor alone selects them
// once, so `one` is the cost the other two should come near.
const WAYS: Record<string, Way> = {
  one: { start: p => { p.setMeasureContext(first); p.setLocale('en') }, select: () => {} },
  sources: { start: p => p.setLocale('en'), select: (p, editor) => p.setMeasureContext(editor === 0 ? first : second) },
  languages: { start: p => p.setMeasureContext(first), select: (p, editor) => p.setLocale(editor === 0 ? 'en' : 'de') },
}

async function runTurns({ url, engine, count, passes, width }: TurnsOptions): Promise<TurnsResult> {
  const pretext = await (import(url) as Promise<Pretext>)
  const paragraphs = corpus(count, 7)
  const fonts = ['16px serif', '16px sans-serif']
  const lay = (text: string, font: string): string =>
    pretext.layoutWithLines(pretext.prepareWithSegments(text, font), width, 20).lines.map(line => line.text).join('\n')
  const result: TurnsResult = { times: {}, calls: {}, lines: {} }
  pretext.setEngine(engine === 'native' ? undefined : engine)
  for (const [name, way] of Object.entries(WAYS)) {
    pretext.clearCache()
    way.start(pretext)
    const times: number[] = []
    const counts: number[] = []
    for (let pass = 0; pass < passes; pass++) {
      const lines: string[] = []
      calls = 0
      const start = performance.now()
      for (let i = 0; i < paragraphs.length; i++) {
        for (let editor = 0; editor < 2; editor++) {
          way.select(pretext, editor)
          lines.push(lay(paragraphs[i]!, fonts[i % 2]!))
        }
      }
      times.push(performance.now() - start)
      counts.push(calls)
      result.lines[name] ??= lines
    }
    result.times[name] = times
    result.calls[name] = counts
  }
  pretext.setMeasureContext()
  pretext.setLocale()
  pretext.setEngine()
  return result
}

Reflect.set(globalThis, 'runTurns', runTurns)
