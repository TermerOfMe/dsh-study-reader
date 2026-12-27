import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import vm from 'node:vm'
import katex from 'katex'
import { parse } from 'parse5'
import { extractDocument } from '../lib/extract.js'
import { buildAskPrompt } from '../lib/context.js'
import { installStudyHost } from '../lib/app.js'
import { HTML_BRIDGE_SCRIPT, HTML_PREVIEW_CHANNEL, HTML_PREVIEW_CSP, htmlFrameShortcut, injectHtmlPreview } from '../lib/html-preview.js'

const formula = katex.renderToString('f_{mnp}=\\frac{v}{2}\\sqrt{(m/a)^2+(n/b)^2+(p/d)^2}', {
  output: 'html', throwOnError: true, strict: 'ignore',
})
const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>测试文档 · HTML</title>
<link rel="stylesheet" href="theme.css"><script src="https://example.test/app.js"></script></head>
<body>
<nav>导航噪音</nav>
<main><article><header><span>运行页眉</span></header>
<h1>第一章 总览</h1>
<p>段落一，包含 <strong>重点</strong> 和行内公式 ${formula}</p>
<h2>1.1 小节</h2>
<ul><li>条目甲</li><li>条目乙<ul><li>子条目</li></ul></li></ul>
<blockquote><p>引用内容</p></blockquote>
<pre><code>const x = 1
if (x) return x</code></pre>
<table><thead><tr><th>名称</th><th>值</th></tr></thead><tbody><tr><td>电感</td><td>L</td></tr></tbody></table>
<details><summary>隐藏题解</summary><p>折叠内正文。</p></details>
<img alt="示意图" src="diagram.png"><button>不应进入正文</button>
</article></main>
<script>window.__inner = 'original-script'</script>
</body></html>`

const doc = await extractDocument(Buffer.from(html, 'utf8'), { name: 'guide.html', extension: 'html' })
const allText = doc.blocks.map(block => block.text).join('\n')
assert.equal(doc.kind, 'html')
assert.equal(doc.extension, 'html')
assert.equal(doc.title, '测试文档 · HTML')
assert.equal(doc.canPreview, true)
assert.equal(doc.toc[0].title, '第一章 总览')
assert.equal(doc.toc[0].level, 1)
assert.equal(doc.toc[0].page, 0)
assert.equal(doc.pages.length, 1, 'content before the first heading belongs to the first section')
assert.equal(doc.toc[1].title, '1.1 小节')
assert.equal(doc.toc[1].level, 2)
assert.ok(allText.includes('重点'))
assert.ok(allText.includes('折叠内正文。'), 'collapsed details must still be available to Q&A')
assert.ok(allText.includes('子条目'), 'nested list text must be kept')
assert.ok(allText.includes('引用内容'))
assert.ok(allText.includes('const x = 1\nif (x) return x'))
assert.ok(allText.includes('名称 | 值\n电感 | L'))
assert.ok(allText.includes('示意图'), 'image alt text is kept as readable text')
assert.ok(!allText.includes('导航噪音'), 'navigation chrome must not enter the model context')
assert.ok(!allText.includes('不应进入正文'), 'buttons must not enter the model context')
assert.ok(!allText.includes('original-script'), 'scripts must not enter the model context')
assert.ok(doc.blocks.some(block => block.type === 'table' && block.table.length === 2))
assert.ok(doc.blocks.some(block => block.type === 'quote'))
assert.ok(doc.blocks.some(block => block.type === 'code'))
assert.ok(doc.warnings.some(warning => warning.includes('外部或相对路径资源')), 'blocked linked resources should be explained')
const cssOnly = await extractDocument(Buffer.from('<style>body{background:url("https://example.test/a.png")}</style><p>CSS 外链</p>'), { name: 'css.html', extension: 'html' })
assert.ok(cssOnly.warnings.some(warning => warning.includes('外部或相对路径资源')), 'external CSS url() references should also be explained')
const inlineData = await extractDocument(Buffer.from('<style>@font-face{src:url(data:font/woff2;base64,AAAA)}</style><p style="background:url(data:image/png;base64,AAAA)">内嵌资源</p>'), { name: 'data.html', extension: 'html' })
assert.deepEqual(inlineData.warnings, [], 'inline data resources are allowed without a warning')
assert.ok(doc.blocks.some(block => block.text.includes('f_{mnp}=(v)/(2)√((m/a)^{2}+(n/b)^{2}+(p/d)^{2})')),
  'KaTeX HTML-only output should keep fraction, root and script semantics')

const mathmlHtml = `<!doctype html><html><head><title>MathML 对照</title></head><body><p>${katex.renderToString(
  'Q=\\frac{\\omega_0 W}{P_{\\mathrm{loss}}}', { output: 'htmlAndMathml', throwOnError: true, strict: 'ignore' },
)}</p></body></html>`
const mathmlDoc = await extractDocument(Buffer.from(mathmlHtml), { name: 'math.htm', extension: 'htm' })
assert.equal(mathmlDoc.extension, 'htm')
assert.ok(mathmlDoc.blocks.some(block => block.text.includes('\\frac{\\omega_0 W}{P_{\\mathrm{loss}}}')),
  'an annotated TeX source is preferred over duplicated visual MathML')

assert.ok(doc.htmlAnchors.length > 10, 'every explicit content block should expose a preview anchor')
assert.equal(new Set(doc.htmlAnchors.map(anchor => anchor.blockId)).size, doc.htmlAnchors.length)
assert.ok(doc.htmlAnchors.every(anchor => Number.isInteger(anchor.offset) && anchor.offset > 0))

const preview = injectHtmlPreview(html, doc.htmlAnchors)
const parsedPreview = parse(preview)
const anchored = new Map()
const walk = node => {
  const id = node.attrs?.find(attr => attr.name === 'data-dsr-block-id')?.value
  if (id !== undefined) {
    assert.ok(!anchored.has(Number(id)), 'each block id may label only one source element')
    anchored.set(Number(id), node)
  }
  for (const child of node.childNodes ?? []) walk(child)
}
walk(parsedPreview)
assert.ok(anchored.size > 10)
const headingId = doc.toc[0].blockId
assert.equal(anchored.get(headingId)?.tagName, 'h1')
assert.equal(anchored.get(headingId)?.childNodes?.[0]?.value, '第一章 总览')
assert.ok(!html.includes('data-dsr-block-id='), 'injection is preview-only')
assert.equal(preview.split('data-study-reader-bridge').length - 1, 1)
assert.ok(preview.includes("window.__inner = 'original-script'"), 'original inline scripts are retained for isolated rendering')
assert.ok(preview.includes('</script>') && parse(preview).childNodes.length === 2)
const bridgeSource = HTML_BRIDGE_SCRIPT.replace(/^<script[^>]*>/, '').replace(/<\/script>$/, '')
assert.doesNotThrow(() => new vm.Script(bridgeSource), 'the injected bridge must be valid JavaScript')
assert.ok(HTML_BRIDGE_SCRIPT.includes(`var channel = ${JSON.stringify(HTML_PREVIEW_CHANNEL)}`))
assert.match(HTML_PREVIEW_CSP, /(?:^|; )sandbox allow-scripts(?:;|$)/)
assert.ok(!HTML_PREVIEW_CSP.includes('allow-same-origin'), 'HTML must never run with the DSH origin')
assert.match(HTML_PREVIEW_CSP, /default-src 'none'/)
assert.match(HTML_PREVIEW_CSP, /connect-src 'none'/)
assert.match(HTML_PREVIEW_CSP, /form-action 'none'/)
assert.match(HTML_PREVIEW_CSP, /script-src 'unsafe-inline'/, 'the self-contained sample needs its inline scripts')

const frameKey = (key, extra = {}) => ({
  key, code: '', isTrusted: true, defaultPrevented: false, isComposing: false, keyCode: 0,
  altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, target: null, ...extra,
})
for (const key of ['f', 'o', 'q', 'x', 'c', 't', 'e', 'r', 'z', 'Escape']) {
  assert.equal(htmlFrameShortcut(frameKey(key)), 'command', `HTML forwards ${key} as a command`)
}
for (const [key, extra] of [
  ['·', { code: 'Backquote' }],
  ['`', { code: 'Backquote' }],
  ['~', { code: 'Backquote', shiftKey: true }],
]) {
  assert.equal(htmlFrameShortcut(frameKey(key, extra)), 'command', `HTML forwards the key left of 1 (${key}) to toggle immersive reading`)
}
for (const key of ['w', 's', 'ArrowUp', 'ArrowDown']) {
  assert.equal(htmlFrameShortcut(frameKey(key)), 'scroll', `HTML scrolls ${key} inside the iframe`)
}
assert.equal(htmlFrameShortcut(frameKey('f', { ctrlKey: true })), 'command')
assert.equal(htmlFrameShortcut(frameKey('F', { metaKey: true })), 'command')
assert.equal(htmlFrameShortcut(frameKey('a', { altKey: true })), 'command',
  'Alt+A reaches the shared policy and cannot navigate the parent history')
