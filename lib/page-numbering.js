/** Durable per-document printed numbering anchors, independent of reading positions.
 * offset = physicalPage - printedPage; only physical pages >= offset + 1
 * have positive printed numbers. One Host process owns the directory.
 */
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const queues = new Map()
const invalid = message => Object.assign(new TypeError(`Invalid page numbering: ${message}`), { code: 'PAGE_NUMBERING_VALIDATION' })
function identity(value) {
  if (typeof value !== 'string' || !value || value.includes('\0')) throw invalid('documentPath must be an absolute path')
  let name = value
  if (/^\\\\\?\\UNC\\/i.test(name)) name = `\\\\${name.slice(8)}`
  else if (/^\\\\\?\\[a-z]:\\/i.test(name)) name = name.slice(4)
  const windows = /^[a-z]:/i.test(name) || /^\\\\/.test(name) || process.platform === 'win32'
  const parser = windows ? path.win32 : path.posix
  if (!parser.isAbsolute(name) || (windows && !/^(?:[a-z]:[\\/]|[\\/]{2}[^\\/]+[\\/][^\\/]+)/i.test(name))) throw invalid('documentPath must be absolute')
  name = parser.normalize(name)
  if (name.length > parser.parse(name).root.length) name = name.replace(windows ? /[\\/]+$/ : /\/+$/, '')
  return windows ? name.toLowerCase() : name
}
export function validatePageNumbering(value) {
  if (value === null) return null
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid('expected an object or null')
  const fields = ['physicalPage', 'printedPage']
  if (Object.keys(value).some(key => !fields.includes(key)) || fields.some(key => !Object.hasOwn(value, key))) throw invalid('missing or unknown fields')
  for (const key of fields) if (!Number.isSafeInteger(value[key]) || value[key] < 1) throw invalid(`${key} must be a positive safe integer`)
  return { physicalPage: value.physicalPage, printedPage: value.printedPage }
}
function serialized(key, operation) {
  const pending = (queues.get(key) ?? Promise.resolve()).then(operation)
  const tail = pending.catch(() => {})
  queues.set(key, tail)
  void tail.then(() => { if (queues.get(key) === tail) queues.delete(key) })
  return pending
}
export function createPageNumberingStore({ directory } = {}) {
  if (typeof directory !== 'string' || !directory || directory.includes('\0')) throw invalid('directory must be a nonempty path')
  const root = path.resolve(directory)
  const storageKey = process.platform === 'win32' ? root.toLowerCase() : root
  function target(documentPath) {
    const document = identity(documentPath)
    const digest = createHash('sha256').update(document).digest('hex')
    return { document, file: path.join(root, digest + '.json'), key: storageKey + '\0' + digest }
  }
  async function load(item) {
    let text
    try { text = await readFile(item.file, 'utf8') } catch (error) { if (error.code === 'ENOENT') return null; throw error }
    try {
      const data = JSON.parse(text)
      if (!data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).some(key => !['schemaVersion', 'documentPath', 'numbering'].includes(key)) || data.schemaVersion !== 1 || data.documentPath !== item.document) throw invalid('stored schema or document mismatch')
      return validatePageNumbering(data.numbering)
    } catch (cause) {
      throw Object.assign(new Error('Saved page numbering is corrupt; original data was preserved.', { cause }), { code: 'PAGE_NUMBERING_CORRUPT' })
    }
  }
  return {
    async get(documentPath) {
      const item = target(documentPath)
      return serialized(item.key, () => load(item))
    },
    async set(documentPath, numbering) {
      const item = target(documentPath)
      const snapshot = validatePageNumbering(numbering)
      return serialized(item.key, async () => {
        await load(item) // Never replace corrupt or future-schema settings, even when clearing.
        await mkdir(root, { recursive: true })
        const temporary = item.file + '.' + randomUUID() + '.tmp'
        let handle
        try {
          handle = await open(temporary, 'wx', 0o600)
          await handle.writeFile(JSON.stringify({ schemaVersion: 1, documentPath: item.document, numbering: snapshot }) + '\n', 'utf8')
          await handle.sync()
          await handle.close(); handle = undefined
          for (let attempt = 0; ; attempt++) {
            try { await rename(temporary, item.file); break } catch (error) {
              if (!['EPERM', 'EACCES', 'EBUSY', 'EEXIST'].includes(error.code) || attempt >= 5) throw error
              await delay(10 * 2 ** attempt)
            }
          }
        } finally {
          if (handle) await handle.close()
          await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error })
        }
        return snapshot === null ? null : { ...snapshot }
      })
    },
  }
}
