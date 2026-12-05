/**
 * Durable plugin-owned list of documents the reader has opened.
 *
 * One small JSON file per source path, written atomically and serialized per
 * file. The list backs the "@" picker's "recently read" section; titles are
 * display text only and never prove the file still exists on disk.
 */
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, open, readFile, readdir, rename, unlink } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const queues = new Map()
const invalid = message => Object.assign(new TypeError(`Invalid library entry: ${message}`), { code: 'LIBRARY_VALIDATION' })

function object(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid('expected an object')
}

function identity(value) {
  if (typeof value !== 'string' || !value || value.includes('\0')) throw invalid('documentPath must be an absolute path')
  let name = value.trim()
  if (/^\\\\\?\\UNC\\/i.test(name)) name = `\\\\${name.slice(8)}`
  else if (/^\\\\\?\\[a-z]:\\/i.test(name)) name = name.slice(4)
  const windows = /^[a-z]:/i.test(name) || /^\\\\/.test(name) || process.platform === 'win32'
  const parser = windows ? path.win32 : path.posix
  if (!parser.isAbsolute(name) || (windows && !/^(?:[a-z]:[\\/]|[\\/]{2}[^\\/]+[\\/][^\\/]+)/i.test(name))) throw invalid('documentPath must be absolute')
  name = parser.normalize(name)
  if (name.length > parser.parse(name).root.length) name = name.replace(windows ? /[\\/]+$/ : /\/+$/, '')
  return { key: windows ? name.toLowerCase() : name, display: name }
}

function text(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function stored(entry, documentPath) {
  if (entry.schemaVersion !== 1) throw invalid('schemaVersion must be 1')
  if (entry.documentPath !== documentPath) throw invalid('documentPath differs from its file name')
  if (typeof entry.name !== 'string' || entry.name === '' || entry.name.length > 260) throw invalid('name must be a short nonempty string')
  if (typeof entry.updatedAt !== 'string' || !Number.isFinite(Date.parse(entry.updatedAt))) throw invalid('updatedAt must be an ISO timestamp')
  const title = typeof entry.title === 'string' ? entry.title.slice(0, 300) : ''
  const extension = typeof entry.extension === 'string' ? entry.extension.slice(0, 16) : ''
  const size = Number.isFinite(entry.size) && entry.size >= 0 ? Math.floor(entry.size) : 0
  return { documentPath, name: entry.name, title, extension, size, updatedAt: entry.updatedAt }
}

function serialized(key, operation) {
  const pending = (queues.get(key) ?? Promise.resolve()).then(operation)
  const tail = pending.catch(() => {})
  queues.set(key, tail)
  void tail.then(() => { if (queues.get(key) === tail) queues.delete(key) })
  return pending
}

async function replaceFile(temporary, destination) {
  for (let attempt = 0; ; attempt++) {
    try { await rename(temporary, destination); return } catch (error) {
      if (!['EPERM', 'EACCES', 'EBUSY', 'EEXIST'].includes(error.code) || attempt >= 5) throw error
      await delay(10 * 2 ** attempt)
    }
  }
}

export function createLibraryStore({ directory } = {}) {
  if (typeof directory !== 'string' || !directory || directory.includes('\0')) throw invalid('directory must be a nonempty path')
  const root = path.resolve(directory)
  const storageKey = process.platform === 'win32' ? root.toLowerCase() : root

  function target(documentPath) {
    const { key, display } = identity(documentPath)
    const digest = createHash('sha256').update(key).digest('hex')
    return { documentPath: display, file: path.join(root, digest + '.json'), key: storageKey + '\0' + digest }
  }

  async function load(item) {
    let data
    try { data = await readFile(item.file, 'utf8') } catch (error) { if (error.code === 'ENOENT') return null; throw error }
    try {
      return stored(JSON.parse(data), item.documentPath)
    } catch (cause) {
      throw Object.assign(new Error('Saved library entry is corrupt; original data was preserved.', { cause }), { code: 'LIBRARY_CORRUPT' })
    }
  }

  return {
    async touch(documentPath, info = {}) {
      const item = target(documentPath)
      const name = text(info.name, 260) || path.basename(item.documentPath)
      const title = text(info.title, 300)
      const extension = text(info.extension, 16)
      const size = Number.isFinite(info.size) && info.size > 0 ? Math.floor(info.size) : 0
      return serialized(item.key, async () => {
        let previous = null
        try { previous = await load(item) } catch { /* corrupt history is replaced by this write */ }
        const updatedAt = new Date(Math.max(Date.now(), Date.parse(previous?.updatedAt ?? '1970-01-01T00:00:00.000Z') + 1)).toISOString()
        const saved = { documentPath: item.documentPath, name, title: title || previous?.title || '', extension: extension || previous?.extension || '', size: size || previous?.size || 0, updatedAt }
        await mkdir(root, { recursive: true })
        const temporary = item.file + '.' + randomUUID() + '.tmp'
        let handle
        try {
          handle = await open(temporary, 'wx', 0o600)
          await handle.writeFile(JSON.stringify({ schemaVersion: 1, ...saved }) + '\n', 'utf8')
          await handle.sync()
          await handle.close(); handle = undefined
          await replaceFile(temporary, item.file)
        } finally {
          if (handle) await handle.close()
          await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error })
        }
        return saved
      })
    },

    /** Newest first, optionally filtered by a case-insensitive substring. Invalid files are skipped. */
    async list({ limit = 100, query = '' } = {}) {
      const cap = Number.isSafeInteger(limit) ? Math.max(1, Math.min(200, limit)) : 100
      const needle = typeof query === 'string' ? query.trim().toLowerCase() : ''
      let names
      try { names = await readdir(root) } catch (error) { if (error.code === 'ENOENT') return []; throw error }
      const rows = []
      for (const file of names) {
        if (!file.endsWith('.json') || file.startsWith('.')) continue
        const digest = file.slice(0, -5)
        if (!/^[0-9a-f]{64}$/.test(digest)) continue
        let data
        try { data = await readFile(path.join(root, file), 'utf8') } catch { continue }
        let entry
        try {
          const parsed = JSON.parse(data)
          object(parsed)
          const item = identity(parsed.documentPath)
          if (createHash('sha256').update(item.key).digest('hex') !== digest) continue
          entry = stored(parsed, item.display)
        } catch { continue }
        if (needle && !`${entry.documentPath}\n${entry.name}\n${entry.title}`.toLowerCase().includes(needle)) continue
        rows.push(entry)
      }
      rows.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt) || a.documentPath.localeCompare(b.documentPath))
      return rows.slice(0, cap)
    },
  }
}
