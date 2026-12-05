import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'node:http'
import { mkdtemp, readFile, readdir, writeFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createPageNumberingStore, validatePageNumbering } from '../lib/page-numbering.js'
import { installStudyHost } from '../lib/app.js'

const documentPath = 'C:\\books\\book.pdf'
const anchor = n => ({ physicalPage: n, printedPage: 1 })
async function fixture(run) {
  const root = await mkdtemp(join(tmpdir(), 'study-numbering-'))
  try { await run(root, join(root, 'numbering')) } finally { await rm(root, { recursive: true, force: true }) }
}
const store = directory => createPageNumberingStore({ directory })
test('absent numbering reads null without creating storage', () => fixture(async (_root, directory) => {
  assert.equal(await store(directory).get(documentPath), null)
  await assert.rejects(stat(directory), { code: 'ENOENT' })
}))
test('anchors and reset persist, results are detached, offset permits negative offsets', () => fixture(async (_root, directory) => {
  const a = store(directory), input = { physicalPage: 2, printedPage: 100 }
  const pending = a.set(documentPath, input)
  input.printedPage = 3
  const saved = await pending
  assert.deepEqual(saved, { physicalPage: 2, printedPage: 100 })
  saved.physicalPage = 9
  assert.deepEqual(await store(directory).get(documentPath), { physicalPage: 2, printedPage: 100 })
  const positive = validatePageNumbering({ physicalPage: 12, printedPage: 3 })
  const offset = positive.physicalPage - positive.printedPage
  assert.equal(offset + 1, 10) // Physical 9 would be printed 0; numbering starts at 10.
  assert.equal(positive.physicalPage - offset, 3)
  assert.equal(await a.set(documentPath, null), null)
  assert.equal(await store(directory).get(documentPath), null)
}))
test('Windows aliases and UNC aliases normalize, other documents stay isolated', () => fixture(async (_root, directory) => {
  const a = store(directory)
  await a.set('C:\\BOOKS\\sub\\..\\Book.pdf', anchor(9))
  for (const alias of ['c:/books/book.pdf', '\\\\?\\C:\\books\\book.pdf']) assert.deepEqual(await a.get(alias), anchor(9))
  assert.equal(await a.get('C:\\other\\book.pdf'), null)
  await a.set('\\\\server\\share\\book.pdf', anchor(2))
  assert.deepEqual(await a.get('\\\\?\\UNC\\SERVER\\SHARE\\book.pdf'), anchor(2))
}))
test('invalid anchors and paths cannot create files', () => fixture(async (_root, directory) => {
  const a = store(directory)
  for (const value of [undefined, [], {}, anchor(0), anchor(-1), anchor(1.5), anchor(Number.MAX_SAFE_INTEGER + 1), { physicalPage: 1, printedPage: 0 }, { physicalPage: 1, printedPage: '1' }, { physicalPage: 1, printedPage: Infinity }, { ...anchor(1), offset: 0 }]) await assert.rejects(a.set(documentPath, value), { code: 'PAGE_NUMBERING_VALIDATION' })
  for (const value of ['', 'relative.pdf', 'C:book.pdf', '\\root.pdf', 'C:\\book\0.pdf']) await assert.rejects(a.get(value), { code: 'PAGE_NUMBERING_VALIDATION' })
  await assert.rejects(stat(directory), { code: 'ENOENT' })
}))
test('writes serialize across instances, reads await writes, atomic files stay valid', () => fixture(async (_root, directory) => {
  const a = store(directory), b = store(directory)
  await a.set(documentPath, anchor(1))
  const file = join(directory, (await readdir(directory))[0])
  const reading = (async () => { for (let n = 0; n < 80; n++) { const data = JSON.parse(await readFile(file, 'utf8')); assert.equal(data.schemaVersion, 1); assert.ok(data.numbering.physicalPage > 0) } })()
  const writes = []
  for (let n = 2; n <= 20; n++) writes.push((n % 2 ? a : b).set(documentPath, anchor(n)))
  const last = b.get(documentPath)
  await Promise.all([...writes, reading])
  assert.deepEqual(await last, anchor(20))
  assert.equal((await readdir(directory)).length, 1)
}))
test('corrupt, mismatched and future-schema data survives attempted writes and clears', () => fixture(async (_root, directory) => {
  const a = store(directory)
  await a.set(documentPath, anchor(1))
  const file = join(directory, (await readdir(directory))[0])
  const original = JSON.parse(await readFile(file, 'utf8'))
  for (const text of ['{', JSON.stringify({ ...original, schemaVersion: 2 }), JSON.stringify({ ...original, documentPath: 'c:\\other.pdf' }), JSON.stringify({ ...original, numbering: anchor(0) }), JSON.stringify({ ...original, numbering: undefined }), JSON.stringify({ ...original, unknown: true })]) {
    await writeFile(file, text)
    await assert.rejects(a.get(documentPath), { code: 'PAGE_NUMBERING_CORRUPT' })
    await assert.rejects(a.set(documentPath, anchor(2)), { code: 'PAGE_NUMBERING_CORRUPT' })
    await assert.rejects(a.set(documentPath, null), { code: 'PAGE_NUMBERING_CORRUPT' })
    assert.equal(await readFile(file, 'utf8'), text)
  }
  await writeFile(file, JSON.stringify(original))
  assert.deepEqual(await a.set(documentPath, anchor(3)), anchor(3))
}))
test('default directory is owned by the current profile', () => fixture(async root => {
  const previous = process.env.DSH_PROFILE_DIR
  process.env.DSH_PROFILE_DIR = root
  let host
  try {
    host = installStudyHost({ get() {}, effect(fn) { return fn() }, webServer: { register() { return () => {} } } }, {})
    await host.app.pageNumberingStore.set(documentPath, anchor(2))
    const directory = join(root, 'data', 'study-reader', 'page-numbering')
    assert.equal((await readdir(directory)).length, 1)
    assert.deepEqual(await store(directory).get(documentPath), anchor(2))
  } finally {
    host?.dispose()
    if (previous === undefined) delete process.env.DSH_PROFILE_DIR
    else process.env.DSH_PROFILE_DIR = previous
  }
}))

