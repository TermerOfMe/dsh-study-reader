import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import vm from 'node:vm'
import { compareFileBrowserEntries } from '../lib/file-sort.js'

const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')

// Lift the real filter helpers out of client.js, so a later edit cannot
// leave these tests asserting a copy that the picker no longer uses.
const filters = source.match(/^([ \t]*)const FILE_BROWSER_FILTERS = \[[\s\S]*?^\1\]/m)
assert.ok(filters, 'client.js must define FILE_BROWSER_FILTERS')
const helperNames = [
  'joinPath',
  'trimFileBrowserPath',
  'resolveFileBrowserPath',
  'fileBrowserEntryMatches',
  'filterFileBrowserEntries',
  'fileBrowserInitialDirectories',
  'fileBrowserPushHistory',
  'fileBrowserHistoryTarget',
]
const helpers = helperNames.map(name => {
  const matches = [...source.matchAll(new RegExp(`^([ \\t]*)function ${name}\\([^\\n]*\\) \\{[\\s\\S]*?^\\1\\}`, 'gm'))]
  assert.equal(matches.length, 1, `expected one ${name} declaration`)
  return matches[0][0]
})
const {
  trimFileBrowserPath,
  resolveFileBrowserPath,
  filterFileBrowserEntries,
  fileBrowserInitialDirectories,
  fileBrowserPushHistory,
  fileBrowserHistoryTarget,
} = vm.runInNewContext(
  `${filters[0]}\n${helpers.join('\n')}\n({ trimFileBrowserPath, resolveFileBrowserPath, filterFileBrowserEntries, fileBrowserInitialDirectories, fileBrowserPushHistory, fileBrowserHistoryTarget })`,
  Object.create(null),
  { filename: 'client.js:file-browser', timeout: 1000 },
)

const entries = [
  { name: 'chapters', type: 'directory', path: '/chapters', extension: '', supported: true },
  { name: 'book.pdf', type: 'file', path: '/book.pdf', extension: 'pdf', supported: true },
  { name: 'paper.doc', type: 'file', path: '/paper.doc', extension: 'doc', supported: true },
  { name: 'outline.docx', type: 'file', path: '/outline.docx', extension: 'docx', supported: true },
  { name: 'slides.ppt', type: 'file', path: '/slides.ppt', extension: 'ppt', supported: true },
  { name: 'deck.pptx', type: 'file', path: '/deck.pptx', extension: 'pptx', supported: true },
  { name: 'guide.html', type: 'file', path: '/guide.html', extension: 'html', supported: true },
  { name: 'notes.htm', type: 'file', path: '/notes.htm', extension: 'htm', supported: true },
  { name: 'notes.txt', type: 'file', path: '/notes.txt', extension: 'txt', supported: false },
  { name: 'photo.jpg', type: 'file', path: '/photo.jpg', extension: 'jpg', supported: false },
]
const names = (query, filter) => Array.from(filterFileBrowserEntries(entries, query, filter), entry => entry.name)

test('folders remain visible under every type filter', () => {
  for (const filter of ['documents', 'all', 'pdf', 'word', 'powerpoint', 'html']) {
    assert.ok(names('', filter).includes('chapters'), `${filter} must keep folders navigable`)
  }
})

test('the readable-documents filter trusts the Host capability flag', () => {
  assert.deepEqual(names('', 'documents'), ['chapters', 'book.pdf', 'paper.doc', 'outline.docx', 'slides.ppt', 'deck.pptx', 'guide.html', 'notes.htm'])
})

test('type groups match only their own extensions, while All files keeps everything', () => {
  assert.deepEqual(names('', 'pdf'), ['chapters', 'book.pdf'])
  assert.deepEqual(names('', 'word'), ['chapters', 'paper.doc', 'outline.docx'])
  assert.deepEqual(names('', 'powerpoint'), ['chapters', 'slides.ppt', 'deck.pptx'])
  assert.deepEqual(names('', 'html'), ['chapters', 'guide.html', 'notes.htm'])
  assert.deepEqual(names('', 'all'), entries.map(entry => entry.name))
})

test('search is trimmed, case-insensitive substring matching inside the chosen filter', () => {
  assert.deepEqual(names('  PDF ', 'documents'), ['book.pdf'])
  assert.deepEqual(names('OUTLINE', 'word'), ['outline.docx'])
  assert.deepEqual(names('o', 'pdf'), ['book.pdf'])
  assert.deepEqual(names('notes', 'html'), ['notes.htm'])
  assert.deepEqual(names('photo', 'documents'), [])
  assert.deepEqual(names('photo', 'all'), ['photo.jpg'])
  assert.deepEqual(names('nothing', 'all'), [])
})

test('empty or malformed inputs produce an empty list instead of throwing', () => {
  assert.deepEqual(Array.from(filterFileBrowserEntries(null, '', 'all')), [])
  assert.deepEqual(Array.from(filterFileBrowserEntries(entries, undefined, 'unknown'), entry => entry.name), ['chapters'])
  assert.deepEqual(Array.from(filterFileBrowserEntries([], '', 'documents')), [])
  assert.deepEqual(filterFileBrowserEntries([{ name: 'loose.pdf', type: 'file', extension: 'pdf' }], null, 'pdf').length, 1)
})

