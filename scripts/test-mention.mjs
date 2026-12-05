import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, sep } from 'node:path'
import { test } from 'node:test'
import { installStudyHost } from '../lib/app.js'

const win = process.platform === 'win32'
const root = win ? 'C:\\mention' : '/mention'
const at = (...parts) => [root, ...parts].join(sep)
const base = root + sep

/** A tiny in-memory filesystem: directories map to their immediate children. */
function fakeFileSystem() {
  const directories = new Map([
    [root, [
      { name: 'alpha.pdf', type: 'file', size: 11 },
      { name: 'beta.docx', type: 'file', size: 22 },
      { name: 'notes', type: 'directory' },
      { name: 'readme.txt', type: 'file', size: 33 },
    ]],
    [at('notes'), [
      { name: 'deep.pdf', type: 'file', size: 44 },
      { name: 'chapter-two.pptx', type: 'file', size: 55 },
    ]],
  ])
  const entryPath = (directory, entry) => join(directory, entry.name)
  const fileSize = path => {
    for (const [directory, entries] of directories) {
      const found = entries.find(entry => entry.type === 'file' && entryPath(directory, entry) === path)
      if (found !== undefined) return found.size
    }
    return undefined
  }
  return {
    async resolve(path) {
      if (String(path).includes('denied')) throw new Error('Access denied by test filesystem')
      return { targetKey: String(path).toLowerCase(), displayPath: path }
    },
    async stat(target) {
      if (directories.has(target.displayPath)) return { type: 'directory' }
      const size = fileSize(target.displayPath)
      if (size === undefined) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' })
      return { type: 'file', size, version: 'v1' }
    },
    async listDir(target) {
      const entries = directories.get(target.displayPath) ?? []
      return entries.map(entry => ({ name: entry.name, type: entry.type, size: entry.size,
        target: { displayPath: entryPath(target.displayPath, entry) } }))
    },
    async readBytes() { throw new Error('not needed by mention tests') },
    async readByteRange() { throw new Error('not needed by mention tests') },
  }
}

async function fixture(operation) {
  const directory = await mkdtemp(join(tmpdir(), 'dsh-study-mention-'))
  const registered = []
  const ctx = {
    webServer: { register(route) { registered.push(route); return () => {} } },
    get(name) { return name === 'fs' ? fakeFileSystem() : undefined },
    effect(fn) { return fn() },
  }
  const host = installStudyHost(ctx, {
    libraryDirectory: join(directory, 'library'),
    annotationDirectory: join(directory, 'annotations'),
    readingPositionDirectory: join(directory, 'positions'),
    conversationDirectory: join(directory, 'conversations'),
    maxReferenceDocs: 2,
  })
  try {
    return await operation(host.app, registered[0])
  } finally {
    if (!directory.includes('dsh-study-mention-')) throw new Error('Unexpected mention fixture path')
    host.dispose()
    await rm(directory, { recursive: true, force: true })
  }
}

test('recent mode follows reading order, filters by name and flags missing files', () => fixture(async app => {
  await app.touchLibrary({ path: at('alpha.pdf'), name: 'alpha.pdf', title: 'Alpha', extension: 'pdf', size: 11 })
  await app.touchLibrary({ path: at('beta.docx'), name: 'beta.docx', title: 'Beta', extension: 'docx', size: 22 })
  await app.touchLibrary({ path: at('alpha.pdf'), name: 'alpha.pdf', title: 'Alpha', extension: 'pdf', size: 11 })
  await app.touchLibrary({ path: at('gone.pdf'), name: 'gone.pdf', title: 'Gone', extension: 'pdf', size: 1 })

  const recents = await app.mention('', base)
  assert.equal(recents.mode, 'recent')
  assert.deepEqual(recents.entries.map(entry => entry.name), ['gone.pdf', 'alpha.pdf', 'beta.docx'])
  assert.equal(recents.entries[0].missing, true)
  assert.equal(recents.entries[1].missing, false)

  const filtered = await app.mention('bet', base)
  assert.deepEqual(filtered.entries.map(entry => entry.name), ['beta.docx'])

  await app.touchLibrary({ path: at('chapter-two.pptx'), name: 'chapter-two.pptx', title: '第二章', extension: 'pptx', size: 55 })
  assert.deepEqual((await app.mention('第二', base)).entries.map(entry => entry.name), ['chapter-two.pptx'])
}))