function makePdf() {
  const stream = 'BT /F1 18 Tf 72 720 Td (Hello.) Tj ET'
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>', ...[0, 1].map(() => '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 6 0 R >> >> /Contents 5 0 R >>'), `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
  let body = '%PDF-1.4\n'
  const offsets = [0]
  for (let n = 0; n < objects.length; n++) { offsets.push(body.length); body += `${n + 1} 0 obj\n${objects[n]}\nendobj\n` }
  const xref = body.length
  body += `xref\n0 ${offsets.length}\n0000000000 65535 f \n` + offsets.slice(1).map(n => `${String(n).padStart(10, '0')} 00000 n \n`).join('')
  return Buffer.from(body + `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)
}
test('HTTP numbering contract before extraction, actual PDF/Office count, persistence, errors and position isolation', () => fixture(async (root, directory) => {
  const pdf = makePdf()
  let registered, conversions = 0
  const fs = {
    async resolve(path) { return { targetKey: path.toLowerCase(), displayPath: path } },
    async stat() { return { type: 'file', size: pdf.length, version: 'v1' } },
    async readBytes() { return pdf },
    async readByteRange(_target, range) { return pdf.subarray(range.offset, range.offset + range.length) },
  }
  const ctx = {
    webServer: { register(route) { registered = route; return () => { registered = undefined } } },
    get(name) { if (name === 'fs') return fs; if (name === 'officeKit') return { async convert() { conversions++; return { pdf } } } },
    effect(fn) { return fn() },
  }
  const config = { maxPdfPages: 1, pageNumberingDirectory: directory, readingPositionDirectory: join(root, 'positions'), annotationDirectory: join(root, 'annotations'), conversationDirectory: join(root, 'conversations'), libraryDirectory: join(root, 'library') }
  let host = installStudyHost(ctx, config)
  const server = createServer((req, res) => { void registered.handler(req, res) })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}/api/dsh-study`
  async function request(path, payload) {
    const response = await fetch(base + path, payload === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json', 'x-dsh-study': '1' }, body: JSON.stringify(payload) })
    return { status: response.status, body: await response.json() }
  }
  try {
    const opened = await request('/open', { path: documentPath })
    assert.equal(opened.status, 200)
    const id = opened.body.doc.id
    assert.equal(opened.body.doc.extraction, 'pending')
    assert.deepEqual((await request('/page-numbering?id=' + id)).body, { ok: true, numbering: null })
    assert.deepEqual((await request('/page-numbering', { docId: id, numbering: anchor(2) })).body, { ok: true, numbering: anchor(2) })
    assert.equal(host.app.entryDoc(id).doc.extraction, 'pending')
    await request('/reading-position', { docId: id, position: { pageNumber: 1, x: .2, y: .3 } })
    for (const numbering of [anchor(3), anchor(0), { physicalPage: 1, printedPage: 0 }, { ...anchor(1), offset: 0 }]) assert.equal((await request('/page-numbering', { docId: id, numbering })).status, 400)
    assert.equal((await request('/page-numbering', { docId: id })).status, 400)
    assert.equal((await request('/page-numbering', { docId: id, numbering: null, extra: true })).status, 400)
    assert.equal((await request('/page-numbering?id=unknown')).status, 404)
    assert.equal((await request('/page-numbering')).status, 400)
    assert.equal((await request('/page-numbering', { docId: 'unknown', numbering: null })).status, 404)
    host.dispose()
    host = installStudyHost(ctx, config)
    const reopened = await request('/open', { path: documentPath })
    const nextId = reopened.body.doc.id
    assert.deepEqual((await request('/page-numbering?id=' + nextId)).body, { ok: true, numbering: anchor(2) })
    assert.deepEqual((await request('/page-numbering', { docId: nextId, numbering: { physicalPage: 1, printedPage: 100 } })).body.numbering, { physicalPage: 1, printedPage: 100 })
    assert.deepEqual((await request('/page-numbering', { docId: nextId, numbering: null })).body, { ok: true, numbering: null })
    const position = (await request('/reading-position?id=' + nextId)).body.position
    assert.deepEqual({ pageNumber: position.pageNumber, x: position.x, y: position.y }, { pageNumber: 1, x: .2, y: .3 })
    const otherId = (await request('/open', { path: 'C:\\other\\book.pdf' })).body.doc.id
    assert.equal((await request('/page-numbering?id=' + otherId)).body.numbering, null)
    const officeId = (await request('/open', { path: 'C:\\books\\slides.ppt' })).body.doc.id
    assert.equal((await request('/page-numbering', { docId: officeId, numbering: anchor(2) })).status, 200)
    assert.equal((await request('/page-numbering', { docId: officeId, numbering: anchor(3) })).status, 400)
    assert.ok(conversions > 0)
    // Corrupt the PDF's stored record and confirm HTTP reports a conflict without replacing it.
    const files = await readdir(directory)
    let pdfFile
    for (const name of files) { const candidate = join(directory, name); if (JSON.parse(await readFile(candidate, 'utf8')).documentPath === documentPath.toLowerCase()) pdfFile = candidate }
    assert.ok(pdfFile)
    await writeFile(pdfFile, '{broken')
    assert.equal((await request('/page-numbering?id=' + nextId)).status, 409)
    assert.equal((await request('/page-numbering', { docId: nextId, numbering: null })).status, 409)
    assert.equal(await readFile(pdfFile, 'utf8'), '{broken')
  } finally {
    host.dispose()
    await new Promise(resolve => server.close(resolve))
  }
}))
