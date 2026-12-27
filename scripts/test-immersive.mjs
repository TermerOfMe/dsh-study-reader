import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import vm from 'node:vm'

const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')

function functionDefinition(name) {
  const definitions = [...source.matchAll(new RegExp(`^([ \\t]*)function ${name}\\(([^\\n]*)\\) \\{[\\s\\S]*?^\\1\\}`, 'gm'))]
  assert.equal(definitions.length, 1, `client.js must define exactly one extractable ${name}`)
  return definitions[0][0]
}

const clipShortcutIntent = vm.runInNewContext(
  `(${functionDefinition('clipShortcutIntent')})`,
  Object.create(null),
  { filename: 'client.js:clipShortcutIntent', timeout: 1000 },
)
assert.equal(typeof clipShortcutIntent, 'function')

test('Z always saves a selection and opens the panel without one, independently of highlights', () => {
  assert.equal(clipShortcutIntent(null), 'toggle')
  assert.equal(clipShortcutIntent(undefined), 'toggle')
  assert.equal(clipShortcutIntent({ source: 'region', crop: { x: 0, y: 0, width: 0.2, height: 0.2 } }), 'save')
  assert.equal(clipShortcutIntent({ source: 'pdf', text: 'selected text' }), 'save')
  assert.equal(clipShortcutIntent({ source: 'html', text: 'selected HTML text' }), 'save')
  assert.equal(clipShortcutIntent({ source: 'region', htmlRegion: { x: 0, y: 0, width: 0.2, height: 0.2 } }), 'save')
})

