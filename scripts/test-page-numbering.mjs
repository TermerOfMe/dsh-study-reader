import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import { test } from 'node:test'
const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')
const declarations = ['validPageNumbering', 'printedPageNumber', 'physicalPageNumber'].map(name => {
  const match = source.match(new RegExp(`^([ \\t]*)function ${name}\\([^\\n]*\\) \\{[\\s\\S]*?^\\1\\}`, 'm'))
  assert.ok(match, name)
  return match[0]
})
const f = vm.runInNewContext(declarations.join('\n') + '\n({validPageNumbering,printedPageNumber,physicalPageNumber})')
test('a book starting at physical page 17 round-trips every numbered page', () => {
  const numbering = { physicalPage: 17, printedPage: 1 }
  for (let physical = 17; physical <= 500; physical++) {
    const printed = f.printedPageNumber(physical, numbering)
    assert.equal(printed, physical - 16)
    assert.equal(f.physicalPageNumber(printed, numbering, 500), physical)
  }
  for (let physical = 1; physical < 17; physical++) assert.equal(f.printedPageNumber(physical, numbering), null)
})
test('calibration on an arbitrary middle page works before and after the anchor', () => {
  const numbering = { physicalPage: 120, printedPage: 104 }
  assert.equal(f.printedPageNumber(17, numbering), 1)
  assert.equal(f.physicalPageNumber(50, numbering, 300), 66)
  assert.equal(f.physicalPageNumber(284, numbering, 300), 300)
  assert.equal(f.physicalPageNumber(285, numbering, 300), null)
})
test('an excerpt can begin at a book page greater than one', () => {
  const numbering = { physicalPage: 1, printedPage: 201 }
  assert.equal(f.printedPageNumber(1, numbering), 201)
  assert.equal(f.physicalPageNumber(201, numbering, 50), 1)
  assert.equal(f.physicalPageNumber(200, numbering, 50), null)
})
test('missing, reset, malformed and out-of-range settings never guess a mapping', () => {
  for (const value of [null, {}, { physicalPage: 0, printedPage: 1 }, { physicalPage: 1, printedPage: -1 }, { physicalPage: 1.5, printedPage: 1 }, { physicalPage: 1, printedPage: Infinity }]) {
    assert.equal(f.validPageNumbering(value), null)
    assert.equal(f.printedPageNumber(10, value), null)
    assert.equal(f.physicalPageNumber(10, value, 500), null)
  }
  assert.equal(f.validPageNumbering({ physicalPage: 501, printedPage: 1 }, 500), null)
  for (const printed of [0, -1, 1.5, NaN, Infinity, '1']) assert.equal(f.physicalPageNumber(printed, { physicalPage: 17, printedPage: 1 }, 500), null)
})