assert.equal(htmlFrameShortcut(frameKey('ArrowLeft', { altKey: true })), 'command')
for (const extra of [{ ctrlKey: true, shiftKey: true }, { ctrlKey: true, altKey: true }, { altKey: true, shiftKey: true }, { shiftKey: true }]) {
  for (const key of ['f', 'o', 'q', 'x', 'c', 't', 'e', 'r', 'z', 'w', 's', 'ArrowDown', 'a', 'ArrowLeft']) {
    assert.equal(htmlFrameShortcut(frameKey(key, extra)), null, `unsupported modifier combination stays native: ${key}`)
  }
}
for (const key of ['g', '+', '=', '-', 'a', 'd', 'ArrowLeft', 'ArrowRight', 'Enter', 'Tab', ' ']) {
  assert.equal(htmlFrameShortcut(frameKey(key)), null, `${key} is not an HTML command`)
}
assert.equal(htmlFrameShortcut(frameKey('p')), null, 'ordinary HTML reading keeps the letter P')
assert.equal(htmlFrameShortcut(frameKey('p'), true), 'command', 'immersive HTML reading forwards P for the outline')
assert.equal(htmlFrameShortcut(frameKey('P'), true), 'command')
for (const extra of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { shiftKey: true }]) {
  assert.equal(htmlFrameShortcut(frameKey('p', extra), true), null, 'P keeps modifier combinations native')
}
for (const guard of [{ isTrusted: false }, { defaultPrevented: true }, { isComposing: true }, { keyCode: 229 }]) {
  assert.equal(htmlFrameShortcut(frameKey('f', guard)), null, 'synthetic, handled or composing keys never cross the bridge')
  assert.equal(htmlFrameShortcut(frameKey('ArrowDown', guard)), null)
}
const editableTarget = { closest: () => ({ editable: true }) }
assert.equal(htmlFrameShortcut(frameKey('f', { target: editableTarget })), null, 'typing in an HTML input keeps the letter')
assert.equal(htmlFrameShortcut(frameKey('s', { target: editableTarget })), null)