test('opening a document records it once for the picker', () => fixture(async app => {
  const opened = await app.open({ path: at('alpha.pdf') })
  assert.equal(opened.path, at('alpha.pdf'))
  await app.open({ path: at('alpha.pdf') })
  const entries = (await app.libraryListing('', 10))
  assert.equal(entries.length, 1)
  assert.equal(entries[0].name, 'alpha.pdf')
  assert.equal(entries[0].missing, false)
  assert.equal(entries[0].size, 11)
}))

test('path mode lists folders and readable documents inside the typed folder', () => fixture(async app => {
  const listing = await app.mention(base, base)
  assert.equal(listing.mode, 'path')
  assert.equal(listing.unfound, undefined)
  assert.deepEqual(listing.entries.map(entry => entry.kind), ['folder', 'file', 'file'])
  assert.deepEqual(listing.entries.map(entry => entry.name), ['notes', 'alpha.pdf', 'beta.docx'])
  assert.ok(!listing.entries.some(entry => entry.name === 'readme.txt'), 'unsupported files are hidden')
  assert.equal(listing.fragment, '')
}))

test('typing part of a name filters and a full folder name descends into it', () => fixture(async app => {
  const partial = await app.mention(base + 'al', base)
  assert.deepEqual(partial.entries.map(entry => entry.name), ['alpha.pdf'])

  const suggestion = await app.mention(base + 'not', base)
  assert.equal(suggestion.path, root)
  assert.deepEqual(suggestion.entries.map(entry => entry.name), ['notes'])

  const folder = await app.mention(base + 'notes', base)
  assert.equal(folder.path, at('notes'))
  assert.deepEqual(folder.entries.map(entry => entry.name), ['chapter-two.pptx', 'deep.pdf'])

  const inside = await app.mention(at('notes') + sep, base)
  assert.equal(inside.path, at('notes'))
  assert.deepEqual(inside.entries.map(entry => entry.name), ['chapter-two.pptx', 'deep.pdf'])
}))

test('relative paths resolve against the current document folder', () => fixture(async app => {
  const listing = await app.mention('notes' + sep, base)
  assert.equal(listing.mode, 'path')
  assert.equal(listing.path, at('notes'))
  assert.deepEqual(listing.entries.map(entry => entry.name), ['chapter-two.pptx', 'deep.pdf'])
}))

test('unknown folders report unfound instead of failing the picker', () => fixture(async app => {
  const missing = await app.mention(base + 'nothing' + sep)
  assert.equal(missing.mode, 'path')
  assert.equal(missing.unfound, true)
  assert.deepEqual(missing.entries, [])

  const noMatch = await app.mention(base + 'zzz')
  assert.deepEqual(noMatch.entries, [])
  assert.equal(noMatch.unfound, undefined)
}))

test('reference loading deduplicates, caps at maxReferenceDocs and labels failures', () => fixture(async app => {
  const current = await app.open({ path: at('alpha.pdf') })
  const references = await app.loadReferenceDocs([
    { path: current.path },
    at('alpha.pdf'),
    at('notes', 'deep.pdf'),
    at('notes', 'deep.pdf'),
    at('denied.pdf'),
    at('beta.docx'),
    'relative.pdf',
    at('readme.txt'),
  ], { path: current.path })
  assert.equal(references.length, 2, 'only maxReferenceDocs files are considered')
  assert.equal(references[0].id, 'R1')
  assert.equal(references[0].doc.path, at('notes', 'deep.pdf'))
  assert.equal(references[1].id, 'R2')
  assert.equal(references[1].doc, null)
  assert.match(references[1].error, /Access denied/, 'the failing file becomes a labelled note')
}))
