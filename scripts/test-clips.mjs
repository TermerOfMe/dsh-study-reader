import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const source = await readFile(join(root, 'client.js'), 'utf8')

const clipStart = source.indexOf('    const CLIP_PANEL_FRAME_WIDTH')
const clipEnd = source.indexOf('    function ClipThumb(', clipStart)
assert.ok(clipStart >= 0 && clipEnd > clipStart, 'client.js must keep the clip layout helpers extractable')
const clipBlock = source.slice(clipStart, clipEnd)
const context = vm.createContext({ CARD_MARGIN: 8 })
vm.runInContext(`${clipBlock}\nglobalThis.__clip = { clipAspect, clipPanelFit, clipPageRenderWidth, clipPanelFrame }`, context)
const { clipAspect, clipPanelFit, clipPageRenderWidth } = context.__clip

test('clip width chooses a compact frame from the first two image aspects', () => {
  const fit = (...args) => JSON.parse(JSON.stringify(clipPanelFit(...args)))
  const fitHtml = (aspects, viewportWidth = 1280, maxImageHeight) => JSON.parse(JSON.stringify(
    clipPanelFit(aspects, viewportWidth, maxImageHeight, true)
  ))
  assert.deepEqual(fit([], 1280), { width: 300, maxImageHeight: 320 })
  assert.deepEqual(fit([2], 1280), { width: 360, maxImageHeight: 320 })
  assert.deepEqual(fit([2, 1.5], 1280), { width: 360, maxImageHeight: 220 })
  assert.equal(clipPanelFit([1], 1280).width, 354)
  assert.equal(clipPanelFit([0.6], 1280).width, 226)
  assert.deepEqual(fit([2, 0.8], 1280), { width: 210, maxImageHeight: 220 })
  assert.equal(clipPanelFit([0.6, 0.6], 1280).width, 210)
  assert.equal(clipPanelFit([2, 1, 0.2], 1280).width, clipPanelFit([2, 1], 1280).width)
  assert.equal(clipPanelFit([2], 260).width, 244, 'the fitted width keeps the viewport margin')
  assert.equal(clipAspect(undefined), 4 / 3)
  assert.equal(clipAspect(-1), 4 / 3)
  assert.equal(clipAspect(Infinity), 4 / 3)
  assert.deepEqual(fit([2], 1280, 100), { width: 234, maxImageHeight: 100 })
  assert.equal(fit([2], 1280, 500).maxImageHeight, 320, 'a viewport budget never enlarges past the default cap')
  assert.deepEqual(fitHtml([], 1280), { width: 300, maxImageHeight: 480 })
  assert.deepEqual(fitHtml([2], 1280), { width: 720, maxImageHeight: 480 })
  assert.deepEqual(fitHtml([0.6], 1280), { width: 322, maxImageHeight: 480 })
  assert.deepEqual(fitHtml([2, 1.5], 1280), { width: 484, maxImageHeight: 300 })
  assert.deepEqual(fitHtml([2], 1280, 200), { width: 434, maxImageHeight: 200 })
  assert.equal(fitHtml([2], 1280, 1000).maxImageHeight, 480, 'HTML snapshots cap at the larger single-image height')
  assert.equal(fitHtml([2], 260).width, 244, 'a wide HTML panel still respects a narrow viewport margin')
  assert.equal(fit([2], 1280).width, 360, 'PDF excerpts keep their compact frame')
})

test('page rendering requests enough source pixels for a sharp crop', () => {
  assert.equal(clipPageRenderWidth(1), 1280)
  assert.equal(clipPageRenderWidth(0.5), 2560)
  assert.equal(clipPageRenderWidth(0.1), 3000)
  assert.equal(clipPageRenderWidth(0.9), 1423)
  assert.equal(clipPageRenderWidth(0), 1280)
  assert.equal(clipPageRenderWidth(undefined), 1280)
  assert.ok(clipPageRenderWidth(0.1) * 0.1 > 900 * 0.1 * 3, 'small crops get at least three times the old source pixels')
  assert.ok(clipPageRenderWidth(0.5) * 0.5 >= 1200, 'medium crops retain a 1280 px native target')
})