test('the page Z handler only saves or toggles excerpts and never touches highlights', () => {
  const start = source.indexOf("else if (command === 'clip') {")
  const end = source.indexOf("else if (command === 'new-chat')", start)
  assert.ok(start >= 0 && end > start, 'the clip command branch must exist before new-chat')
  const branch = source.slice(start, end)
  assert.match(branch, /const intent = clipShortcutIntent\(selection\)/)
  assert.match(branch, /if \(intent === 'save'\) saveClip\(selection\)/)
  assert.doesNotMatch(branch, /matchingHighlights|removeHighlightMatches|removeAnnotation/)
  assert.match(branch, /else \{[\s\S]*setSearchOpen\(false\)[\s\S]*setTocOpen\(false\)[\s\S]*setClipsOpen\(value => !value\)/)
})

test('the empty HTML excerpt window explains text and region selection', () => {
  assert.ok(source.includes("clipsEmptyHtml: '还没有摘录。拖选 HTML 原貌中的文字，或按住 Ctrl/⌘ 框选区域，再按 Z 保存；按 E 高亮或取消高亮。'"))
  assert.ok(source.includes("clipsEmptyHtml: 'No excerpts yet. Select HTML text or hold Ctrl/⌘ and drag a region, then press Z; press E to highlight or remove a highlight.'"))
  assert.match(source, /HTML_DOC_EXTENSIONS\.has\(doc\.extension\) \? 'clipsEmptyHtml' : 'clipsEmpty'/)
})

test('the selection bar puts the highlight toggle on E and disables text-only actions for an empty region', () => {
  assert.match(source, /function SelectionBar\(\{[^\n]*highlighted = false \}\)/)
  assert.match(source, /const regionNoText = Boolean\(selection\.htmlRegion\) && String\(selection\.text \?\? ''\)\.trim\(\) === ''/)
  assert.ok(source.includes("title: t('selectionClip') + ' (Z)'"))
  assert.ok(source.includes("(highlighted ? t('removeHighlight') : t('highlight')) + ' (E)'"))
  assert.ok(source.includes("onClip: () => saveClip(selection)"))
  assert.ok(source.includes('highlighted: matchingHighlights(annotations, selection).length > 0'))
  assert.match(source, /disabled: regionNoText, title: regionTitle \|\| t\('selectionTranslate'\)/)
  const start = source.indexOf('      const annotationFromSelection = type => {')
  const end = source.indexOf('      // Excerpts are deliberately session-only', start)
  assert.ok(start > 0 && end > start)
  const handler = source.slice(start, end)
  assert.match(handler, /if\(type==='highlight'\) \{[\s\S]*matchingHighlights\(annotations,\s*selection\)[\s\S]*removeHighlightMatches\(matches\)/)
})

test('entering immersive reading uses the user gesture, verifies fullscreen, and opens the Q&A pane', () => {
  const match = source.match(/const enterImmersive = useCallback\(async \(\) => \{([\s\S]*?)\n      \}, \[chatOpen, doc, showToast, t\]\)/)
  assert.ok(match, 'enterImmersive must be the actual useCallback')
  const body = match[1]
  const requestAt = body.indexOf('pending = root.requestFullscreen()')
  const awaitAt = body.indexOf('await pending')
  assert.ok(requestAt >= 0 && awaitAt > requestAt, 'requestFullscreen must stay synchronous with the click user activation')
  assert.match(body, /document\.fullscreenEnabled === false/)
  assert.match(body, /catch \(error\) \{[\s\S]*showToast\(tr\(t, 'immersiveFailed', \{ message:/)
  assert.match(body, /document\.fullscreenElement !== root/)
  assert.match(body, /immersiveRef\.current = true[\s\S]*setImmersive\(true\)/)
  assert.match(body, /setTocOpen\(false\)[\s\S]*setSearchOpen\(false\)[\s\S]*setClipsOpen\(false\)/)
  assert.match(body, /setSelection\(null\)/)
  assert.match(body, /if \(immersiveChatRestoreRef\.current === null\) immersiveChatRestoreRef\.current = chatOpen/)
  assert.match(body, /setChatOpen\(true\)/)
  assert.match(body, /setPanelTab\('chat'\)/)
})

test('exiting calls the real Fullscreen API and fails visibly instead of faking normal mode', () => {
  const match = source.match(/const exitImmersive = useCallback\(\(\) => \{([\s\S]*?)\n      \}, \[showToast, t\]\)/)
  assert.ok(match, 'exitImmersive must be the actual useCallback')
  const body = match[1]
  assert.match(body, /document\.fullscreenElement !== root/)
  assert.match(body, /typeof document\.exitFullscreen !== 'function'/)
  assert.match(body, /const pending = document\.exitFullscreen\(\)/)
  assert.match(body, /pending\.catch\(fail\)/)
  assert.match(body, /showToast\(tr\(t, 'immersiveExitFailed', \{ message:/)
})

test('immersive state follows fullscreenchange and cleans up on unmount', () => {
  assert.ok(source.includes("document.addEventListener('fullscreenchange', onFullscreenChange)"))
  assert.ok(source.includes("document.removeEventListener('fullscreenchange', onFullscreenChange)"))
  assert.match(source, /const active = root !== null && document\.fullscreenElement === root[\s\S]*immersiveRef\.current = active[\s\S]*setImmersive\(active\)/)
  assert.match(source, /if \(immersiveChatRestoreRef\.current !== null\) \{[\s\S]*setChatOpen\(immersiveChatRestoreRef\.current\)[\s\S]*immersiveChatRestoreRef\.current = null/)
  assert.match(source, /if \(root && document\.fullscreenElement === root && typeof document\.exitFullscreen === 'function'\) \{[\s\S]*document\.exitFullscreen\(\)\.catch\(\(\) => \{\}\)/)
})

test('Escape is captured before dialogs and the iframe bridge and exits immersive reading', () => {
  assert.ok(source.includes("window.addEventListener('keydown', onEscape, true)"))
  assert.ok(source.includes("window.removeEventListener('keydown', onEscape, true)"))
  assert.match(source, /if \(event\.key !== 'Escape' \|\| event\.isComposing \|\| event\.keyCode === 229\) return/)
  assert.match(source, /event\.preventDefault\(\)[\s\S]*event\.stopPropagation\(\)[\s\S]*event\.stopImmediatePropagation\?\.\(\)[\s\S]*if \(!event\.repeat\) exitImmersive\(\)/)
  const escapeEffect = source.match(/useEffect\(\(\) => \{\n        if \(!immersive\) return undefined\n        const onEscape = event => \{[\s\S]*?\}, \[immersive, exitImmersive\]\)/)
  assert.ok(escapeEffect, 'Escape handling must be an effect gated by immersive state')
  assert.ok(escapeEffect[0].includes("window.addEventListener('keydown', onEscape, true)"))
})

test('the immersive class is wired to StudyPage and its top-bar entry is available only with an original', () => {
  assert.ok(source.includes("cls('dsr-root', immersive && 'dsr-immersive')"))
  assert.ok(source.includes('onImmersive: () => { void enterImmersive() }'))
  assert.ok(source.includes("doc !== null && doc.canPreview"))
  assert.ok(source.includes("'aria-label': t('immersive')"))
  assert.ok(source.includes("title: t('immersiveHint')"))
  assert.ok(source.includes("immersiveHint: '沉浸阅读（全屏，仅保留原貌与问答；按 · 进入/退出，P 看目录，Esc 退出）'"))
  assert.ok(source.includes("immersiveHint: 'Immersive reading (full screen with only the original and Q&A; · toggles, P views contents, Esc exits)'"))
})

test('the dot/backquote command toggles the existing immersive entry and exit instead of adding another path', () => {
  const branch = source.match(/if \(command === 'immersive'\) \{([\s\S]*?)\n        \}\n        else if \(command === 'search'\)/)
  assert.ok(branch, 'onReaderKeyDown must handle the immersive command')
  assert.match(branch[1], /if \(immersiveRef\.current\) exitImmersive\(\)/)
  assert.match(branch[1], /else void enterImmersive\(\)/)
  assert.ok(source.includes("event.code === 'Backquote' || literal === '·' || literal === '`' || literal === '~'"))
})

test('P opens the existing outline only in immersive reading and can close it again', () => {
  assert.ok(source.includes("function keyboardCommand(event, scope, immersive = false)"))
  assert.ok(source.includes("if (immersive === true && literal === 'p' && (scope === 'page' || scope === 'reader')) return 'toc'"))
  assert.ok(source.includes("keyboardCommand(event, 'page', immersiveRef.current)"))
  assert.ok(source.includes("keyboardCommand(event, 'reader', immersiveRef.current)"))
  const dialogBranch = source.match(/if \(dialogs\.length\) \{([\s\S]*?)\n        \}\n        if \(event\.key === 'Escape'\)/)
  assert.ok(dialogBranch, 'the top-dialog branch must stay extractable')
  assert.match(dialogBranch[1], /tocOpen && dialogs\[dialogs\.length - 1\] === tocRef\.current[\s\S]*keyboardCommand\(event, 'page', immersiveRef\.current\) === 'toc'[\s\S]*setTocOpen\(false\)/)
  assert.ok(source.includes("postToFrame({ type: 'immersive', active: immersiveRef.current })"))
  assert.match(source, /h\(HtmlOriginalView, \{[\s\S]*?\n\s+immersive,/)
})

test('the PDF region draft box is mounted inside the fullscreen top layer during a drag', () => {
  const start = source.indexOf('        const boxElement = () => {')
  const end = source.indexOf('        const removeBox = () => {', start)
  assert.ok(start >= 0 && end > start, 'the draft-box factory must stay extractable')
  const factory = source.slice(start, end)
  assert.ok(factory.includes('const host = document.fullscreenElement ?? document.body'))
  assert.ok(factory.includes('host.appendChild(box)'), 'the draft must be appended to the element fullscreen actually paints')
  assert.ok(!factory.includes('document.body.appendChild(box)'), 'a body-level draft disappears while the reader is full screen')
})

test('immersive CSS hides plugin chrome but never the two content panes or the composer', () => {
  const cssMatch = source.match(/const CSS = String\.raw`([\s\S]*?)`\n/)
  assert.ok(cssMatch, 'client.js must keep its embedded CSS block')
  const css = cssMatch[1]
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(match => ({
    selectors: match[1].split(',').map(value => value.trim()),
    body: match[2].trim(),
  }))
  const hides = selector => rules.some(rule => rule.selectors.includes(selector) && /display\s*:\s*none/.test(rule.body))
  const hidden = [
    '.dsr-root.dsr-immersive .dsr-header',
    '.dsr-root.dsr-immersive .dsr-original-warnings',
    '.dsr-root.dsr-immersive .dsr-original-bar',
    '.dsr-root.dsr-immersive .dsr-original > .dsr-warning',
    '.dsr-root.dsr-immersive .dsr-side-head',
    '.dsr-root.dsr-immersive .dsr-side-tabs',
    '.dsr-root.dsr-immersive .dsr-mode-box',
    '.dsr-root.dsr-immersive .dsr-usage-bar',
    '.dsr-root.dsr-immersive .dsr-translate-head',
    '.dsr-root.dsr-immersive .dsr-translate-clear',
    '.dsr-root.dsr-immersive .dsr-scrim',
  ]
  for (const selector of hidden) assert.ok(hides(selector), `${selector} must be hidden in immersive reading`)
  const preserved = [
    '.dsr-root.dsr-immersive .dsr-reader-col',
    '.dsr-root.dsr-immersive .dsr-html-stage',
    '.dsr-root.dsr-immersive .dsr-pdf-scroll',
    '.dsr-root.dsr-immersive .dsr-side-scroll',
    '.dsr-root.dsr-immersive .dsr-composer',
  ]
  for (const selector of preserved) assert.equal(hides(selector), false, `${selector} must stay visible`)
  const sideRule = rules.find(rule => rule.selectors.includes('.dsr-root.dsr-immersive .dsr-side'))
  assert.ok(sideRule, 'immersive reading needs a side-panel layout override for narrow screens')
  assert.match(sideRule.body, /position\s*:\s*relative/)
  assert.match(sideRule.body, /top\s*:\s*auto/)
  assert.match(sideRule.body, /bottom\s*:\s*auto/)
  assert.match(sideRule.body, /box-shadow\s*:\s*none/)
  assert.ok(rules.some(rule => rule.selectors.some(selector => selector === '.dsr-root:fullscreen') && rule.body.includes('100vw') && rule.body.includes('100vh')))
})
