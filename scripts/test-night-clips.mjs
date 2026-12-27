import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')
const filter = /const PDF_NIGHT_FILTER = '([^']+)'/.exec(source)?.[1]
assert.equal(filter, 'invert(90%) hue-rotate(180deg) brightness(.94)')

test('PDF excerpts and quote previews bake the same night filter as the reading canvas', () => {
  assert.ok(source.includes('const PDF_NIGHT_FILTER = ' + `'${filter}'`))
  assert.ok(source.includes('night.textContent = `.dsr-root{--dsr-pdf-filter:${PDF_NIGHT_FILTER}}`'),
    'the reader canvas and image canvases must share one filter definition')
  assert.ok(source.includes('const pdfNight = usePdfNight(ctx)'))
  assert.ok(source.includes('h(PdfNightContext.Provider, { value: pdfNight }'))
  assert.match(source, /stop = ctx\.on\('theme\/change', snapshot => setNight\(isPdfNight\(snapshot\)\)\)/)

  const regionStart = source.indexOf('    function RegionShot(')
  const regionEnd = source.indexOf('    function QuoteImage(', regionStart)
  const region = source.slice(regionStart, regionEnd)
  assert.ok(regionStart >= 0 && regionEnd > regionStart)
  assert.ok(region.includes('const pdfNight = React.useContext(PdfNightContext)'))
  assert.ok(region.includes("context.filter = pdfNight ? PDF_NIGHT_FILTER : 'none'"))
  assert.ok(region.includes('context.drawImage(image, x * image.naturalWidth'))
  assert.ok(region.includes("context.filter = 'none'"))
  assert.ok(region.includes('[docId, pdfPage, crop, pixelWidth, pdfNight]'),
    'quote previews repaint when the active theme changes')

  const clipStart = source.indexOf('    function ClipThumb(')
  const clipEnd = source.indexOf('    function ClipPanel(', clipStart)
  const clip = source.slice(clipStart, clipEnd)
  assert.ok(clipStart >= 0 && clipEnd > clipStart)
  assert.ok(clip.includes('const pdfNight = React.useContext(PdfNightContext)'))
  assert.ok(clip.includes("context.filter = pdfNight ? PDF_NIGHT_FILTER : 'none'"))
  assert.ok(clip.includes('context.drawImage(image, crop.x * image.naturalWidth'))
  assert.ok(clip.includes("context.filter = 'none'"))
  assert.ok(clip.includes('[docId, clip, shouldLoad, pdfNight]'),
    'saved excerpts repaint when the active theme changes')
})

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

if (browsers.length > 0) {
  test('Chromium bakes the night filter into the canvas pixels and keeps light mode white', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dsr-night-clips-'))
    const file = join(dir, 'night.html')
    const html = `<!doctype html>
<html><head><meta charset="utf-8"></head><body>
<pre id="out"></pre>
<script>
const nightFilter = ${JSON.stringify(filter)}
function sample(fill, canvasFilter) {
  const canvas = document.createElement('canvas')
  canvas.width = 8
  canvas.height = 8
  const context = canvas.getContext('2d', { alpha: false })
  context.fillStyle = fill
  context.fillRect(0, 0, 8, 8)
  context.filter = canvasFilter
  context.fillRect(0, 0, 8, 8)
  context.filter = 'none'
  return Array.from(context.getImageData(4, 4, 1, 1).data)
}
const result = {
  lightWhite: sample('#ffffff', 'none'),
  nightWhite: sample('#ffffff', nightFilter),
  nightBlack: sample('#000000', nightFilter),
  supported: 'filter' in CanvasRenderingContext2D.prototype,
}
document.getElementById('out').textContent = 'RESULT ' + JSON.stringify(result)
</script></body></html>`
    let dom = ''
    try {
      await writeFile(file, html, 'utf8')
      dom = execFileSync(browsers[0], [
        '--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run', '--disable-dev-shm-usage',
        `--user-data-dir=${join(dir, 'profile')}`,
        '--window-size=900,600', '--virtual-time-budget=3000', '--dump-dom',
        'file:///' + file.replace(/\\/g, '/'),
      ], { encoding: 'utf8', timeout: 120000, stdio: ['ignore', 'pipe', 'ignore'] })
    } finally {
      await rm(dir, { recursive: true, force: true }).catch(() => {})
    }
    const dumped = dom.match(/<pre id="out">RESULT ([\s\S]*?)<\/pre>/)
    assert.ok(dumped, 'headless browser did not dump the canvas night-filter probe')
    const result = JSON.parse(dumped[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&'))
    assert.equal(result.supported, true, 'the target Chromium must support 2D canvas filters')
    assert.deepEqual(result.lightWhite, [255, 255, 255, 255])
    assert.ok(result.nightWhite[0] >= 20 && result.nightWhite[0] <= 28,
      `night white paper should bake to about #181818: ${JSON.stringify(result.nightWhite)}`)
    assert.ok(result.nightBlack[0] >= 210 && result.nightBlack[0] <= 220,
      `night dark text should invert to light: ${JSON.stringify(result.nightBlack)}`)
    assert.equal(result.nightWhite[1], result.nightWhite[0])
    assert.equal(result.nightWhite[2], result.nightWhite[0])
  })
} else {
  console.log('skipped: no Chromium found (set CHROME_PATH to run the night excerpt pixel check)')
}
