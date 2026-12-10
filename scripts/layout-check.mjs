/**
 * Layout regression for the reading pane: the PDF page must sit in the middle
 * of the preview area (both axes while it fits) and must still be centred
 * after the chat panel opens and the reader column reflows narrower.
 *
 * The guarantee is produced by CSS layout, so this runs the real rules in a
 * headless Chromium instead of re-deriving the arithmetic. Rules are lifted
 * from client.js, never copied, so a stylesheet edit cannot drift from the
 * check. Without a browser the check reports "skipped" and exits 0.
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const source = await readFile(join(root, 'client.js'), 'utf8')

// Only the plain `.selector{...}` form is acceptable here; a selector that is
// split across lines or gains a descendant would otherwise be read as the base
// rule and the check would validate something the browser never sees.
const rule = selector => {
  const match = source.match(new RegExp('(^|[}\\n])\\s*' + selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{([^}]*)\\}'))
  if (match === null) throw new Error(`client.js no longer defines a single-line rule for ${selector}`)
  return `.${selector.slice(1)} {${match[2]}}`
}

const RULES = ['.dsr-root', '.dsr-body', '.dsr-reader-col', '.dsr-pdf-scroll', '.dsr-pdf-stage', '.dsr-pdf-flow', '.dsr-pdf-page', '.dsr-side']
const css = RULES.map(rule).join('\n')

const browsers = [
  process.env.CHROME_PATH,
  process.env.ProgramFiles && join(process.env.ProgramFiles, 'Google/Chrome/Application/chrome.exe'),
  process.env['ProgramFiles(x86)'] && join(process.env['ProgramFiles(x86)'], 'Google/Chrome/Application/chrome.exe'),
  process.env.ProgramFiles && join(process.env.ProgramFiles, 'Microsoft/Edge/Application/msedge.exe'),
  process.env['ProgramFiles(x86)'] && join(process.env['ProgramFiles(x86)'], 'Microsoft/Edge/Application/msedge.exe'),
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
].filter(candidate => typeof candidate === 'string' && candidate !== '' && existsSync(candidate))

if (browsers.length === 0) {
  console.log('skipped: no Chromium found (set CHROME_PATH to run the layout check)')
  process.exit(0)
}

// The scenarios describe the page the reader draws at a given zoom: fit width
// (the default) and fit page. `sidebar` models the chat panel taking 382 px
// from the same row, which is exactly the reflow that used to break centring.
const SCENARIOS = [
  { name: 'slide, fit width, chat closed', sidebar: false, mode: 'single', aspect: 0.5625 },
  { name: 'slide, fit width, chat open', sidebar: true, mode: 'single', aspect: 0.5625 },
  { name: 'portrait, fit width, chat closed', sidebar: false, mode: 'single', aspect: 1.4142 },
  { name: 'portrait, fit width, chat open', sidebar: true, mode: 'single', aspect: 1.4142 },
  { name: 'portrait, fit page', sidebar: false, mode: 'single', aspect: 1.4142, fitPage: true },
  { name: 'slide, fit page', sidebar: true, mode: 'single', aspect: 0.5625, fitPage: true },
  { name: 'continuous, short stack', sidebar: false, mode: 'continuous', aspect: 0.5625 },
]

const html = `<!doctype html>
<html><head><meta charset="utf-8"><style>
html,body{margin:0;padding:0}
#host{height:800px}
${css}
</style></head><body>
<div id="host"></div>
<pre id="out"></pre>
<script>
const results = []
const host = document.getElementById('host')
function scenario(spec) {
  host.innerHTML = ''
  const root = document.createElement('div'); root.className = 'dsr-root'; host.appendChild(root)
  const body = document.createElement('div'); body.className = 'dsr-body'; root.appendChild(body)
  const col = document.createElement('div'); col.className = 'dsr-reader-col'; body.appendChild(col)
  if (spec.sidebar) { const side = document.createElement('div'); side.className = 'dsr-side'; body.appendChild(side) }
  const scroll = document.createElement('div'); scroll.className = 'dsr-pdf-scroll'; col.appendChild(scroll)
  const stage = document.createElement('div')
  stage.className = spec.mode === 'single' ? 'dsr-pdf-stage' : 'dsr-pdf-flow'
  scroll.appendChild(stage)
  void scroll.offsetHeight
  const cs = getComputedStyle(scroll)
  const pad = { t: parseFloat(cs.paddingTop), r: parseFloat(cs.paddingRight), b: parseFloat(cs.paddingBottom), l: parseFloat(cs.paddingLeft) }
  // Mirrors OriginalView: fit width quantises the reader width to 16 px.
  const readerWidth = col.getBoundingClientRect().width
  let pageWidth = Math.floor(Math.min(1440, readerWidth - 48) / 16) * 16
  let pageHeight
  if (spec.fitPage) {
    pageHeight = Math.round(Math.min(scroll.clientHeight - pad.t - pad.b, pageWidth * spec.aspect))
    pageWidth = Math.round(pageHeight / spec.aspect)
  } else {
    pageHeight = Math.round(pageWidth * spec.aspect)
  }
  const page = document.createElement('div'); page.className = 'dsr-pdf-page'
  page.style.width = pageWidth + 'px'; page.style.height = pageHeight + 'px'
  const block = document.createElement('div'); block.className = 'dsr-pdf-page-block'; block.style.width = pageWidth + 'px'
  const label = document.createElement('div'); label.textContent = '1'; label.style.height = '16px'
  if (spec.mode === 'continuous') { block.appendChild(label); block.appendChild(page); stage.appendChild(block) }
  else stage.appendChild(page)
  void scroll.offsetHeight
  // The flow centres each page block (label + sheet), the stage centres the
  // sheet itself, so the measured box must follow what the pane centres.
  const centred = spec.mode === 'continuous' ? block : page
  const s = scroll.getBoundingClientRect(), p = centred.getBoundingClientRect()
  const content = {
    left: s.left + pad.l, top: s.top + pad.t,
    width: scroll.clientWidth - pad.l - pad.r,
    height: scroll.clientHeight - pad.t - pad.b,
  }
  results.push({
    name: spec.name, sidebar: spec.sidebar, mode: spec.mode,
    readerWidth: Math.round(readerWidth), page: pageWidth + 'x' + pageHeight,
    viewport: Math.round(content.width) + 'x' + Math.round(content.height),
    dx: +((p.left + p.width / 2) - (content.left + content.width / 2)).toFixed(2),
    dy: +((p.top + p.height / 2) - (content.top + content.height / 2)).toFixed(2),
    pageTopOffset: +(p.top - content.top).toFixed(2),
    overflows: pageHeight > content.height + 0.5,
  })
}
for (const spec of ${JSON.stringify(SCENARIOS)}) scenario(spec)
document.getElementById('out').textContent = 'RESULT ' + JSON.stringify(results)
</script></body></html>`

const dir = await mkdtemp(join(tmpdir(), 'dsr-layout-'))
const file = join(dir, 'layout.html')
await writeFile(file, html, 'utf8')

let dom = ''
try {
  dom = execFileSync(browsers[0], [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run', '--disable-dev-shm-usage',
    `--user-data-dir=${join(dir, 'profile')}`,
    '--window-size=1200,900', '--virtual-time-budget=4000', '--dump-dom',
    'file:///' + file.replace(/\\/g, '/'),
  ], { encoding: 'utf8', timeout: 120000, stdio: ['ignore', 'pipe', 'ignore'] })
} finally {
  await rm(dir, { recursive: true, force: true }).catch(() => {})
}

const dumped = dom.match(/<pre id="out">RESULT ([\s\S]*?)<\/pre>/)
assert.ok(dumped, 'headless browser did not dump the layout measurements')
const results = JSON.parse(dumped[1].replace(/&quot;/g, '"'))
assert.equal(results.length, SCENARIOS.length)

for (const row of results) {
  const fits = !row.overflows
  if (fits) {
    assert.ok(Math.abs(row.dx) <= 1, `${row.name}: page centre is ${row.dx}px off the preview centre horizontally`)
    assert.ok(Math.abs(row.dy) <= 1, `${row.name}: page centre is ${row.dy}px off the preview centre vertically`)
  } else if (row.mode === 'single') {
    // A page taller than the pane cannot be centred without cutting its top.
    assert.ok(Math.abs(row.dy) > 1, `${row.name}: an overflowing page must stay anchored to its top`)
    assert.equal(row.pageTopOffset, 0, `${row.name}: overflowing page must start at the top of the pane`)
  }
  assert.ok(Math.abs(row.dx) <= 1, `${row.name}: horizontal centre drifted by ${row.dx}px`)
}

const chatOpen = results.filter(row => row.name.startsWith('slide, fit width'))
assert.equal(chatOpen.length, 2)
assert.notEqual(chatOpen[0].readerWidth, chatOpen[1].readerWidth, 'the two slide scenarios must differ in width')

for (const row of results) {
  console.log(`${row.name.padEnd(34)} reader ${String(row.readerWidth).padStart(4)}  page ${row.page.padEnd(11)} dx ${String(row.dx).padStart(6)}  dy ${String(row.dy).padStart(6)}`)
}
console.log(`ok: the page stays centred in the preview area across ${results.length} layouts`)
