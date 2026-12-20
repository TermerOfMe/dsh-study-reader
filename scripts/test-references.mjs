import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  buildAskPrompt, buildReferencesContext, sanitizeHistory,
} from '../lib/context.js'
import { READING_TOOLS, createReadingSession } from '../lib/reading.js'

function documentOf(title, texts, { toc } = {}) {
  const blocks = texts.map((text, id) => ({ id, page: Math.min(id, Math.max(0, texts.length - 1)), type: 'paragraph', text }))
  return {
    title, kind: 'pdf', kindLabel: 'PDF', blocks,
    pages: texts.map((_, index) => ({ label: `第 ${index + 1} 页`, pdfPage: index + 1 })),
    toc: toc ?? [{ level: 1, title: 'Chapter One', page: 0, blockId: 0 }],
    stats: { chars: texts.join('').length },
  }
}

const current = documentOf('Current Book', ['CURRENT_ANCHOR passage.', 'SECOND current passage.', 'THIRD current passage.'])
const reference = documentOf('Reference Book', [
  'The Bellman equation defines the value function of an optimal policy.',
  'A long filler paragraph. '.repeat(400),
])

test('reference cards carry identity, structure and question-relevant snippets only', () => {
  const result = buildReferencesContext([{ id: 'R1', doc: reference, path: 'C:\\books\\reference.pdf' }], 'Bellman value function', { referenceContextChars: 4000 })
  const text = result.text
  assert.ok(text.length <= 4000, `reference context stays inside its budget: ${text.length}`)
  assert.match(text, /^## R1 · 《Reference Book》/)
  assert.match(text, /类型：PDF/)
  assert.match(text, /结构概览/)
  assert.match(text, /Chapter One/)
  assert.match(text, /Bellman equation defines the value function/, 'a matching snippet is inlined')
  assert.match(text, /\[R1·B0/)
  assert.doesNotMatch(text, /long filler paragraph\. long filler paragraph\. long filler paragraph\. long filler paragraph\. long filler/, 'unrelated prose is not dumped')
  assert.equal(result.stats.count, 1)
})

test('a reference with no text or a read error becomes a labelled note', () => {
  const empty = { id: 'R1', doc: { ...reference, blocks: [], pages: [] }, path: 'C:\\empty.pdf' }
  const failed = { id: 'R2', doc: null, path: 'C:\\locked.pdf', error: 'Access denied' }
  const text = buildReferencesContext([empty, failed], '', {}).text
  assert.match(text, /R1 · 《Reference Book》[\s\S]*没有可提取的正文/)
  assert.match(text, /R2 · 《locked\.pdf》[\s\S]*无法读取（Access denied）/)
})

test('the question embedding only gains the reference section, not the referenced body', () => {
  const options = { learningContextChars: 8000, referenceContextChars: 4000 }
  const plain = buildAskPrompt({ doc: current, mode: 'learn', anchorId: 0, question: 'What is the Bellman equation?', history: [], options })
  const withReference = buildAskPrompt({ doc: current, mode: 'learn', anchorId: 0, question: 'What is the Bellman equation?', history: [], options,
    references: [{ id: 'R1', doc: reference, path: 'C:\\books\\reference.pdf' }] })
  assert.doesNotMatch(plain.prompt, /@ 引用的其他文档/)
  assert.match(withReference.prompt, /用户 @ 引用的其他文档（辅助资料）/)
  assert.match(withReference.prompt, /## R1 · 《Reference Book》/)
  assert.match(withReference.system, /@ 引用文档规则/)
  assert.match(withReference.system, /document_search（document: "R1"）/)
  assert.ok(withReference.stats.referenceChars > 0)
  assert.equal(withReference.stats.referenceCount, 1)
  assert.ok(withReference.prompt.length - plain.prompt.length <= 4600, 'only the bounded card is added')
  assert.doesNotMatch(withReference.prompt, /A long filler paragraph\. A long filler paragraph\. A long filler paragraph\./)
})

test('history mentions referenced documents without replaying their content', () => {
  const text = sanitizeHistory([
    { role: 'user', content: 'compare them', references: [{ path: 'C:\\a.pdf', name: 'a.pdf' }, { path: 'C:\\b.pdf', name: 'b.pdf' }] },
    { role: 'assistant', content: 'done' },
  ])
  assert.match(text, /同时 @ 引用文档：a\.pdf、b\.pdf/)
  assert.doesNotMatch(text, /C:\\a\.pdf/)
})

function session(config = {}) {
  return createReadingSession({
    doc: current, references: [{ id: 'R1', doc: reference }], mode: 'learn', anchor: 0, currentPage: 1,
    config: { readingMaxPages: 8, ...config }, vision: true, getImage: async () => { throw new Error('no image expected') },
    imageLimit: 2,
  })
}

const call = (name, args) => ({ name, arguments: JSON.stringify(args) })

test('reading tools expose a document selector', () => {
  for (const tool of READING_TOOLS) {
    assert.equal(tool.parameters.properties.document.type, 'string')
    assert.ok(tool.parameters.required.includes('document'))
  }
})

test('reference cards exclude private paths and outline-only hits from source excerpts', () => {
  const ref = documentOf('Other book', ['body language'], { toc: [
    { title: 'UnverifiedTitle', level: 1, page: 0, blockId: 0 },
  ] })
  const result = buildReferencesContext([{ id: 'R1', doc: ref, path: 'C:\\private\\ref.pdf' }], 'UnverifiedTitle')
  assert.match(result.text, /UnverifiedTitle/)
  assert.doesNotMatch(result.text, /private|\[R1·B0\]/)
  assert.equal(result.stats.excerpts, 0)
})

test('tool descriptions reflect available sources and continuation keeps its original reference', async () => {
  const reader = createReadingSession({ doc: current, references: [{ id: 'R1', doc: reference }], mode: 'learn',
    anchor: 0, currentPage: 1, config: { readingMaxPages: 2 }, vision: false })
  const params = reader.tools.find(tool => tool.name === 'document_read').parameters.properties
  assert.deepEqual(params.format.enum, ['text'])
  assert.deepEqual(params.document.enum, ['current', 'R1'])
  assert.deepEqual(session().tools.find(tool => tool.name === 'document_read').parameters.properties.format.enum, ['text', 'image'])
  const read = async offset => JSON.parse((await reader.execute(call('document_read', {
    document: 'R1', pages: [2], format: 'text', offset, crop: null, reason: 'continue',
  }))).text)
  const first = await read(0)
  const second = await read(first.pages[0].nextOffset)
  assert.equal(second.pages[0].ref, 'R1·第 2 页 · B1')
  assert.equal(second.remainingPages, first.remainingPages)
})

test('referenced documents are searchable and readable beyond the learning boundary', async () => {
  const reading = session()
  const search = await reading.execute(call('document_search', { document: 'R1', query: 'Bellman equation', offset: 0, reason: 'compare definitions' }))
  assert.ok(!search.isError, search.text)
  const found = JSON.parse(search.text)
  assert.equal(found.document, 'R1')
  assert.ok(found.hits.length > 0)
  assert.match(found.hits[0].ref, /^R1·/)
  assert.match(found.hits[0].neighbors[0].ref, /^R1·/)

  const outline = await reading.execute(call('document_outline', { document: 'R1', offset: 0, reason: 'structure' }))
  assert.equal(JSON.parse(outline.text).items.length, 1)

  const read = await reading.execute(call('document_read', { document: 'R1', pages: [2], format: 'text', offset: 0, crop: null, reason: 'verify' }))
  const got = JSON.parse(read.text)
  assert.equal(got.document, 'R1')
  assert.match(got.pages[0].text, /\[R1·第 2 页 · B1\]/)
  assert.ok(!read.isError)
})

test('the current document keeps its learning boundary while references stay open', async () => {
  const reading = session()
  const allowed = await reading.execute(call('document_read', { document: 'current', pages: [1], format: 'text', offset: 0, crop: null, reason: 'read' }))
  assert.match(JSON.parse(allowed.text).pages[0].text, /CURRENT_ANCHOR/)
  const blocked = await reading.execute(call('document_read', { document: 'current', pages: [3], format: 'text', offset: 0, crop: null, reason: 'ahead' }))
  assert.equal(blocked.isError, true)
  assert.match(JSON.parse(blocked.text).error, /学习模式不能提前读取后文/)
})

test('unknown references and reference images fail with a readable explanation', async () => {
  const reading = session()
  const unknown = await reading.execute(call('document_search', { document: 'R9', query: 'x', offset: 0, reason: 'x' }))
  assert.equal(unknown.isError, true)
  assert.match(JSON.parse(unknown.text).error, /未知的资料编号/)
  assert.match(JSON.parse(unknown.text).error, /current、R1/)

  const image = await reading.execute(call('document_read', { document: 'R1', pages: [1], format: 'image', offset: 0, crop: null, reason: 'look' }))
  assert.equal(image.isError, true)
  assert.match(JSON.parse(image.text).error, /引用的文档暂时只能读取正文/)
})

test('cached reference reads are deduplicated and cumulative page quota includes references', async () => {
  const reading = session({ readingMaxPages: 1 })
  const first = await reading.execute(call('document_read', { document: 'R1', pages: [1], format: 'text', offset: 0, crop: null, reason: 'a' }))
  await first.commit()
  const repeat = await reading.execute(call('document_read', { document: 'R1', pages: [1], format: 'text', offset: 0, crop: null, reason: 'b' }))
  assert.match(repeat.text, /该请求已读取/)
  const over = await reading.execute(call('document_read', { document: 'R1', pages: [2], format: 'text', offset: 0, crop: null, reason: 'c' }))
  assert.equal(over.isError, true)
  assert.match(JSON.parse(over.text).error, /限制/)
})