// Evaluate the shipped bridge with minimal browser globals. The handshake
// capability and forwarded shortcut must originate from a trusted key event.
const bridgeWindowListeners = new Map()
const bridgeDocumentListeners = new Map()
const bridgeMessages = []
const scrollCalls = []
let scheduledFrame = null
let cancelledFrames = 0
let bridgeSelection = null
const highlightRegistry = new Map()
const highlightStyleNodes = []
const scrollToCalls = []
const bridgeTextNodes = []
const makeBridgeHost = (blockId, values, index) => {
  const start = bridgeTextNodes.reduce((total, node) => total + node.nodeValue.length, 0)
  const host = {
    nodeType: 1, index, absStart: start, absEnd: start + values.join('').length,
    getAttribute(name) { return name === 'data-dsr-block-id' ? String(blockId) : null },
    closest(selector) { return selector.includes('data-dsr-block-id') ? host : null },
    compareDocumentPosition(other) { return other === host ? 0 : other.index > index ? 4 : 2 },
    textNodes: [],
    getBoundingClientRect() { return { top: 300, left: 20, right: 220, bottom: 360, width: 200, height: 60 } },
  }
  let offset = start
  for (const value of values) {
    const node = { nodeType: 3, nodeValue: value, absStart: offset, parentElement: host }
    host.textNodes.push(node)
    bridgeTextNodes.push(node)
    offset += value.length
  }
  return host
}
const bridgeHosts = [
  makeBridgeHost(1, ['带锚点的重点段落'], 0),
  makeBridgeHost(2, ['另一个', '带锚点段落'], 1),
]
const bridgeFlatText = bridgeTextNodes.map(node => node.nodeValue).join('')
const createBridgeRange = () => {
  const startAbs = node => node.absStart
  const range = {
    startNode: null, startOffset: 0, endNode: null, endOffset: 0, startAbs: 0, endAbs: 0,
    setStart(node, offset) {
      this.startNode = node; this.startOffset = offset
      this.startAbs = node.nodeType === 3 ? startAbs(node) + offset : node.absStart
    },
    setEnd(node, offset) {
      this.endNode = node; this.endOffset = offset
      this.endAbs = node.nodeType === 3 ? startAbs(node) + offset : node.absEnd
    },
    selectNodeContents(node) {
      this.startNode = node; this.endNode = node
      this.startOffset = 0; this.endOffset = 0
      this.startAbs = node.absStart; this.endAbs = node.absEnd
    },
    get startContainer() { return this.startNode },
    get endContainer() { return this.endNode },
    get collapsed() { return this.startAbs === this.endAbs },
    toString() { return bridgeFlatText.slice(this.startAbs, this.endAbs) },
    intersectsNode(node) { return this.startAbs < node.absEnd && this.endAbs > node.absStart },
    getBoundingClientRect() { return { top: 300, left: 20, width: 120, height: 14 } },
    getClientRects() { return [this.getBoundingClientRect()] },
  }
  return range
}
const makeFakeElement = () => ({
  nodeType: 1, attrs: new Map(), children: [], parentNode: null, textContent: '', style: { cssText: '' },
  setAttribute(name, value) { this.attrs.set(name, String(value)) },
  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null },
  appendChild(child) { child.parentNode = this; this.children.push(child); return child },
  removeChild(child) {
    const index = this.children.indexOf(child)
    if (index >= 0) this.children.splice(index, 1)
    child.parentNode = null
    return child
  },
  remove() { if (this.parentNode) this.parentNode.removeChild(this) },
})
const bridgeRoot = makeFakeElement()
bridgeRoot.scrollWidth = 800
bridgeRoot.scrollHeight = 1200
const bridgeBody = makeFakeElement()
bridgeBody.scrollWidth = 800
bridgeBody.scrollHeight = 1200
const bridgeDocument = {
  readyState: 'complete', title: 'bridge fixture', hidden: false, selectionchange: null,
  documentElement: bridgeRoot, body: bridgeBody,
  addEventListener(name, listener) {
    const list = bridgeDocumentListeners.get(name) ?? []
    list.push(listener)
    bridgeDocumentListeners.set(name, list)
  },
  getSelection() { return bridgeSelection },
  querySelectorAll() { return bridgeHosts },
  querySelector(selector) {
    const id = Number(/data-dsr-block-id="(\d+)"/.exec(selector)?.[1])
    return bridgeHosts.find(host => Number(host.getAttribute('data-dsr-block-id')) === id) ?? null
  },
  createTreeWalker(host) {
    let index = 0
    return { nextNode() { return host.textNodes[index++] ?? null } }
  },
  createRange: createBridgeRange,
  createElement() { return makeFakeElement() },
  head: { appendChild(node) { highlightStyleNodes.push(node) } },
}
class BridgeHighlight {
  constructor(...ranges) { this.ranges = ranges }
}
const bridgeSandbox = {
  console, document: bridgeDocument, Map, Set, Uint32Array,
  setTimeout, clearTimeout,
  innerWidth: 800, innerHeight: 600, scrollX: 0, scrollY: 0,
  CSS: { highlights: highlightRegistry },
  Highlight: BridgeHighlight,
  getSelection() { return bridgeDocument.getSelection() },
  crypto: { getRandomValues(values) { values.set([1, 2, 3, 4]); return values } },
  performance: { now: () => 0 },
  requestAnimationFrame(callback) { scheduledFrame = callback; return 1 },
  cancelAnimationFrame() { cancelledFrames += 1; scheduledFrame = null },
  scrollBy(x, y) { scrollCalls.push([x, y]) },
  scrollTo(x, y) { scrollToCalls.push([x, y]) },
  addEventListener(name, listener) {
    const list = bridgeWindowListeners.get(name) ?? []
    list.push(listener)
    bridgeWindowListeners.set(name, list)
  },
}
bridgeSandbox.parent = { postMessage(message) { bridgeMessages.push(message) } }
bridgeSandbox.window = bridgeSandbox
vm.runInNewContext(bridgeSource, bridgeSandbox, { filename: 'html-preview.bridge', timeout: 1000 })
const bridgeReady = bridgeMessages.find(message => message.type === 'ready')
assert.equal(bridgeReady?.channel, HTML_PREVIEW_CHANNEL)
assert.match(bridgeReady?.capability ?? '', /^[0-9a-f]{32}$/,
  'the bridge creates a random per-frame capability before announcing readiness')
const bridgeKeydown = (key, extra = {}) => {
  const event = frameKey(key, {
    code: key.length === 1 ? `Key${key.toUpperCase()}` : key,
    preventDefault() { this.defaultPrevented = true },
    stopPropagation() { this.propagationStopped = true },
    ...extra,
  })
  for (const listener of bridgeWindowListeners.get('keydown') ?? []) listener(event)
  return event
}
const bridgeKeyup = (key, code, extra = {}) => {
  const event = frameKey(key, { code, ...extra })
  for (const listener of bridgeWindowListeners.get('keyup') ?? []) listener(event)
}
const beforeF = bridgeMessages.length
const fEvent = bridgeKeydown('f')
assert.equal(fEvent.defaultPrevented, true)
assert.equal(fEvent.propagationStopped, true)
const forwardedF = bridgeMessages[beforeF]
assert.deepEqual(
  { type: forwardedF.type, phase: forwardedF.phase, key: forwardedF.key, code: forwardedF.code,
    capability: forwardedF.capability, ctrlKey: forwardedF.ctrlKey },
  { type: 'shortcut', phase: 'keydown', key: 'f', code: 'KeyF', capability: bridgeReady.capability, ctrlKey: false },
)
bridgeKeyup('f', 'KeyF')
assert.deepEqual({ phase: bridgeMessages.at(-1).phase, key: bridgeMessages.at(-1).key }, { phase: 'keyup', key: 'f' })
const beforeBackquote = bridgeMessages.length
const backquoteEvent = bridgeKeydown('·', { code: 'Backquote' })
assert.equal(backquoteEvent.defaultPrevented, true, 'the backquote key is forwarded from a focused HTML iframe')
assert.equal(backquoteEvent.propagationStopped, true)
const forwardedBackquote = bridgeMessages[beforeBackquote]
assert.deepEqual(
  { type: forwardedBackquote.type, phase: forwardedBackquote.phase, key: forwardedBackquote.key,
    code: forwardedBackquote.code, capability: forwardedBackquote.capability },
  { type: 'shortcut', phase: 'keydown', key: '·', code: 'Backquote', capability: bridgeReady.capability },
)
bridgeKeyup('·', 'Backquote')
assert.deepEqual({ phase: bridgeMessages.at(-1).phase, key: bridgeMessages.at(-1).key, code: bridgeMessages.at(-1).code },
  { phase: 'keyup', key: '·', code: 'Backquote' })
