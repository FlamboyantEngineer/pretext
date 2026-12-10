# This fork

`FlamboyantEngineer/pretext` is a fork of [chenglou/pretext](https://github.com/chenglou/pretext). Its fixes land here
first and are offered upstream afterwards. Everything else in this repository is upstream's and is documented there.

## Branches and tags

- `main`: upstream's `main` plus the fork's fixes, each merged by pull request. Upstream is merged into it, never
  rebased under it.
- `release`: one commit per release, holding only the packed package (`package.json`, `dist/`, `src/`, the readme,
  licence and changelog), built, with no lifecycle scripts and no development dependencies. Each release commit's parents
  are the previous release and the `main` commit it was built from, so that source stays reachable.
- `release` is never force-pushed, rewritten or deleted: consumers pin its commits, and each one stays reachable because
  every later release commit has it as a parent.
- `v<version>`: an optional annotated tag on a release commit, for browsing only; nothing installs from a tag. The
  release script tags locally; where tags can't be pushed, the commit pin and the Fork releases notes below are the
  record. Tags are never moved or deleted.

A version is upstream's last release plus `-fe.<n>`, counting the fork's releases on that upstream release: `1.0.0-fe.1`,
`1.0.0-fe.2`, then `1.1.0-fe.1` once `main` holds upstream's 1.1.0.

## Checks

`.github/workflows/fork-check.yml` runs `bun test --parallel`, `bun run check` and `bun run package-smoke-test` on every
pull request and on `main`, and, on Linux and macOS, `scripts/fork-turns/check.ts` in Playwright's Chromium, Firefox and
WebKit: two width sources and two languages used by turns, as two editors on one page use them, must break every line
as `main` does and measure no text twice, which fe.7 did 87,624 times in three passes of 200 paragraphs. Upstream's demo-site workflow (`pages.yml`) runs only in upstream's repository.

## Installing a release

Pin the release commit, not the tag or a branch, so the lockfile and the installed bytes can't move:

```json
"@chenglou/pretext": "github:FlamboyantEngineer/pretext#<release commit>"
```

The package name stays `@chenglou/pretext`, so imports don't change. Because the release commit has no `prepare` or
`prepack` script, npm installs its files as they are: it builds nothing and installs none of the fork's development
tools. The installed `package.json` names the version and, under `forkSource`, the `main` commit it was built from.

## Releasing

From a clean checkout of `main` at the commit to release, with Bun and Node installed:

1. Add the release to the Fork releases section below: its version, what it changes for an app, and the pull requests.
   Commit that to `main` by pull request.
2. Run `scripts/fork-release.sh <version>`. It installs the locked tools, runs `bun test --parallel`, `bun run check`
   and `bun run package-smoke-test`, packs the package (`prepack` builds `dist/`), commits the packed files on `release`
   and tags the commit. It prints the release commit and the pin line.
3. Look at the release commit (`git show --stat release`), then push the branch as a fast-forward:
   `git push origin release` (add `v<version>` where tags can be pushed). Never force it.
4. Check the install in an empty folder: `npm install github:FlamboyantEngineer/pretext#<release commit>` must run no
   script and give `dist/layout.js` and `dist/rich-inline.js`.
5. Bump the pins of the projects that use the fork.

The browser harness (`bun harness`) runs on macOS with pinned browser copies (`harness/README.md`, Setup). A fork
change that can't be run there says so in its pull request and gives the evidence it has instead: `bun test`, the
offline invariants and comparison (`bun harness equal main --offline`) and measurements in Chromium.

## Fork releases

### 1.0.0-fe.1

Release commit: `598bc1c977a62b823ce02530c0da9c2fba5d30da`.

Upstream `main` at 6ed1edd (1.0.0 and its Unreleased changes), released as a built package so installing it runs no
build.

### 1.0.0-fe.2

Release commit: `d12a4bf4e6b0316202651df1368c351509881751`.

Line breaking in Chromium matches Chrome more closely, and the engine inputs can be fixed by the app:

- `setEngine(engine)` gives a named engine's whole profile, for an app that must break lines the same way on every
  machine or in a worker (#3). The readme's "Fonts in a worker" recipe registers the served fonts there.
- Kerning with spaces: a word's kerning against a following space stays on the word, unless `accurateLineEnds` (an
  option and a rich-inline item field) asks for Chrome's placement under justified or centred text and on decorated
  items. Same-font rich-inline items kern across their edges as Chrome shapes them as one run (#4).
- Fit arithmetic: a line fits within one layout unit of the width truncated to units, as in Chrome, and
  `setLayoutScale(scale)` gives the device pixel ratio those units count in. Chrome's rounding of each item's piece of
  a line is not ported yet (#5).

### 1.0.0-fe.3

Release commit: `31379f0a5c27184528b764c9445464c471ca17bb`.

`setMeasureContext(create)` lets the app make the Canvas contexts Pretext measures through, for example under
`textRendering = 'geometricPrecision'`, without which Chrome's Linux headless shell measures hinted whole-pixel widths
(#6).

### 1.0.0-fe.4

Release commit: `ae1e8392df00139a9c793202820d1430e7ffef88`.

`extraWidthEnd`, a rich-inline item field, gives the end side of the item's `extraWidth`. Chrome fits a line that ends
inside a padded `box-decoration-break: clone` span without the span's cloned end edge, so the Chromium profile now does
too; a line the span ends on still fits both edges (#7).

### 1.0.0-fe.5

Release commit: `f20f63ec30d78e99f70036652e6bfb95bcebb79b`.

- F3 ported: in Chromium, a rich line rounds each text item's piece up to the layout unit before the next item, as
  Chrome adds them (`roundsItemPieces`). Line and fragment widths are the rounded ones.
- Under pre-wrap, a preserved space that starts a rich item after other text keeps its kerning with the word after it,
  as Chrome shapes it (#8).

### 1.0.0-fe.6

Release commit: `0ebb1bea26e3f24067ef1ccb6504233af7940716`.

Under `setMeasureContext()`, prediction reads nothing from the page: no emoji calibration span is drawn and measured,
and the language comes only from `setLocale()` (#9).

### 1.0.0-fe.7

Release commit: `8be6407a4f81c6e170530c00c9d7e8353d358a6a`.

Under `setMeasureContext()`, a text segment that starts with digits, punctuation or brackets in right-to-left text is
measured in the script run of the letters around it, as Chrome shapes it: after (or, at the text's start, before) the
nearest letter, less that letter's width. In a font without Hebrew positioning, Chrome draws the digits of `שלום 123`
unkerned, 0.48 px wider than `123` alone at 16 px. Pretext's own contexts measure the segment alone, as before.

### 1.0.0-fe.8

Release commit: `9f55090b266454936e838fbd372b01275469b599`.

Widths are kept for each context factory and language: `setMeasureContext()` and `setLocale()` no longer clear the
caches, so two layouts that take turns with their own contexts or languages, such as two editors on one page, measure
again only text they never measured. Up to eight factory and language pairs are kept, the least recently used going
first; `clearCache()` drops them all with their contexts, and the segment bound counts all of them.

### 1.0.0-fe.9

Release commit: `e2f791032092661a6dbc5820754d209061899edc`.

An app's kept widths survive what used to clear them, and it can forget one width source:

- `setEngine(engine)` with the engine already named changes nothing, where it dropped every kept width, so an app may
  name its engine before each layout.
- `forgetMeasureContext(create)` forgets the widths and contexts of one context factory in every language and keeps
  every other factory's: for a measurer that took a new font face, or one the app no longer uses. It returns how many
  states it forgot.
- Past the segment bound, the least recently used factories and languages go first, and the one a preparation
  measures under only when it alone holds more than the bound.

### 1.0.0-fe.10

Release commit: `5e706ab6721f8a90a64ad98664853d0d39c39950`.

`MeasureContext` is the interface of what preparation reads from a measuring context: `font`, `letterSpacing`,
`fontKerning`, `textRendering`, an optional `lang`, and `measureText(text)` giving a `MeasuredText` (`width`,
`actualBoundingBoxLeft`, `actualBoundingBoxRight`). Canvas 2D contexts still fit it, and an app's own measurer, such
as one that shapes served font files, now fits it without a type assertion. Behaviour is unchanged.


### 1.0.0-fe.11

Release commit: `c8ebd74e2481632e4270ebe7ccf96421138334b8`.

Tab stops in Chrome count in the block's font: `prepareRichInline(items, { blockFont, blockLetterSpacing })` takes the
font and letter spacing of the element that holds the spans, and under Blink every pre-wrap tab of the paragraph stops
at eight of that element's spaces, with half of one as its least advance, whatever its own item's font, as Chromium
draws a tab in a smaller or larger span (`EngineProfile.tabStopsFromBlock`). Without the options, and under WebKit and
Gecko, each item's own font counts, as before.

### 1.0.0-fe.12

Release commit: `2f269433f3c05f880c4e79bdf16470ac35cc2dd9`.

In Chrome, two rich-inline items of one font kern the space where they meet with the letters on both sides in a
paragraph that holds a right-to-left letter elsewhere, when the nearest strong character on each side is a
left-to-right letter with no right-to-left letter, bidi control or line feed between them: the two resolve to one bidi
level whatever the paragraph's direction (UAX #9 W7, N1), and Chromium shapes them as one run. A Latin paragraph that
quotes one Hebrew word no longer measures a word before a struck or linked item up to 0.7px wider than Chromium, so a
part of it laid out alone breaks its lines as the whole paragraph does. Other paragraphs are unchanged.