test('pasted paths lose outer quotes and resolve relative names and ~ against the current folders', () => {
  const home = 'C:\\Users\\me'
  assert.equal(trimFileBrowserPath('  "C:\\docs\\a.pdf"  '), 'C:\\docs\\a.pdf')
  assert.equal(trimFileBrowserPath("'C:/docs/a.pdf'"), 'C:/docs/a.pdf')
  assert.equal(trimFileBrowserPath('"unbalanced'), '"unbalanced')
  assert.equal(resolveFileBrowserPath('"C:\\docs\\a.pdf"', 'C:\\work', home), 'C:\\docs\\a.pdf')
  assert.equal(resolveFileBrowserPath('chapter.pdf', 'C:\\work', home), 'C:\\work\\chapter.pdf')
  assert.equal(resolveFileBrowserPath('~', 'C:\\work', home), home)
  assert.equal(resolveFileBrowserPath('~/notes', 'C:\\work', home), 'C:\\Users\\me\\notes')
  assert.equal(resolveFileBrowserPath('/data/a.pdf', '/work', '/home/me'), '/data/a.pdf')
  assert.equal(resolveFileBrowserPath('~/notes', '/work', '/home/me'), '/home/me/notes')
  assert.equal(resolveFileBrowserPath('', 'C:\\work', home), '')
})

test('initial directory fallback keeps the preferred order and avoids duplicates', () => {
  const first = fileBrowserInitialDirectories('C:\\last', 'C:\\work', 'C:\\Users\\me')
  assert.equal(first.preferred, 'C:\\work')
  assert.deepEqual(Array.from(first.candidates), ['C:\\last', 'C:\\work', 'C:\\Users\\me'])
  const dsh = fileBrowserInitialDirectories('', 'C:\\Users\\me\\.dsh\\profiles\\desktop', 'C:\\Users\\me')
  assert.equal(dsh.preferred, 'C:\\Users\\me')
  assert.deepEqual(Array.from(dsh.candidates), ['C:\\Users\\me', 'C:\\Users\\me\\.dsh\\profiles\\desktop'])
  assert.deepEqual(Array.from(fileBrowserInitialDirectories('', '', '').candidates), [''])
  assert.deepEqual(Array.from(fileBrowserInitialDirectories('C:\\work', 'C:\\work', 'C:\\work').candidates), ['C:\\work'])
})

test('history helpers drop forward entries after a new navigation and respect bounds', () => {
  const appended = fileBrowserPushHistory({ entries: ['a', 'b'], index: 1 }, 'c')
  assert.deepEqual(Array.from(appended.entries), ['a', 'b', 'c'])
  assert.equal(appended.index, 2)
  const branched = fileBrowserPushHistory({ entries: ['a', 'b', 'c'], index: 0 }, 'd')
  assert.deepEqual(Array.from(branched.entries), ['a', 'd'])
  assert.equal(branched.index, 1)
  const repeated = fileBrowserPushHistory({ entries: ['a'], index: 0 }, 'a')
  assert.deepEqual(Array.from(repeated.entries), ['a'])
  assert.equal(repeated.index, 0)
  const history = { entries: ['a', 'b', 'c'], index: 1 }
  const back = fileBrowserHistoryTarget(history, -1)
  const forward = fileBrowserHistoryTarget(history, 1)
  assert.equal(back.index, 0)
  assert.equal(back.path, 'a')
  assert.equal(forward.index, 2)
  assert.equal(forward.path, 'c')
  assert.equal(fileBrowserHistoryTarget(history, -2), null)
  assert.equal(fileBrowserHistoryTarget(history, 2), null)
})

test('the picker orders folders first and then the newest modified entry first', () => {
  const ordered = [
    { name: 'old.pdf', type: 'file', modifiedAt: 100 },
    { name: 'folder-old', type: 'directory', modifiedAt: 200 },
    { name: 'new.pdf', type: 'file', modifiedAt: 400 },
    { name: 'folder-new', type: 'directory', modifiedAt: 300 },
    { name: 'unknown.pdf', type: 'file' },
    { name: '10.pdf', type: 'file', modifiedAt: 50 },
    { name: '2.pdf', type: 'file', modifiedAt: 50 },
  ].sort(compareFileBrowserEntries)
  assert.deepEqual(ordered.map(entry => entry.name), [
    'folder-new',
    'folder-old',
    'new.pdf',
    'old.pdf',
    '2.pdf',
    '10.pdf',
    'unknown.pdf',
  ])
})

test('the document picker exposes the explorer layout and uses the shared filters', () => {
  assert.ok(source.includes("className: 'dsr-modal dsr-file-dialog'"))
  assert.ok(source.includes("className: 'dsr-fb-toolbar'"))
  assert.ok(source.includes("className: 'dsr-fb-side'"))
  assert.ok(source.includes("h('div', { className: 'dsr-fb-heading' }"))
  assert.ok(source.includes("fileNameRef"))
  assert.ok(source.includes("places: boot?.places ?? []"))
  assert.ok(source.includes("readStore('fileView', 'grid')"))
  assert.ok(source.includes('filterFileBrowserEntries(entries, query, filter)'))
  assert.ok(source.includes('trimFileBrowserPath(value)'))
  assert.ok(source.includes('fileBrowserInitialDirectories(last, defaultDir, homeDir)'))
  assert.ok(source.includes('dsr-fb-side-toggle'))
  assert.ok(source.includes("t('showAllFiles')"))
  assert.ok(source.includes("sideOpen && 'is-side-open'"))
  assert.ok(source.includes('refocusAddressRef.current = true'))
  assert.ok(source.includes('searchRef.current?.focus()'))
  assert.ok(source.includes("sandbox: 'allow-scripts'"))
  assert.ok(!source.includes("sandbox: 'allow-scripts allow-same-origin'"))
  assert.ok(source.includes('.dsr-fb-grid{'))
  assert.ok(source.includes('.dsr-fb-list{'))
  assert.ok(source.includes('.dsr-fb-foot{'))
})