const beforeSynthetic = bridgeMessages.length
const syntheticF = bridgeKeydown('f', { isTrusted: false })
assert.equal(syntheticF.defaultPrevented, false)
const handledF = bridgeKeydown('f', { defaultPrevented: true })
assert.equal(handledF.defaultPrevented, true, 'an original-page handler keeps the key')
assert.equal(bridgeMessages.length, beforeSynthetic)
const ctrlF = bridgeKeydown('f', { ctrlKey: true })
assert.equal(ctrlF.defaultPrevented, true)
assert.deepEqual({ ctrlKey: bridgeMessages.at(-1).ctrlKey, phase: bridgeMessages.at(-1).phase }, { ctrlKey: true, phase: 'keydown' })
bridgeKeyup('f', 'KeyF', { ctrlKey: true })
const beforeW = bridgeMessages.length
const downW = bridgeKeydown('w')
assert.equal(downW.defaultPrevented, true)
assert.equal(scrollCalls.at(-1)?.[1], -18, 'W moves the HTML iframe up immediately')
assert.equal(bridgeMessages.length, beforeW, 'scroll keys stay inside the sandbox')
assert.equal(typeof scheduledFrame, 'function')
scheduledFrame?.(16)
assert.ok(scrollCalls.length >= 2, 'held W keeps scrolling through requestAnimationFrame')
bridgeKeyup('w', 'KeyW')
assert.equal(cancelledFrames > 0, true, 'releasing W stops its animation frame')

const dispatchBridgeMessage = data => {
  for (const listener of bridgeWindowListeners.get('message') ?? []) {
    listener({ source: bridgeSandbox.parent, data: { channel: HTML_PREVIEW_CHANNEL, ...data } })
  }
}
const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))

const beforeOrdinaryP = bridgeMessages.length
const ordinaryP = bridgeKeydown('p')
assert.equal(ordinaryP.defaultPrevented, false, 'normal HTML reading does not consume P')
assert.equal(bridgeMessages.length, beforeOrdinaryP)
dispatchBridgeMessage({ type: 'immersive', active: true })
const beforeImmersiveP = bridgeMessages.length
const immersiveP = bridgeKeydown('p')
assert.equal(immersiveP.defaultPrevented, true, 'the bridge forwards P once the parent enters immersive reading')
assert.deepEqual(
  { type: bridgeMessages[beforeImmersiveP].type, phase: bridgeMessages[beforeImmersiveP].phase,
    key: bridgeMessages[beforeImmersiveP].key, code: bridgeMessages[beforeImmersiveP].code },
  { type: 'shortcut', phase: 'keydown', key: 'p', code: 'KeyP' },
)
bridgeKeyup('p', 'KeyP')
dispatchBridgeMessage({ type: 'immersive', active: false })
const beforeRestoredP = bridgeMessages.length
assert.equal(bridgeKeydown('p').defaultPrevented, false, 'leaving immersive restores the page\'s literal P')
assert.equal(bridgeMessages.length, beforeRestoredP)

// A multi-block selection is anchored by text offsets, not screen coordinates.
const selectionRange = createBridgeRange()
selectionRange.setStart(bridgeHosts[0].textNodes[0], 1)
selectionRange.setEnd(bridgeHosts[1].textNodes[1], 3)
bridgeSelection = {
  isCollapsed: false, rangeCount: 1,
  getRangeAt: () => selectionRange,
  toString: () => selectionRange.toString(),
  removeAllRanges() { bridgeSelection = null },
}
const beforeSelection = bridgeMessages.length
for (const listener of bridgeDocumentListeners.get('mouseup') ?? []) listener({})
await wait(15)
const selectionMessage = bridgeMessages.slice(beforeSelection).find(message => message.type === 'selection')
assert.ok(selectionMessage, 'the bridge reports a trusted text selection')
assert.equal(selectionMessage.selection.blockId, 1)
assert.equal(selectionMessage.selection.text, '锚点的重点段落另一个带锚点')
assert.deepEqual(JSON.parse(JSON.stringify(selectionMessage.selection.anchor)), {
  start: { blockId: 1, offset: 1 }, end: { blockId: 2, offset: 6 },
}, 'selection offsets cross nested text nodes and blocks without using pixels')
assert.equal(selectionRange.toString(), selectionMessage.selection.text)

dispatchBridgeMessage({ type: 'annotations', items: [{ id: 'hl-1', anchor: selectionMessage.selection.anchor }] })
const annotationHighlight = highlightRegistry.get('study-reader-annotations')
assert.equal(annotationHighlight.ranges.length, 1)
assert.equal(annotationHighlight.ranges[0].toString(), selectionRange.toString())
assert.ok(highlightStyleNodes.some(node => node.textContent.includes('::highlight(study-reader-annotations)')),
  'registered CSS highlights get a stylesheet even on a page without one')
dispatchBridgeMessage({ type: 'annotations', items: [{ id: 'bad', anchor: { start: { blockId: 99, offset: 0 }, end: { blockId: 99, offset: 2 } } }] })
assert.equal(highlightRegistry.has('study-reader-annotations'), false, 'a stale HTML anchor is skipped, not guessed')

dispatchBridgeMessage({ type: 'evidence', blockIds: [1, 2], focusBlockId: 2 })
const evidenceHighlight = highlightRegistry.get('study-reader-evidence')
assert.equal(evidenceHighlight.ranges.length, 2)
assert.equal(evidenceHighlight.ranges[0].toString(), '带锚点的重点段落')
assert.equal(evidenceHighlight.ranges[1].toString(), '另一个带锚点段落')
assert.ok(scrollToCalls.length > 0, 'citation preview scrolls its highlighted range into view')

const readyBeforeHello = bridgeMessages.filter(message => message.type === 'ready').length
dispatchBridgeMessage({ type: 'hello' })
assert.equal(bridgeMessages.filter(message => message.type === 'ready').length, readyBeforeHello + 1,
  'the parent can request a fresh ready handshake after attaching its listener')
dispatchBridgeMessage({ type: 'clear-selection' })
assert.equal(bridgeSelection, null, 'clearing the parent selection also clears the native iframe selection')

// Ctrl+A or a drag into the unanchored page margin can place a boundary at an
// element rather than inside an anchored block. Clamp it to the first/last
// anchored host the Range intersects instead of discarding the highlight.
const allRange = createBridgeRange()
const unanchoredStart = { nodeType: 1, absStart: 0, absEnd: 0, closest: () => null }
const unanchoredEnd = { nodeType: 1, absStart: bridgeFlatText.length, absEnd: bridgeFlatText.length, closest: () => null }
allRange.setStart(unanchoredStart, 0)
allRange.setEnd(unanchoredEnd, 0)
bridgeSelection = {
  isCollapsed: false, rangeCount: 1, getRangeAt: () => allRange, toString: () => allRange.toString(),
  removeAllRanges() { bridgeSelection = null },
}
const beforeAllSelection = bridgeMessages.length
for (const listener of bridgeDocumentListeners.get('mouseup') ?? []) listener({})
await wait(15)
const allSelection = bridgeMessages.slice(beforeAllSelection).find(message => message.type === 'selection')
assert.deepEqual(JSON.parse(JSON.stringify(allSelection?.selection.anchor)), {
  start: { blockId: 1, offset: 0 }, end: { blockId: 2, offset: 8 },
}, 'a document-root selection is clamped to the anchorable text span it intersects')
assert.equal(allSelection.selection.blockId, null, 'the parent takes the block from the clamped anchor when the boundary has no host')

