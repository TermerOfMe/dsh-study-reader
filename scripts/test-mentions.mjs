import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import vm from 'node:vm'

const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')

function loadHelpers() {
  const start = source.indexOf('    function readingPath(')
  const end = source.indexOf('    async function apiGet(')
  assert.ok(start > 0 && end > start, 'mention helpers must be extractable from client.js')
  const sandbox = vm.createContext({ h: (tag, props, ...children) => ({ tag, props, children }), Set, Map, Date, Number, String, Math, console, crypto: globalThis.crypto })
  vm.runInContext(`${source.slice(start, end)}
globalThis.__helpers = { mentionAfterTyping, mentionForCaret, mergeRecentDocuments, localRecentDocuments, supportedDocument, readingPath, pathName, extensionOf, MAX_REFERENCE_DOCS }`, sandbox)
  return sandbox.__helpers
}

const helpers = loadHelpers()
const win = process.platform === 'win32'
const plain = value => JSON.parse(JSON.stringify(value))

test('typing @ at a word boundary opens the picker and mid-word does not', () => {
  assert.deepEqual(plain(helpers.mentionAfterTyping('hello @', 7, 'hello ')), { start: 6, query: '' })
  assert.deepEqual(plain(helpers.mentionAfterTyping('@', 1, '')), { start: 0, query: '' })
  assert.deepEqual(plain(helpers.mentionAfterTyping('你好＠', 3, '你好')), { start: 2, query: '' })
  assert.equal(helpers.mentionAfterTyping('mail me@', 8, 'mail me'), null, 'an email-like @ must not hijack the composer')
  assert.equal(helpers.mentionAfterTyping('@x', 2, '@x'), null, 'an @ that was already there does not reopen')
})

test('the query follows the caret until it stops being a mention', () => {
  assert.deepEqual(plain(helpers.mentionForCaret('ask @paper', 10, { start: 4, query: '' })), { start: 4, query: 'paper' })
  assert.deepEqual(plain(helpers.mentionForCaret('@al', 3, { start: 0, query: 'a' })), { start: 0, query: 'al' })
  assert.equal(helpers.mentionForCaret('@paper notes', 12, { start: 0, query: 'paper' }), null, 'plain prose after a space closes it')
  assert.notEqual(helpers.mentionForCaret('@C:\\My Docs\\x', 15, { start: 0, query: '' }), null, 'spaces stay allowed in a path query')
  assert.equal(helpers.mentionForCaret('abc', 0, { start: 1, query: '' }), null)
  assert.equal(helpers.mentionForCaret('@line\nbreak', 11, { start: 0, query: '' }), null, 'new lines close the picker')
})

test('recent documents merge the Host library with local history newest first', () => {
  const base = win ? 'C:\\papers\\' : '/papers/'
  const host = [
    { path: base + 'one.pdf', name: 'one.pdf', title: 'One', extension: 'pdf', updatedAt: '2026-01-01T00:00:00.000Z', missing: false },
    { path: base + 'two.docx', name: 'two.docx', title: 'Two', extension: 'docx', updatedAt: '2026-02-01T00:00:00.000Z', missing: true },
  ]
  const local = [
    { path: base + 'one.pdf', name: 'one.pdf', title: '', extension: 'pdf', updatedAt: Date.parse('2026-03-01T00:00:00.000Z') },
    { path: base + 'three.pptx', name: 'three.pptx', title: '', extension: 'pptx', updatedAt: Date.parse('2026-01-15T00:00:00.000Z') },
  ]
  const merged = plain(helpers.mergeRecentDocuments(host, local, ''))
  assert.deepEqual(merged.map(entry => entry.name), ['one.pdf', 'two.docx', 'three.pptx'])
  assert.equal(merged[0].title, 'One', 'the Host title wins over a local placeholder')
  assert.equal(merged[0].missing, false)
  assert.equal(merged[1].missing, true)
  assert.deepEqual(plain(helpers.mergeRecentDocuments(host, local, 'thr')).map(entry => entry.name), ['three.pptx'])
  assert.deepEqual(plain(helpers.mergeRecentDocuments(host, local, 'nothing')), [])
})

test('local history ignores unsupported files and derives names from paths', () => {
  const base = win ? 'C:\\papers\\' : '/papers/'
  const rows = plain(helpers.localRecentDocuments(
    [{ path: base + 'note.txt', name: 'note.txt' }, { path: base + 'book.pdf', name: 'book.pdf', time: 5 }],
    [{ path: base + 'read.pptx', updatedAt: 7 }],
  ))
  assert.deepEqual(rows.map(row => row.name), ['book.pdf', 'read.pptx'])
  assert.equal(helpers.supportedDocument(base + 'x.PDF'), true)
  assert.equal(helpers.supportedDocument(base + 'x.txt'), false)
  assert.equal(helpers.MAX_REFERENCE_DOCS, 4)
})

test('the composer requests /mention and sends references with the question', () => {
  assert.match(source, /appBase\}\/mention\?|`\/mention\?text=\$\{encodeURIComponent\(mentionQuery\)\}/)
  assert.match(source, /references: requestReferences/)
  assert.match(source, /onAddReference\?\.\(\{ path, name:/)
  assert.match(source, /setReferences\(\[\]\)/)
  assert.match(source, /className: 'dsr-mention'/)
  assert.match(source, /className: 'dsr-ref-chips'/)
  const zh = source.match(/mentionTitle: '引用其他文档'/g) ?? []
  const en = source.match(/mentionTitle: 'Cite another document'/g) ?? []
  assert.equal(zh.length, 1, 'the Chinese picker strings are present')
  assert.equal(en.length, 1, 'the English picker strings are present')
})
