import assert from 'node:assert/strict'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createLibraryStore } from '../lib/library.js'

const win = process.platform === 'win32'
const pathOf = name => win ? `C:\\library\\${name}` : `/library/${name}`

async function fixture(operation) {
  const directory = await mkdtemp(join(tmpdir(), 'dsh-study-library-'))
  try {
    return await operation(directory)
  } finally {
    if (!directory.includes('dsh-study-library-')) throw new Error('Unexpected library fixture path')
    await rm(directory, { recursive: true, force: true })
  }
}

test('touch records a document once and list returns newest first', () => fixture(async directory => {
  const store = createLibraryStore({ directory })
  const first = await store.touch(pathOf('alpha.pdf'), { name: 'alpha.pdf', title: 'Alpha', extension: 'pdf', size: 10 })
  assert.equal(first.name, 'alpha.pdf')
  assert.equal(first.title, 'Alpha')
  assert.ok(Date.parse(first.updatedAt) > 0)
  const second = await store.touch(pathOf('beta.docx'), { name: 'beta.docx', title: 'Beta', extension: 'docx', size: 20 })
  const repeated = await store.touch(pathOf('alpha.pdf'), { name: 'alpha.pdf' })
  assert.ok(Date.parse(repeated.updatedAt) > Date.parse(first.updatedAt), 'repeated touches move to the newest position')
  assert.equal(repeated.title, 'Alpha', 'omitted fields keep the stored title')
  const listed = await store.list()
  assert.deepEqual(listed.map(entry => entry.name), ['alpha.pdf', 'beta.docx'])
  assert.equal(listed[0].updatedAt, repeated.updatedAt)
  assert.equal(listed[1].updatedAt, second.updatedAt)
  assert.equal((await readdir(directory)).filter(name => name.endsWith('.json')).length, 2)
}))

test('query filters path, name and title, and limit caps the result', () => fixture(async directory => {
  const store = createLibraryStore({ directory })
  await store.touch(pathOf('lecture-notes.pdf'), { name: 'lecture-notes.pdf', title: '线性代数 第一讲', extension: 'pdf' })
  await store.touch(pathOf('paper.pdf'), { name: 'paper.pdf', title: 'Bellman Equations', extension: 'pdf' })
  assert.deepEqual((await store.list({ query: 'bellman' })).map(entry => entry.name), ['paper.pdf'])
  assert.deepEqual((await store.list({ query: '线性' })).map(entry => entry.name), ['lecture-notes.pdf'])
  assert.deepEqual((await store.list({ query: 'lecture' })).map(entry => entry.name), ['lecture-notes.pdf'])
  assert.deepEqual((await store.list({ query: 'missing' })), [])
  assert.equal((await store.list({ limit: 1 })).length, 1)
}))

test('path aliases deduplicate where the filesystem is case-insensitive', () => fixture(async directory => {
  const store = createLibraryStore({ directory })
  if (win) {
    await store.touch('C:\\Library\\Same.PDF', { name: 'Same.PDF' })
    await store.touch('c:/library/same.pdf', { name: 'same.pdf', title: 'Same' })
    const listed = await store.list()
    assert.equal(listed.length, 1)
    assert.match(listed[0].documentPath, /same\.pdf$/i)
    assert.equal(listed[0].title, 'Same')
  } else {
    await store.touch('/library/Same.PDF', { name: 'Same.PDF' })
    await store.touch('/library/same.pdf', { name: 'same.pdf' })
    assert.equal((await store.list()).length, 2)
  }
}))

test('corrupt or foreign files are skipped without failing the list', () => fixture(async directory => {
  const store = createLibraryStore({ directory })
  await store.touch(pathOf('valid.pdf'), { name: 'valid.pdf' })
  await writeFile(join(directory, 'notes.json'), '{not json', 'utf8')
  await writeFile(join(directory, 'a'.repeat(64) + '.json'), JSON.stringify({ schemaVersion: 1, documentPath: pathOf('foreign.pdf'), name: 'foreign.pdf', updatedAt: new Date().toISOString() }), 'utf8')
  await writeFile(join(directory, 'ignore.txt'), 'x', 'utf8')
  assert.deepEqual((await store.list()).map(entry => entry.name), ['valid.pdf'])
  // A damaged record is replaced by the next write for that path, not by others.
  await store.touch(pathOf('valid.pdf'), { name: 'valid.pdf', title: 'Renamed' })
  assert.equal((await store.list())[0].title, 'Renamed')
}))

test('invalid input is rejected with a stable code', () => fixture(async directory => {
  assert.throws(() => createLibraryStore({}), { code: 'LIBRARY_VALIDATION' })
  const store = createLibraryStore({ directory })
  await assert.rejects(store.touch('relative\\file.pdf', { name: 'file.pdf' }), { code: 'LIBRARY_VALIDATION' })
  await assert.rejects(store.touch('', { name: 'file.pdf' }), { code: 'LIBRARY_VALIDATION' })
  const unnamed = await store.touch(pathOf('unnamed.pdf'))
  assert.equal(unnamed.name, 'unnamed.pdf', 'a missing name falls back to the file name')
}))

test('stored records keep the schema and are readable by a second store instance', () => fixture(async directory => {
  const store = createLibraryStore({ directory })
  await store.touch(pathOf('shared.pdf'), { name: 'shared.pdf', title: 'Shared', extension: 'pdf', size: 42 })
  const files = (await readdir(directory)).filter(name => name.endsWith('.json'))
  assert.equal(files.length, 1)
  const raw = JSON.parse(await readFile(join(directory, files[0]), 'utf8'))
  assert.equal(raw.schemaVersion, 1)
  assert.equal(raw.name, 'shared.pdf')
  const reopened = createLibraryStore({ directory })
  const listed = await reopened.list()
  assert.equal(listed.length, 1)
  assert.equal(listed[0].size, 42)
}))