// Ctrl/⌘ + drag is a region selection, separate from the native text Range.
// The rectangle is sent in scrollable-document coordinates and viewport pixels.
const bridgeDocumentEvent = (name, event) => {
  for (const listener of bridgeDocumentListeners.get(name) ?? []) listener(event)
}
const regionPointer = (x, y, extra = {}) => ({
  button: 0, ctrlKey: true, metaKey: false, pointerId: 11, clientX: x, clientY: y,
  target: bridgeHosts[0],
  preventDefault() { this.defaultPrevented = true },
  stopPropagation() { this.propagationStopped = true },
  ...extra,
})
const regionDown = regionPointer(10, 290)
const beforeRegion = bridgeMessages.length
bridgeDocumentEvent('pointerdown', regionDown)
assert.equal(regionDown.defaultPrevented, true, 'Ctrl-drag never starts a native text selection')
assert.equal(bridgeRoot.children.some(node => node.getAttribute('data-study-reader-region-layer') === ''), true,
  'the bridge owns an isolated overlay layer for region marks')
bridgeDocumentEvent('pointermove', regionPointer(230, 350))
bridgeDocumentEvent('pointerup', regionPointer(230, 350))
const regionMessage = bridgeMessages.slice(beforeRegion).findLast(message =>
  message.type === 'selection' && message.selection?.region)
assert.ok(regionMessage, 'the bridge reports a Ctrl-drag region selection')
const selectedRegion = regionMessage.selection.region
assert.deepEqual(JSON.parse(JSON.stringify(regionMessage.selection.rect)), {
  top: 290, left: 10, width: 220, height: 60, bottom: 350,
})
for (const [key, value] of Object.entries({ x: 10 / 800, y: 290 / 1200, width: 220 / 800, height: 60 / 1200 })) {
  assert.ok(Math.abs(selectedRegion[key] - value) < 1e-6, `region ${key} is normalized to the document`)
}
assert.equal(regionMessage.selection.source, 'html')
assert.equal(regionMessage.selection.blockId, 1)
assert.equal(regionMessage.selection.text, '带锚点的重点段落\n另一个 带锚点段落',
  'a region also carries only the anchored text whose rendered lines intersect it')
assert.equal(regionMessage.selection.imagePending, true,
  'a region reports that its visual screenshot is still being captured')
assert.equal(regionMessage.selection.image, null)
await wait(0)
const failedCapture = bridgeMessages.filter(message =>
  message.type === 'selection' && message.selection?.region === selectedRegion).at(-1)
assert.equal(failedCapture?.selection.imagePending, false,
  'a browser without the capture APIs settles the pending screenshot instead of hanging')
assert.equal(failedCapture?.selection.imageError, true)
assert.equal(failedCapture?.selection.image, null, 'no text fallback is presented as a region image')
assert.equal(failedCapture?.selection.text, regionMessage.selection.text,
  'the HTML text remains available to questions even when a screenshot cannot be made')
const beforeRedrag = bridgeMessages.length
bridgeDocumentEvent('pointerdown', regionPointer(10, 290))
assert.equal(bridgeMessages.slice(beforeRedrag).filter(message => message.type === 'selection' && message.selection === null).length, 0,
  'starting a region drag does not emit null first or the parent would send clear-selection and cancel that drag')
bridgeDocumentEvent('pointercancel', regionPointer(10, 290))
assert.equal(bridgeMessages.at(-1)?.selection, null, 'cancelling a region drag explicitly dismisses the selection')
bridgeDocumentEvent('pointerdown', regionPointer(10, 290))
bridgeDocumentEvent('pointermove', regionPointer(230, 350))
bridgeDocumentEvent('pointerup', regionPointer(230, 350))

dispatchBridgeMessage({ type: 'annotations', items: [{ id: 'region-1', anchor: null, region: selectedRegion }] })
const regionLayer = bridgeRoot.children.find(node => node.getAttribute('data-study-reader-region-layer') === '')
const regionMarks = regionLayer?.children.filter(node => node.getAttribute('data-study-reader-region') === 'annotation') ?? []
assert.equal(regionMarks.length, 1, 'persisted HTML region annotations are painted as an overlay')
assert.match(regionMarks[0].style.cssText, /left:10\.00px !important/)
assert.match(regionMarks[0].style.cssText, /top:290\.00px !important/)
assert.match(regionMarks[0].style.cssText, /width:220\.00px !important/)
assert.match(regionMarks[0].style.cssText, /height:60\.00px !important/)
dispatchBridgeMessage({ type: 'annotations', items: [{ id: 'bad-region', region: { x: 0.5, y: 0.5, width: 0, height: 0.2 } }] })
assert.equal(regionLayer.children.filter(node => node.getAttribute('data-study-reader-region') === 'annotation').length, 0,
  'an invalid HTML rectangle is skipped without guessing coordinates')
dispatchBridgeMessage({ type: 'annotations', items: [{ id: 'region-1', region: selectedRegion }] })
const beforeRegionJump = scrollToCalls.length
dispatchBridgeMessage({ type: 'jump', blockId: 1, region: selectedRegion })
assert.ok(scrollToCalls.length > beforeRegionJump, 'jumping to an HTML region scrolls it into view')
assert.ok(regionLayer.children.some(node => node.getAttribute('data-study-reader-region') === 'reveal'),
  'jumping to an HTML region also paints a transient reveal mark')
dispatchBridgeMessage({ type: 'clear-selection' })

assert.ok(HTML_BRIDGE_SCRIPT.includes('function captureRegionImage'),
  'the sandbox bridge contains a raster snapshot implementation for Ctrl/⌘ regions')
assert.ok(HTML_BRIDGE_SCRIPT.includes('foreignObject') && HTML_BRIDGE_SCRIPT.includes('toDataURL'),
  'region snapshots render real HTML through an SVG foreignObject into a bitmap')
assert.ok(HTML_BRIDGE_SCRIPT.includes('function regionCaptureScale') &&
  HTML_BRIDGE_SCRIPT.includes('context.drawImage(image, left, top, width, height, 0, 0, output.width, output.height)'),
  'region snapshots keep the full viewport layout and crop/rasterize the selected box at high resolution')
assert.ok(HTML_BRIDGE_SCRIPT.includes("var viewportWidth = Math.max(1, Math.round(Number(window.innerWidth) || 0) || width)") &&
  HTML_BRIDGE_SCRIPT.includes('width="\' + viewportWidth + \'" height="\''),
  'the SVG foreignObject uses the live iframe viewport width, not the narrow dragged region, so responsive pages do not reflow')
assert.ok(HTML_BRIDGE_SCRIPT.includes("pinned.style.setProperty('position', 'fixed', 'important')") &&
  HTML_BRIDGE_SCRIPT.includes("target.style.setProperty('visibility', 'hidden', 'important')"),
  'sticky/fixed bars are pinned at their captured screen box while keeping sticky flow space')
