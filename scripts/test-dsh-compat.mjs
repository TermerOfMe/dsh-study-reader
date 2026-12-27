import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
const client = await readFile(new URL('../client.js', import.meta.url), 'utf8')
const app = await readFile(new URL('../lib/app.js', import.meta.url), 'utf8')

test('the manifest supports the verified DSH 0.4 runtime line', () => {
  assert.equal(manifest.engines.dsh, '^0.4.0-rc.1')
})

test('the client injects associated DSH 0.4 services with colon keys', () => {
  const inject = client.slice(client.indexOf('        ctx.inject([\n          \'sessions\','))
  const block = inject.slice(0, inject.indexOf('], scope =>'))
  assert.match(block, /'remote:session'/)
  assert.match(block, /'uiSession:sessionStatus'/)
  assert.equal(block.includes("'remote.session'"), false)
  assert.equal(block.includes("'uiSession.sessionStatus'"), false)
})

test('the Host reads workspace folders through the default environment', () => {
  const start = app.indexOf('  async bootstrap() {')
  const end = app.indexOf('  async ', start + 10)
  const bootstrap = app.slice(start, end)
  assert.ok(start >= 0 && end > start)
  assert.match(bootstrap, /registry\.environments\.mainDirectory\(workspace\.defaultEnvironmentId\)/)
  assert.equal(bootstrap.includes('workspace.path'), false)
  assert.equal(bootstrap.includes('basename(workspace.path)'), false)
})