test('clip thumbnail uses a high-resolution canvas and smooth high-quality drawing', () => {
  const thumb = source.slice(source.indexOf('    function ClipThumb('), source.indexOf('    function ClipPanel(', source.indexOf('    function ClipThumb(')))
  assert.ok(thumb.includes('clipPageRenderWidth(clip.crop?.width)'), 'thumbnail asks the Host for a crop-aware page width')
  assert.ok(thumb.includes('CLIP_IMAGE_CANVAS_MAX_WIDTH'), 'thumbnail no longer downsamples every crop to 480 px')
  assert.ok(!thumb.includes('const width = 480'), 'the old fixed 480 px canvas is gone')
  assert.ok(thumb.includes("context.imageSmoothingQuality = 'high'"), 'drawing keeps a high-quality smoothing hint')
  assert.ok(thumb.includes('onAspect?.(width / height)'), 'loaded images refresh the fitted aspect')
  assert.ok(thumb.includes('onSettled?.()'), 'loaded/failed images trigger a fresh frame measurement')
  assert.ok(thumb.includes('new IntersectionObserver('), 'off-screen excerpts are decoded lazily')
  assert.ok(thumb.includes("root: canvas.closest('.dsr-clip-list')"), 'lazy loading is scoped to the visible excerpt list')
  assert.ok(thumb.includes('if (!shouldLoad) return undefined'), 'hidden rows do not request page images')
})