assert.ok(HTML_BRIDGE_SCRIPT.includes("clone.querySelectorAll('script,[data-study-reader-region-layer],[data-study-reader-highlights]')"),
  'snapshots exclude scripts and the reader overlay so highlights do not appear inside saved pictures')
assert.ok(HTML_BRIDGE_SCRIPT.includes('regionSelection.imageWidth = shot.width') && HTML_BRIDGE_SCRIPT.includes('imagePending = false'),
  'the bridge sends the finished raster and its dimensions back to the reader')

const attributeTricky = '<p data-x="a > b">text</p>'
const extractedTricky = await extractDocument(Buffer.from(attributeTricky), { name: 'tricky.html', extension: 'html' })
const injectedTricky = injectHtmlPreview(attributeTricky, extractedTricky.htmlAnchors)
assert.ok(injectedTricky.includes('<p data-x="a > b" data-dsr-block-id="0">text</p>'), 'a > inside an attribute must not break anchor injection')
assert.equal(injectHtmlPreview('<p>x</p>', [{ blockId: 0, offset: 2 }, { blockId: 1, offset: 2 }, { blockId: -1, offset: 2 }]).match(/data-dsr-block-id=/g).length, 1)

const blockId = doc.blocks.find(block => block.text.includes('折叠内正文。')).id
const built = buildAskPrompt({
  doc, mode: 'reread', anchorId: blockId, question: '这个题解说明了什么？', history: [],
  selections: [{ text: '折叠内正文。', blockId, pdfPage: null, source: 'text' }], references: [],
})
assert.ok(built.prompt.includes('测试文档 · HTML') && built.prompt.includes('第一章 总览'))
assert.ok(built.prompt.includes('折叠内正文。') && built.prompt.includes('用户框选的原文'))
assert.ok(built.prompt.includes('f_{mnp}'), 'formula semantics are available to the question context')

const clientSource = await readFile(new URL('../client.js', import.meta.url), 'utf8')
const helper = clientSource.match(/^([ \t]*)function blockForHtmlSelection\([^\n]*\) \{[\s\S]*?^\1\}/m)
assert.ok(helper, 'client.js must define the HTML selection anchor fallback')
const { blockForHtmlSelection } = vm.runInNewContext(`${helper[0]}\n({ blockForHtmlSelection })`, Object.create(null))
assert.equal(blockForHtmlSelection(doc, '折叠内正文。'), blockId)
assert.equal(blockForHtmlSelection(doc, '不存在的文字'), null)
assert.equal(blockForHtmlSelection({ blocks: [{ id: 0, text: 'short' }, { id: 1, text: 'a sentence with short inside' }] }, 'short'), 0)
assert.equal(blockForHtmlSelection({ blocks: [{ id: 0, text: 'x y z' }, { id: 1, text: 'x y' }, { id: 2, text: 'x y z plus' }] }, 'x y'), 1)
assert.equal(blockForHtmlSelection(null, 'x'), null)
const anchorHelper = clientSource.match(/^([ \t]*)function normalizeHtmlAnchor\([^\n]*\) \{[\s\S]*?^\1\}/m)
assert.ok(anchorHelper, 'client.js must validate iframe-provided HTML anchors')
const { normalizeHtmlAnchor } = vm.runInNewContext(`${anchorHelper[0]}\n({ normalizeHtmlAnchor })`, Object.create(null))
const anchorDoc = { blocks: [{ id: 0 }, { id: 1 }] }
assert.deepEqual(
  JSON.parse(JSON.stringify(normalizeHtmlAnchor({
    start: { blockId: 0, offset: 2 }, end: { blockId: 1, offset: 3 }, extra: 'discard',
  }, anchorDoc))),
  { start: { blockId: 0, offset: 2 }, end: { blockId: 1, offset: 3 } },
)
for (const bad of [
  null, {}, { start: { blockId: 0, offset: 2 }, end: { blockId: 0, offset: 2 } },
  { start: { blockId: 0, offset: 5 }, end: { blockId: 0, offset: 2 } },
  { start: { blockId: 1, offset: 0 }, end: { blockId: 0, offset: 2 } },
  { start: { blockId: 9, offset: 0 }, end: { blockId: 9, offset: 2 } },
  { start: { blockId: 0, offset: -1 }, end: { blockId: 0, offset: 2 } },
  { start: { blockId: 0, offset: 0 }, end: { blockId: 0, offset: 1.5 } },
]) assert.equal(normalizeHtmlAnchor(bad, anchorDoc), null)
const regionHelperSource = ['normalizeHtmlRegion', 'sameHtmlAnchor', 'htmlAnchorContains', 'htmlRegionOverlap', 'htmlRegionCovers', 'matchingHighlights']
  .map(name => {
    const definition = clientSource.match(new RegExp(`^([ \\t]*)function ${name}\\([^\\n]*\\) \\{[\\s\\S]*?^\\1\\}`, 'm'))
    assert.ok(definition, `client.js must define ${name} for HTML region validation and highlight matching`)
    return definition[0]
  }).join('\n')
