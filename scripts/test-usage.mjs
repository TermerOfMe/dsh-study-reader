import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import vm from 'node:vm'

const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')
const context = {
  localNumber: value => String(value),
  Number, Math, Array, Object, JSON, String,
}
vm.createContext(context)
vm.runInContext(source.slice(source.indexOf('    function settledMessages('), source.indexOf('    function contextQuery(')), context)

test('conversation totals fold stored answer usage and ignore other messages', () => {
  const totals = context.usageTotals([
    { role: 'user', text: 'question', usage: { inputTokens: 999 } },
    { role: 'assistant', text: 'answer', usage: { inputTokens: 100, outputTokens: 20, totalTokens: 120, reasoningTokens: 5, cacheReadTokens: 50 } },
    { role: 'assistant', text: 'partial', usage: { inputTokens: 200, outputTokens: 30 } },
    { role: 'assistant', text: 'old answer without usage' },
    null,
  ])
  assert.equal(totals.answers, 2)
  assert.equal(totals.inputTokens, 300)
  assert.equal(totals.outputTokens, 50)
  assert.equal(totals.reasoningTokens, 5)
  assert.equal(totals.cacheReadTokens, 50)
  assert.equal(totals.cacheWriteTokens, 0)
  assert.equal(totals.totalTokens, 350)
  assert.deepEqual({ ...totals.latest }, { input: 200, output: 30, reasoning: 0, total: 230 })
})

test('conversation totals clamp nonsense values and report no answers for an empty conversation', () => {
  const empty = context.usageTotals([])
  assert.equal(empty.answers, 0)
  assert.equal(empty.totalTokens, 0)
  assert.equal(empty.latest, null)
  const totals = context.usageTotals([{ role: 'assistant', usage: { inputTokens: -5, outputTokens: 'nope', totalTokens: null } }])
  assert.equal(totals.answers, 1)
  assert.equal(totals.totalTokens, 0)
})

test('token formatting keeps small values exact and abbreviates large ones', () => {
  assert.equal(context.formatTokens(0), '0')
  assert.equal(context.formatTokens(999), '999')
  assert.equal(context.formatTokens(1500), '1.5k')
  assert.equal(context.formatTokens(12500), '13k')
  assert.equal(context.formatTokens(1_048_576), '1.05M')
})