test('excerpt card wiring adapts to content and preserves its existing features', () => {
  const panel = source.slice(source.indexOf('    function ClipPanel('), source.indexOf('    function OriginalUnavailable('))
  const save = source.slice(source.indexOf('      const saveClip = selected =>'), source.indexOf('      const onPdfSelection =', source.indexOf('      const saveClip = selected =>')))
  assert.match(panel, /clipPanelFrame\([\s\S]{0,120}root/, 'panel measures with the shared frame helper')
  assert.ok(panel.includes('card.updateRect(next)'), 'panel commits the fitted geometry through the floating-card hook')
  assert.ok(panel.includes('card.rect === null'), 'lazy floating-card initialization triggers the fit effect')
  assert.ok(panel.includes('window.addEventListener(\'resize\', onResize)'), 'a viewport resize remeasures the card')
  assert.ok(panel.includes('window.innerHeight'), 'the fit receives the available viewport height')
  assert.ok(panel.includes("'card.clips.anchorRight'"), 'the right-edge preference is persisted separately from the geometry')
  assert.ok(panel.includes('CARD_DEFAULT_RIGHT_GAP'), 'the default right edge uses the shared gap constant')
  assert.ok(panel.includes('setImageHeight'), 'the viewport-constrained image cap is applied to rendered CSS')
  assert.ok(panel.includes('card.draggingRef.current'), 'auto-fit is deferred while a pointer interaction is in progress')
  assert.ok(panel.includes('fitPendingRef.current = true'), 'a skipped fit is recorded while the pointer is down')
  assert.ok(panel.includes('if (fitPendingRef.current)'), 'only a deferred fit is replayed after the gesture')
  assert.ok(panel.includes("if (mode !== 'move')"), 'a manual resize discards the pending auto-fit')
  assert.ok(source.includes('draggingRef.current = true'), 'floating cards expose their active drag state')
  assert.ok(source.includes('CLIP_MIN_IMAGE_HEIGHT = 32'), 'tiny viewports use a readable fallback cap')
  assert.ok(panel.includes('onRemove(clip.id)') && panel.includes('onJump(clip)') && panel.includes('onClear'), 'existing row controls still work')
  assert.ok(save.includes('aspect, at: Date.now()'), 'new excerpts remember the selected region aspect ratio')
  assert.ok(source.includes('const updateRect = useCallback(value =>'), 'floating cards expose a geometry update for auto-fit')
})

test('clip CSS makes rows tight, scrolls older rows, and keeps the header shrinkable', () => {
  const cssStart = source.indexOf('    const CSS = String.raw`\n') + '    const CSS = String.raw`\n'.length
  const cssEnd = source.indexOf('\n`', cssStart)
  const css = source.slice(cssStart, cssEnd)
  assert.ok(!css.includes('${'), 'the extracted CSS must not contain template interpolation')
  assert.match(css, /\.dsr-clip-canvas\{[^}]*max-height:var\(--dsr-clip-image-max-height,220px\)/)
  assert.match(css, /\.dsr-clip-html-canvas\{[^}]*width:100%[^}]*height:auto/)
  assert.doesNotMatch(css, /\.dsr-clip-canvas\{[^}]*min-height/, 'loaded images must not be stretched by the loading placeholder height')
  assert.match(css, /\.dsr-clip-canvas\.is-loading\{[^}]*min-height:32px/)
  assert.match(css, /\.dsr-clip-head strong\{[^}]*min-width:0[^}]*text-overflow:ellipsis/)
  assert.match(css, /\.dsr-clip-row:last-child\{margin-bottom:0\}/)
  assert.match(css, /\.dsr-clip-list\{[^}]*padding:8px 8px 7px[^}]*scrollbar-width:thin/)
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
  const cssStart = source.indexOf('    const CSS = String.raw`\n') + '    const CSS = String.raw`\n'.length
  const cssEnd = source.indexOf('\n`', cssStart)
  const css = source.slice(cssStart, cssEnd)
  const SCENARIOS = [
    { name: 'empty', count: 0, aspects: [] },
    { name: 'one landscape', count: 1, aspects: [2] },
    { name: 'one tall', count: 1, aspects: [0.6] },
    { name: 'one tall English', count: 1, aspects: [0.6], language: 'en' },
    { name: 'one very wide', count: 1, aspects: [30] },
    { name: 'two mixed', count: 2, aspects: [2, 1.5] },
    { name: 'two mixed narrow', count: 2, aspects: [2, 0.8] },
    { name: 'two squares', count: 2, aspects: [1, 1] },
    { name: 'two squares short', count: 2, aspects: [1, 1], viewportHeight: 600 },
    { name: 'one tall very short', count: 1, aspects: [0.6], viewportHeight: 200 },
    { name: 'two squares tiny', count: 2, aspects: [1, 1], viewportHeight: 150 },
    { name: 'three', count: 3, aspects: [2, 1.5, 4] },
    { name: 'three short', count: 3, aspects: [2, 1.5, 4], viewportHeight: 360 },
    { name: 'four', count: 4, aspects: [2, 1.5, 4, 0.6] },
  ]
  const html = `<!doctype html>
<html><head><meta charset="utf-8"><style>
html,body{margin:0;padding:0}
#host{position:relative;width:1280px;height:900px;--dsw-alias-bg-base:#fff;--dsw-alias-bg-layer-1:#fafafa;--dsw-alias-bg-layer-2:#eeeeee;--dsw-alias-bg-overlay:#ffffff;--dsw-alias-border-l1:#d0d0d0;--dsw-alias-border-l2:#aaaaaa;--dsw-alias-label-primary:#111111;--dsw-alias-label-secondary:#555555;--dsw-alias-brand-primary:#2563eb;--dsw-alias-state-warn-primary:#b45309}
${css}
</style></head><body>
<div id="host"><div class="dsr-root"><div id="card-slot"></div></div></div>
<pre id="out"></pre>
<script>
const CARD_MARGIN = 8
${clipBlock}
const results = []
const slot = document.getElementById('card-slot')
function makeButton(className, text) {
  const button = document.createElement('button')
  button.className = className
  button.type = 'button'
  button.textContent = text
  return button
}
function build(spec) {
  slot.innerHTML = ''
  const card = document.createElement('div')
  card.className = 'dsr-clip-card'
  card.style.position = 'absolute'
  card.style.left = '20px'
  card.style.top = '20px'
  card.style.width = '340px'
  card.style.height = '420px'
  card.style.animation = 'none'
  const head = document.createElement('div')
  head.className = 'dsr-clip-head'
  const icon = document.createElement('span')
  icon.style.cssText = 'display:block;width:13px;height:13px;flex:none'
  head.appendChild(icon)
  const title = document.createElement('strong')
  title.textContent = spec.language === 'en' ? 'Region excerpts' : '框选摘录'
  head.appendChild(title)
  const count = document.createElement('span')
  count.className = 'dsr-clip-count'
  count.textContent = spec.language === 'en' ? spec.count + ' saved' : spec.count + ' 条'
  head.appendChild(count)
  head.appendChild(makeButton('dsr-icon-btn', '×'))
  head.appendChild(makeButton('dsr-icon-btn', '×'))
  const grip = document.createElement('span')
  grip.className = 'dsr-card-grip'
  head.appendChild(grip)
  card.appendChild(head)
  const list = document.createElement('div')
  list.className = 'dsr-clip-list'
  if (spec.count === 0) {
    const empty = document.createElement('div')
    empty.className = 'dsr-clip-empty'
    empty.textContent = '还没有摘录。按住 Ctrl/⌘ 在页面上拖出一个区域，再按 Z 保存。'
    list.appendChild(empty)
  }
  spec.aspects.forEach((aspect, index) => {
    const row = document.createElement('div')
    row.className = 'dsr-clip-row'
    const thumb = makeButton('dsr-clip-thumb', '')
    const crop = document.createElement('span')
    crop.className = 'dsr-clip-crop'
    const canvas = document.createElement('canvas')
    canvas.className = 'dsr-clip-canvas'
    canvas.width = 1280
    canvas.height = Math.max(1, Math.round(1280 / aspect))
    crop.appendChild(canvas)
    thumb.appendChild(crop)
    row.appendChild(thumb)
    const meta = document.createElement('div')
    meta.className = 'dsr-clip-meta'
    meta.appendChild(makeButton('dsr-clip-page', '第 ' + (index + 1) + ' 页'))
    meta.appendChild(makeButton('dsr-mini-btn', '删除这条摘录'))
    row.appendChild(meta)
    list.appendChild(row)
  })
  card.appendChild(list)
  slot.appendChild(card)
  const frame = clipPanelFrame(card, spec.aspects, spec.count, 1280, spec.viewportHeight ?? 900)
  const viewportHeight = spec.viewportHeight ?? 900
  if (frame !== null) {
    card.style.width = frame.width + 'px'
    card.style.height = Math.max(CLIP_PANEL_MIN_HEIGHT, Math.min(frame.height, viewportHeight - 16)) + 'px'
    card.style.setProperty('--dsr-clip-image-max-height', frame.maxImageHeight + 'px')
  }
  const cardRect = card.getBoundingClientRect()
  const listRect = list.getBoundingClientRect()
  const headRect = head.getBoundingClientRect()
  const rows = Array.from(list.querySelectorAll('.dsr-clip-row')).map(row => {
    const rect = row.getBoundingClientRect()
    const canvas = row.querySelector('canvas')
    const canvasRect = canvas.getBoundingClientRect()
    return {
      top: +(rect.top - listRect.top).toFixed(2),
      bottom: +(rect.bottom - listRect.top).toFixed(2),
      width: +rect.width.toFixed(2),
      canvasWidth: +canvasRect.width.toFixed(2),
      canvasHeight: +canvasRect.height.toFixed(2),
    }
  })
  results.push({
    name: spec.name,
    count: spec.count,
    viewportHeight,
    fittedHeight: frame?.height ?? null,
    maxImageHeight: frame?.maxImageHeight ?? null,
    width: +cardRect.width.toFixed(2),
    height: +cardRect.height.toFixed(2),
    headerHeight: +headRect.height.toFixed(2),
    headerClientWidth: head.clientWidth,
    headerScrollWidth: head.scrollWidth,
    listClientWidth: list.clientWidth,
    listClientHeight: list.clientHeight,
    listScrollHeight: list.scrollHeight,
    listHeight: +listRect.height.toFixed(2),
    rows,
  })
}
for (const spec of ${JSON.stringify(SCENARIOS)}) build(spec)
document.getElementById('out').textContent = 'RESULT ' + JSON.stringify(results)
</script></body></html>`

  test('real CSS layout hugs one or two excerpts and clips the rest at the first two', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dsr-clips-'))
    const file = join(dir, 'clips.html')
    await writeFile(file, html, 'utf8')
    let dom = ''
    try {
      dom = execFileSync(browsers[0], [
        '--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run', '--disable-dev-shm-usage',
        `--user-data-dir=${join(dir, 'profile')}`,
        '--window-size=1280,900', '--virtual-time-budget=4000', '--dump-dom',
        'file:///' + file.replace(/\\/g, '/'),
      ], { encoding: 'utf8', timeout: 120000, stdio: ['ignore', 'pipe', 'ignore'] })
    } finally {
      await rm(dir, { recursive: true, force: true }).catch(() => {})
    }
    const dumped = dom.match(/<pre id="out">RESULT ([\s\S]*?)<\/pre>/)
    assert.ok(dumped, 'headless browser did not dump the clip layout measurements')
    const rows = JSON.parse(dumped[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&'))
    assert.equal(rows.length, SCENARIOS.length)
    const byName = Object.fromEntries(rows.map(row => [row.name, row]))
    for (const row of rows) {
      console.log(`${row.name.padEnd(15)} card ${String(row.width).padStart(3)}x${String(row.height).padStart(3)}  list ${row.listClientHeight}/${row.listScrollHeight}  first image ${row.rows[0]?.canvasWidth ?? '-'}x${row.rows[0]?.canvasHeight ?? '-'}`)
    }

    for (const name of ['empty', 'one landscape', 'one tall', 'one tall English', 'one very wide', 'two mixed', 'two mixed narrow', 'two squares', 'two squares short', 'one tall very short']) {
      const row = byName[name]
      assert.ok(row.listScrollHeight <= row.listClientHeight + 1, `${name}: all current images must be visible without internal scrolling`)
      assert.ok(Math.abs(row.height - (row.headerHeight + row.listClientHeight + 2)) <= 1.1, `${name}: card height must hug header + visible rows`)
      if (row.rows.length > 0) assert.ok(row.listHeight - row.rows.at(-1).bottom <= 8.2, `${name}: no unused blank remains below the last row`)
      assert.ok(row.headerScrollWidth <= row.headerClientWidth + 1, `${name}: the header must not overflow the compact frame`)
      assert.ok(row.height <= row.viewportHeight - 16 + 0.6, `${name}: the fitted card must stay inside the short viewport`)
    }

    assert.equal(byName['one landscape'].width, 360)
    assert.equal(byName['two mixed'].width, 360)
    assert.equal(byName['one tall'].width, 226)
    assert.equal(byName['one very wide'].width, 360)
    assert.equal(byName['two squares'].width, 254)
    assert.equal(byName['two mixed narrow'].width, 210)
    assert.ok(Math.abs(byName['one landscape'].rows[0].canvasWidth - 326) <= 0.6, 'wide image fills the tight content width')
    assert.ok(Math.abs(byName['one tall'].rows[0].canvasHeight - 320) <= 0.6, 'single tall image uses the larger single-image height cap')
    assert.ok(byName['one very wide'].rows[0].canvasHeight < 16, 'an extremely wide image keeps its real aspect instead of a 32px stretch')
    assert.ok(Math.abs(byName['two mixed'].rows[0].canvasWidth - 326) <= 0.6)
    assert.ok(Math.abs(byName['two mixed narrow'].rows[0].canvasWidth - 176) <= 0.6)
    assert.ok(Math.abs(byName['two mixed narrow'].rows[1].canvasWidth - 176) <= 0.6, 'two differently shaped images share the compact content width')
    assert.ok(Math.abs(byName['two squares'].rows[0].canvasHeight - 220) <= 0.6, 'two images share the smaller multi-image height cap')
    assert.ok(byName['two squares short'].height < byName['two squares'].height, 'a short viewport shrinks the visible image cap')
    assert.ok(byName['one tall very short'].height < byName['one tall'].height, 'a very short viewport shrinks a single tall image cap')

    const three = byName.three
    const two = byName['two mixed']
    assert.ok(three.listScrollHeight > three.listClientHeight + 20, 'a third image must remain scrollable below the fold')
    assert.ok(Math.abs(three.rows[0].canvasWidth - two.rows[0].canvasWidth) <= 0.6, 'third image does not change the first two image widths')
    assert.ok(Math.abs(three.rows[0].canvasHeight - two.rows[0].canvasHeight) <= 0.7, 'third image does not change the first two image heights')
    assert.ok(Math.abs(three.rows[1].canvasHeight - two.rows[1].canvasHeight) <= 0.7)
    assert.ok(Math.abs(three.height - two.height) <= 1.1, 'the visible frame stays sized to the first two images')
    assert.ok(three.width > two.width, 'a narrow scrollbar gutter sits outside the first two image widths')
    assert.ok(three.rows[2].top >= three.listHeight - 0.6, `the third row begins below the visible frame: ${JSON.stringify({ listHeight: three.listHeight, rows: three.rows })}`)
    assert.ok(three.rows[1].bottom <= three.listHeight + 0.6, 'the second row is fully visible')
    assert.ok(three.listScrollHeight > three.listClientHeight, 'additional rows are reachable by scrolling')

    const four = byName.four
    assert.equal(four.width, three.width, 'a fourth image does not widen the frame')
    assert.equal(four.height, three.height, 'a fourth image does not heighten the frame')
    assert.deepEqual(four.rows.slice(0, 2), three.rows.slice(0, 2), 'later images never reflow the first two')
    const shortThree = byName['three short']
    assert.ok(shortThree.height <= shortThree.viewportHeight - 16 + 0.6, 'the first two of a longer list also fit a short viewport')
    assert.ok(shortThree.listScrollHeight > shortThree.listClientHeight, 'the third row still scrolls on a short viewport')
    const tiny = byName['two squares tiny']
    assert.ok(tiny.fittedHeight > tiny.viewportHeight - 16, 'a window too short for a readable image falls back to scrolling')
    assert.ok(tiny.maxImageHeight >= 32, 'the fallback never collapses thumbnails to a one-pixel strip')
    assert.ok(tiny.listScrollHeight > tiny.listClientHeight, 'the tiny-window fallback keeps older rows reachable by scrolling')

  })
} else {
  console.log('skipped: no Chromium found (set CHROME_PATH to run the clip layout check)')
}