const { normalizeHtmlRegion, htmlRegionOverlap, matchingHighlights } = vm.runInNewContext(
  `${regionHelperSource}\n({ normalizeHtmlRegion, htmlRegionOverlap, matchingHighlights })`,
  Object.create(null),
)
const regionInput = { x: 0.0125, y: 0.25, width: 0.5, height: 0.125, extra: 'discard' }
assert.deepEqual(JSON.parse(JSON.stringify(normalizeHtmlRegion(regionInput))), { x: 0.0125, y: 0.25, width: 0.5, height: 0.125 })
for (const bad of [
  null, [], {}, { ...regionInput, width: 0 }, { ...regionInput, height: -0.1 },
  { ...regionInput, x: -0.01 }, { ...regionInput, y: 0.9, height: 0.2 },
  { ...regionInput, x: 0.8, width: 0.3 }, { ...regionInput, x: NaN }, { ...regionInput, width: Infinity },
]) assert.equal(normalizeHtmlRegion(bad), null)
assert.ok(htmlRegionOverlap(regionInput, { x: 0.02, y: 0.25, width: 0.5, height: 0.125 }) > 0.9)
assert.equal(htmlRegionOverlap(regionInput, { x: 0.75, y: 0.75, width: 0.2, height: 0.2 }), 0)
const highlightAnchor = { start: { blockId: 2, offset: 1 }, end: { blockId: 2, offset: 5 } }
const highlightItems = [
  { id: 'text-highlight', type: 'highlight', htmlAnchor: highlightAnchor },
  { id: 'text-note', type: 'note', htmlAnchor: highlightAnchor },
  { id: 'region-highlight', type: 'highlight', htmlRegion: regionInput },
  { id: 'pdf-highlight', type: 'highlight', pdfPage: 2, crop: { x: 0.1, y: 0.1, width: 0.4, height: 0.2 } },
]
assert.deepEqual(Array.from(matchingHighlights(highlightItems, { source: 'html', htmlAnchor: highlightAnchor }), item => item.id), ['text-highlight'])
assert.deepEqual(Array.from(matchingHighlights(highlightItems, {
  source: 'html', htmlAnchor: { start: { blockId: 2, offset: 2 }, end: { blockId: 2, offset: 4 } },
}), item => item.id), ['text-highlight'], 'selecting part of a highlighted passage still removes that highlight')
assert.deepEqual(Array.from(matchingHighlights(highlightItems, { source: 'region', htmlRegion: { ...regionInput, x: 0.0126 } }), item => item.id), ['region-highlight'])
assert.deepEqual(Array.from(matchingHighlights(highlightItems, {
  source: 'region', htmlRegion: { x: 0.1, y: 0.3, width: 0.2, height: 0.05 },
}), item => item.id), ['region-highlight'], 'a fully highlighted subregion is also matched')
assert.deepEqual(Array.from(matchingHighlights(highlightItems, { source: 'region', htmlRegion: { x: 0.75, y: 0.75, width: 0.2, height: 0.2 } })), [])
assert.deepEqual(Array.from(matchingHighlights(highlightItems, { source: 'region', pdfPage: 2, crop: { x: 0.1, y: 0.1, width: 0.4, height: 0.2 } }), item => item.id), ['pdf-highlight'])
const imageHelperSource = ['normalizeHtmlImage', 'htmlImageSize'].map(name => {
  const definition = clientSource.match(new RegExp(`^([ \\t]*)function ${name}\\([^\\n]*\\) \\{[\\s\\S]*?^\\1\\}`, 'm'))
  assert.ok(definition, `client.js must define ${name} for HTML region screenshots`)
  return definition[0]
}).join('\n')
const { normalizeHtmlImage, htmlImageSize } = vm.runInNewContext(
  `${imageHelperSource}\n({ normalizeHtmlImage, htmlImageSize })`, Object.create(null))
const validImage = 'data:image/png;base64,' + 'A'.repeat(48)
assert.equal(normalizeHtmlImage(validImage), validImage)
assert.equal(normalizeHtmlImage('data:image/jpeg;base64,' + 'B'.repeat(48)).slice(0, 23), 'data:image/jpeg;base64,')
for (const bad of [
  null, '', 'not-an-image', 'javascript:alert(1)', 'data:image/svg+xml;base64,' + 'A'.repeat(48),
  'data:image/png;base64,has spaces' + 'A'.repeat(40), 'data:image/png;base64,' + 'A'.repeat(2_000_000),
  { image: validImage }, validImage + '<script>',
]) assert.equal(normalizeHtmlImage(bad), null)
assert.equal(htmlImageSize(120), 120)
for (const bad of [null, undefined, 0, -4, 1.5, 4097, 'x']) assert.equal(htmlImageSize(bad), null)
assert.ok(clientSource.includes("const HTML_CHANNEL = 'study-reader-html-v1'"))
assert.ok(clientSource.includes("const HTML_DOC_EXTENSIONS = new Set(['html', 'htm'])"))
assert.ok(clientSource.includes('HTML_DOC_EXTENSIONS.has(doc.extension)'))
assert.ok(clientSource.includes("t('htmlSelectionHint')"))
assert.ok(clientSource.includes("setSearchPositionStatus('searchPositionHtml')"))
assert.ok(clientSource.includes('htmlAnchor = normalizeHtmlAnchor(raw.anchor, doc)'))
assert.ok(clientSource.includes('htmlAnchor: normalizeHtmlAnchor(selected.htmlAnchor, doc)'))
assert.ok(clientSource.includes("postToFrame({ type: 'annotations', items })"))
assert.ok(clientSource.includes('htmlRegion = normalizeHtmlRegion(raw.region)'))
assert.ok(clientSource.includes('htmlImage = normalizeHtmlImage(raw.image)'))
assert.ok(clientSource.includes('htmlImagePending: raw.imagePending === true && htmlImage === null'))
assert.ok(clientSource.includes('htmlImageError: raw.imageError === true || imageInvalid'))
assert.ok(clientSource.includes("htmlRegion, rect, source: 'region'"))
assert.ok(clientSource.includes('region: normalizeHtmlRegion(pending.htmlRegion)'))
assert.ok(clientSource.includes("kind: 'html-region'"))
assert.ok(clientSource.includes("kind: 'html-region', htmlImage: image"), 'Z stores the screenshot bytes on a region clip')
assert.ok(!clientSource.includes("kind: 'html-region', text:"), 'a region excerpt never falls back to a text-only row')
assert.ok(clientSource.includes("htmlRegionImagePending: '正在生成区域截图，请稍候再按 Z'"))
assert.ok(clientSource.includes("htmlRegionImageUnavailable: '未能生成区域截图，请重新按住 Ctrl/⌘ 框选区域'"))
assert.ok(clientSource.includes("className: 'dsr-clip-canvas dsr-clip-html-canvas', src: image, alt: t('quoteRegionOnly'), draggable: false") &&
  clientSource.includes('width: imageWidth ?? undefined, height: imageHeight ?? undefined') &&
  clientSource.includes('style: { maxWidth: `calc(var(--dsr-clip-image-max-height, 320px) * ${aspect.toFixed(4)})` }'),
  'the excerpt panel displays saved HTML regions as enlarged, aspect-safe pictures, not extracted text')
