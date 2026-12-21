import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import vm from 'node:vm'
import { resolveEvidence } from '../lib/evidence.js'

const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')
const literal = /^ {4}const INLINE_RE = (\/.*\/g)$/m.exec(source)?.[1]
assert.ok(literal, 'the client citation regex must stay extractable')
const INLINE_RE = vm.runInNewContext(`(${literal})`)

function citationTokens(value) {
  return [...value.matchAll(new RegExp(INLINE_RE.source, 'g'))].map(match => match[0])
}

function citationReferenceId() {
  const start = source.indexOf('    function citationReferenceId')
  const end = source.indexOf('    function Citation(')
  assert.ok(start > 0 && end > start, 'citationReferenceId must be extractable')
  const context = vm.createContext({})
  vm.runInContext(`${source.slice(start, end)}\nglobalThis.__id = citationReferenceId`, context)
  return context.__id
}

test('combined page+block labels and R-prefixed labels render as citations', () => {
  const expected = [
    '[B12]', '[B169–B175]', '[第 3 页]', '[第 2 张]',
    '[第 2 页 · B28–B31]', '[B28–B31 · 第 2 页]', '[第 2 页·B28]', '[第 2 页 B28]', '[第 2 页｜B28]',
    '[R1·B12]', '[R1·第 2 页]', '[R1·第 2 页 · B28–B31]', '[R1｜B12]',
  ]
  for (const token of expected) assert.deepEqual(citationTokens(`依据 ${token} 继续`), [token], token)
})

test('near misses and broken labels stay plain text instead of becoming links', () => {
  for (const value of ['[第 2 节]', '[B12.5]', '[R1]', '[B]', '[第 2 页 · foo]', '[[AHEAD:B1]]', '[B12\n第 2 页]']) {
    assert.deepEqual(citationTokens(value), [], value)
  }
})

test('reference ids are recognized for routing evidence to the cited document', () => {
  const referenceId = citationReferenceId()
  assert.equal(referenceId('[R1·B12]'), 'R1')
  assert.equal(referenceId('[R2·第 2 页 · B28]'), 'R2')
  assert.equal(referenceId('[B12]'), '')
  assert.equal(referenceId('[第 2 页 · B12]'), '')
})

test('the same combined token resolves through the Host evidence resolver', () => {
  const doc = { kind: 'pdf', title: 'x', pages: [{ label: '第 2 页', pdfPage: 2 }, { label: '第 3 页', pdfPage: 3 }],
    blocks: [
      { id: 27, page: 0, text: 'first' }, { id: 28, page: 0, text: 'second' },
      { id: 29, page: 1, text: 'third' }, { id: 30, page: 1, text: 'fourth' },
    ] }
  const evidence = resolveEvidence(doc, '[第 2 页 · B28–B30]', { pageCount: 10 })
  assert.ok(evidence, 'combined token resolves')
  assert.deepEqual(evidence.blocks.map(block => block.blockId), [28, 29, 30])
  assert.equal(evidence.referenceId, null)
  const referenced = resolveEvidence(doc, '[R1·第 2 页 · B28–B30]', { pageCount: 10 })
  assert.equal(referenced.referenceId, 'R1')
  assert.equal(referenced.blockId, 28)
})

