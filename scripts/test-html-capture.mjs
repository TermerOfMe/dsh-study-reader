import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { injectHtmlPreview } from '../lib/html-preview.js'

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

const base = `<!doctype html>
<html><head><meta charset="utf-8"><style>
html,body{margin:0;padding:0}
body{width:100%;background:#fff;font-family:sans-serif}
#sticky{position:sticky;top:0;z-index:10;height:40px;line-height:40px;background:rgb(10,43,184);color:#fff}
#lead{height:360px;background:rgb(0,170,68)}
#target{height:100px;background:rgb(221,34,34)}
#tail{height:800px;background:rgb(238,119,221)}
@media (max-width:500px){
  #lead{height:40px}
  #target{background:rgb(30,190,110)}
}
</style></head><body>
<header id="sticky">sticky header</header>
<div id="lead">lead</div>
<div id="target">selected target</div>
<div id="tail">tail</div>
<!-- harness -->
</body></html>`

const harness = `<script>
(function () {
  var settled = false;
  var sent = false;
  function finish(selection) {
    if (settled) return;
    settled = true;
    var image = new Image();
    image.onload = function () {
      try {
        var canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        var context = canvas.getContext('2d');
        context.drawImage(image, 0, 0);
        var at = function (x, y) {
          return Array.from(context.getImageData(
            Math.min(canvas.width - 1, Math.max(0, Math.round(x * canvas.width))),
            Math.min(canvas.height - 1, Math.max(0, Math.round(y * canvas.height))),
            1, 1
          ).data);
        };
        var result = {
          imageWidth: selection.imageWidth, imageHeight: selection.imageHeight,
          naturalWidth: canvas.width, naturalHeight: canvas.height, imageLength: selection.image.length,
          top: at(0.2, 0.15), target: at(0.5, 0.72),
          rect: selection.rect, text: selection.text, scrollY: window.scrollY,
          viewport: { width: window.innerWidth, innerHeight: window.innerHeight, clientWidth: document.documentElement.clientWidth }
        };
        var pre = document.createElement('pre');
        pre.id = 'capture-result';
        pre.textContent = JSON.stringify(result);
        document.body.appendChild(pre);
      } catch (error) {
        var failed = document.createElement('pre');
        failed.id = 'capture-error';
        failed.textContent = String(error && error.stack || error);
        document.body.appendChild(failed);
      }
    };
    image.onerror = function () {
      var failed = document.createElement('pre');
      failed.id = 'capture-error';
      failed.textContent = 'captured image did not decode';
      document.body.appendChild(failed);
    };
    image.src = selection.image;
  }
  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.channel !== 'study-reader-html-v1' || data.type !== 'selection') return;
    if (!data.selection || !data.selection.region) return;
    if (data.selection.imagePending === true) return;
    finish(data.selection);
  });
  window.addEventListener('load', function () {
    setTimeout(function () {
      if (sent) return;
      sent = true;
      var target = document.getElementById('target');
      window.scrollBy(0, target.getBoundingClientRect().top - 60);
      setTimeout(function () {
        var targetTop = target.getBoundingClientRect().top;
        var x1 = 100, y1 = 10, x2 = 500, y2 = targetTop + 40;
        var fire = function (targetNode, type, x, y) {
          targetNode.dispatchEvent(new PointerEvent(type, {
            bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0,
            buttons: type === 'pointerdown' ? 1 : 0, ctrlKey: true,
            pointerId: 7, pointerType: 'mouse', isPrimary: true
          }));
        };
        fire(document.elementFromPoint(x1, y1) || document.body, 'pointerdown', x1, y1);
        fire(document, 'pointermove', x2, y2);
        fire(document, 'pointerup', x2, y2);
      }, 80);
    }, 100);
  });
})();
</script>`

if (browsers.length > 0) {
  test('real-browser region snapshots keep the live viewport layout and sticky bars', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dsr-html-capture-'))
    const file = join(dir, 'capture.html')
    const page = injectHtmlPreview(base.replace('<!-- harness -->', harness), [])
    await writeFile(file, page, 'utf8')
    let dom = ''
    try {
      dom = execFileSync(browsers[0], [
        '--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run', '--disable-dev-shm-usage',
        `--user-data-dir=${join(dir, 'profile')}`,
        '--window-size=900,640', '--virtual-time-budget=8000', '--dump-dom',
        'file:///' + file.replace(/\\/g, '/'),
      ], { encoding: 'utf8', timeout: 120000, stdio: ['ignore', 'pipe', 'ignore'] })
    } finally {
      await rm(dir, { recursive: true, force: true }).catch(() => {})
    }
    const error = dom.match(/<pre id="capture-error">([\s\S]*?)<\/pre>/)
    assert.equal(error, null, error ? `browser capture failed: ${error[1]}` : '')
    const dumped = dom.match(/<pre id="capture-result">([\s\S]*?)<\/pre>/)
    assert.ok(dumped, 'the browser fixture did not finish the region capture')
    const decoded = dumped[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    const result = JSON.parse(decoded)
    assert.ok(result.viewport.width >= 800, `fixture viewport is usable: ${JSON.stringify(result.viewport)}`)
    assert.ok(result.scrollY > 0, 'fixture scrolled before selecting the target')
    assert.equal(result.rect.left, 100)
    assert.equal(result.rect.width, 400)
    assert.equal(result.imageWidth, 800, 'snapshots are captured at 2x for a crisp enlarged preview')
    assert.equal(result.imageHeight, 180)
    assert.equal(result.imageLength < 2_000_000, true)
    assert.ok(result.top[0] < 50 && result.top[2] > 150,
      `sticky header must stay at the top of the captured viewport: ${JSON.stringify(result.top)}`)
    assert.ok(result.target[0] > 180 && result.target[1] < 90,
      `the selected responsive target must stay under the dragged box: ${JSON.stringify(result.target)}`)
  })
} else {
  console.log('skipped: no Chromium found (set CHROME_PATH to run the HTML snapshot browser check)')
}