assert.ok(clientSource.includes("const image = normalizeHtmlImage(selected.htmlImage)"))
assert.ok(clientSource.includes('const intent = clipShortcutIntent(selection)'))
const clipBranchStart = clientSource.indexOf("else if (command === 'clip') {")
const clipBranchEnd = clientSource.indexOf("else if (command === 'new-chat')", clipBranchStart)
assert.doesNotMatch(clientSource.slice(clipBranchStart, clipBranchEnd), /matchingHighlights|removeHighlightMatches/)
assert.match(clientSource, /if\(type==='highlight'\) \{[\s\S]*matchingHighlights\(annotations,selection\)[\s\S]*removeHighlightMatches\(matches\)/)
assert.ok(clientSource.includes("title: t('selectionClip') + ' (Z)'"))
assert.ok(clientSource.includes("(highlighted ? t('removeHighlight') : t('highlight')) + ' (E)'"))
assert.ok(clientSource.includes("showHtmlPreview ? h(HtmlEvidencePreview, {"))
assert.match(clientSource, /function HtmlEvidencePreview\(/)
assert.match(clientSource, /className: 'dsr-evidence-html'/)

const files = new Map([
  ['C:\\study-test\\guide.html', Buffer.from(html, 'utf8')],
  ['C:\\study-test\\notes.htm', Buffer.from('<!doctype html><h1>Short note</h1><p>HTML note body.</p>', 'utf8')],
  ['C:\\study-test\\plain.txt', Buffer.from('not supported', 'utf8')],
])
const root = 'C:\\study-test\\'
const fs = {
  async resolve(path) { return { targetKey: `test:${path}`, displayPath: path } },
  async stat(target) {
    const display = target?.displayPath
    if (display === root.slice(0, -1)) return { type: 'directory', version: 'dir1' }
    const bytes = files.get(display)
    return bytes === undefined ? undefined : { type: 'file', size: bytes.byteLength, version: 'v1' }
  },
  async readBytes(target) {
    const bytes = files.get(target?.displayPath)
    if (bytes === undefined) throw new Error('file not found')
    return new Uint8Array(bytes)
  },
  async listDir() {
    return [...files.entries()].map(([path, bytes]) => ({
      name: path.slice(root.length), type: 'file', size: bytes.byteLength,
      target: { targetKey: `test:${path}`, displayPath: path },
    }))
  },
}
const storage = await mkdtemp(join(tmpdir(), 'dsh-study-html-'))
let route
const ctx = {
  webServer: { register(value) { route = value; return () => { route = undefined } } },
  inject() {},
  effect(fn) { const dispose = fn(); return () => { if (typeof dispose === 'function') dispose() } },
  get(name) {
    if (name === 'fs') return fs
    if (name === 'workingDirectory') return { defaultDirectory: root }
    if (name === 'workspaceRegistry') return { list: () => [] }
    return undefined
  },
}
const host = installStudyHost(ctx, {
  maxDocumentBytes: 0,
  annotationDirectory: join(storage, 'annotations'),
  readingPositionDirectory: join(storage, 'positions'),
  pageNumberingDirectory: join(storage, 'page-numbering'),
  conversationDirectory: join(storage, 'conversations'),
  libraryDirectory: join(storage, 'library'),
})
const server = createServer((req, res) => {
  route.handler(req, res).catch(error => { if (!res.headersSent) res.writeHead(500); res.end(String(error)) })
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const base = `http://127.0.0.1:${server.address().port}/api/dsh-study`
const post = async (path, body) => {
  const response = await fetch(base + path, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-dsh-study': '1' }, body: JSON.stringify(body),
  })
  const text = await response.text()
  return { response, text, body: text ? JSON.parse(text) : undefined }
}
try {
  const listing = await (await fetch(base + '/list?path=' + encodeURIComponent(root.slice(0, -1)))).json()
  assert.equal(listing.ok, true)
  const byName = new Map(listing.entries.map(entry => [entry.name, entry]))
  assert.equal(byName.get('guide.html').supported, true)
  assert.equal(byName.get('notes.htm').supported, true)
  assert.equal(byName.get('plain.txt').supported, false)

  const boot = await (await fetch(base + '/bootstrap')).json()
  assert.ok(boot.supported.includes('html') && boot.supported.includes('htm'))

  const opened = await post('/open', { path: 'C:\\study-test\\guide.html' })
  assert.equal(opened.response.status, 200, opened.text)
  const openedDoc = opened.body.doc
  assert.equal(openedDoc.kind, 'html')
  assert.equal(openedDoc.canPreview, true)
  assert.equal(openedDoc.extraction, undefined)
  assert.ok(openedDoc.htmlAnchors.length > 10)
  assert.ok(openedDoc.blocks.some(block => block.text.includes('折叠内正文。')))
  assert.equal(JSON.stringify(openedDoc).includes('data-study-reader-bridge'), false)
  const htm = await post('/open', { path: 'C:\\study-test\\notes.htm' })
  assert.equal(htm.response.status, 200)
  assert.equal(htm.body.doc.extension, 'htm')
  assert.equal(htm.body.doc.kind, 'html')
  assert.equal(htm.body.doc.title, 'Short note')

  const previewResponse = await fetch(base + '/preview?id=' + openedDoc.id)
  const previewText = await previewResponse.text()
  assert.equal(previewResponse.status, 200)
  assert.match(previewResponse.headers.get('content-type'), /^text\/html; charset=utf-8/)
  assert.equal(previewResponse.headers.get('content-security-policy'), HTML_PREVIEW_CSP)
  assert.equal(previewResponse.headers.get('referrer-policy'), 'no-referrer')
  assert.equal(previewResponse.headers.get('x-content-type-options'), 'nosniff')
  assert.ok(previewResponse.headers.get('content-disposition').startsWith('inline;'))
  assert.ok(previewText.includes('data-study-reader-bridge'))
  assert.ok(previewText.includes(`data-dsr-block-id="${headingId}">第一章 总览</h1>`))
  assert.ok(previewText.includes("window.__inner = 'original-script'"))
  assert.ok(previewText.includes('<nav>导航噪音</nav>'), 'the sandboxed original keeps its navigation while extracted text omits it')
  assert.equal((previewText.match(/ data-dsr-block-id="/g) ?? []).length, openedDoc.htmlAnchors.length)

  const pageResponse = await fetch(base + `/page?id=${openedDoc.id}&n=1&w=400`)
  const pageBody = await pageResponse.json()
  assert.equal(pageResponse.status, 415)
  assert.equal(pageBody.error.code, 'page-image-unavailable')

  const blocks = openedDoc.blocks
  const quoteBlock = blocks.find(block => block.text === '引用内容')
  const evidence = await (await fetch(base + '/evidence?id=' + openedDoc.id + '&ref=' + encodeURIComponent(`[B${quoteBlock.id}]`))).json()
  assert.equal(evidence.evidence.quote, '引用内容')
  assert.equal(evidence.evidence.blockId, quoteBlock.id)
  assert.equal(evidence.evidence.pdfPage, null)
  assert.equal(evidence.evidence.canPreview, false)
  assert.equal(evidence.evidence.previewKind, 'html')
  assert.deepEqual(evidence.evidence.htmlBlockIds, [quoteBlock.id])
  assert.equal(evidence.evidence.documentKind, 'html')

  const moved = await post('/reading-position', { docId: openedDoc.id, position: { pageNumber: 1, x: 0, y: 0.42 }, writerId: 'html-test', revision: 1 })
  assert.equal(moved.response.status, 200, moved.text)
  assert.equal(moved.body.position.y, 0.42)
  const badPage = await post('/reading-position', { docId: openedDoc.id, position: { pageNumber: 2, x: 0, y: 0.2 }, writerId: 'html-test', revision: 2 })
  assert.equal(badPage.response.status, 400)
  assert.equal(badPage.body.error.code, 'bad-page')
  const restored = await (await fetch(base + '/reading-position?id=' + openedDoc.id)).json()
  assert.equal(restored.position.pageNumber, 1)
  assert.equal(restored.position.y, 0.42)
} finally {
  await new Promise(resolve => server.close(resolve))
  host.dispose()
  await rm(storage, { recursive: true, force: true })
}

console.log('ok: HTML extraction, KaTeX semantics, isolated preview, anchors, selection fallback and host routes')