test('the evidence dialog highlights the cited lines on the page instead of printing them', () => {
  const start = source.indexOf('    function EvidenceDialog(')
  const end = source.indexOf('    function AnnotationDialog(')
  assert.ok(start > 0 && end > start, 'EvidenceDialog must be extractable')
  const dialog = source.slice(start, end)
  assert.match(dialog, /className: ?'dsr-evidence-hit'/)
  assert.match(dialog, /w=2400/)
  assert.match(dialog, /data\.canPreview === true/)
  assert.match(dialog, /data\.documentId/)
  assert.match(dialog, /mergeEvidenceHits\(rawHits\)/)
  assert.match(dialog, /hits\.map\(/)
  assert.match(dialog, /block\?\.pdfPage !== shotPage/)
  // The text excerpt survives only as the fallback when no page image exists.
  assert.match(dialog, /data\.quote \? h\('blockquote'/)
  assert.match(dialog, /imageError \? h\('p'/)
  assert.match(source, /\.dsr-evidence-hit\{[^}]*rgba\(250,204,21,\.45\)/)
  assert.doesNotMatch(source.match(/\.dsr-evidence-hit\{[^}]+\}/)[0], /mix-blend-mode/)
})

test('HTML citations open the sandboxed original preview and highlight only cited anchored blocks', () => {
  const previewStart = source.indexOf('    function HtmlEvidencePreview(')
  const previewEnd = source.indexOf('    function EvidenceDialog(', previewStart)
  assert.ok(previewStart > 0 && previewEnd > previewStart, 'HtmlEvidencePreview must be extractable')
  const preview = source.slice(previewStart, previewEnd)
  assert.match(preview, /sandbox: 'allow-scripts'/)
  assert.match(preview, /APP_BASE \+ '\/preview\?id=' \+ encodeURIComponent\(documentId\)/)
  assert.match(preview, /data\.type === 'ready'/)
  assert.match(preview, /data\.capability !== capabilityRef\.current/)
  assert.match(preview, /postFrame\(\{ type: 'evidence', blockIds:/)
  assert.match(preview, /data\.type === 'shortcut'[\s\S]*data\.key === 'Escape'[\s\S]*onClose\?\.\(\)/)
  const dialogStart = source.indexOf('    function EvidenceDialog(')
  const dialogEnd = source.indexOf('    function AnnotationDialog(', dialogStart)
  const dialog = source.slice(dialogStart, dialogEnd)
  assert.match(dialog, /data\.previewKind === 'html'/)
  assert.match(dialog, /data\.htmlBlockIds\.filter\(id => Number\.isSafeInteger\(id\)\)/)
  assert.match(dialog, /showHtmlPreview \? h\(HtmlEvidencePreview, \{/)
  assert.match(dialog, /t\('evidenceHtmlHint'\)/)
  assert.match(dialog, /t\('evidenceHtmlNoAnchor'\)/)
  assert.match(dialog, /sourceIsHtml && Number\.isInteger\(data\.blockId\)/)
  assert.match(source, /evidenceHtmlHint: '引用原文已在下方 HTML 预览中高亮/)
  assert.match(source, /\.dsr-evidence-html\{[^}]*height:min\(62vh,640px\)/)
})

test('split math fragments merge into one highlight band per visual line', () => {
  const start = source.indexOf('    const EVIDENCE_HIT_GAP')
  const end = source.indexOf('    function EvidenceDialog(')
  assert.ok(start > 0 && end > start, 'highlight banding must be extractable')
  const context = vm.createContext({})
  vm.runInContext(source.slice(start, end) + '\nglobalThis.__merge = mergeEvidenceHits', context)
  const boxes = context.__merge([
    [0.119, 0.5838, 0.1004, 0.0168],
    [0.5237, 0.5965, 0.0104, 0.0168],
    [0.4113, 0.6061, 0.1773, 0.018],
    [0.5155, 0.6158, 0.0264, 0.018],
  ])
  assert.equal(boxes.length, 2)
  assert.deepEqual(Array.from(boxes[1], value => Math.round(value * 1000) / 1000), [0.411, 0.597, 0.177, 0.037])
  assert.equal(context.__merge([[0.1, 0.1, 0.1, 0.02], [0.6, 0.1, 0.1, 0.02]]).length, 2)
  assert.equal(context.__merge([]).length, 0)
})

test('the evidence dialog routes R citations to their document path', () => {
  assert.match(source, /'\/evidence\?ref='\+encodeURIComponent\(reference\)\+'&path='\+encodeURIComponent\(referencePath\)/)
  assert.match(source, /citationReferences: requestReferences/)
  assert.match(source, /citationReferenceId\(token\)/)
  assert.match(source, /className: cls\('dsr-cite', referenceId !== '' && 'is-reference'\)/)
})
