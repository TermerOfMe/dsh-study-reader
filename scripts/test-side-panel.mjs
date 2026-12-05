import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import vm from 'node:vm'

const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')

// The divider's double-click semantics live in sideGrabAction plus the two
// constants above it, so run that real block instead of copying its logic.
const block = source.match(/^([ \t]*)const SIDE_DEFAULT_WIDTH = 382\n[\s\S]*?^\1\}\n/m)
assert.ok(block, 'client.js must define SIDE_DEFAULT_WIDTH/SIDE_RESET_GAP and sideGrabAction')
const sideGrabAction = vm.runInNewContext(
  `(() => {\n${block[0]}\nreturn sideGrabAction\n})()`,
  Object.create(null),
  { filename: 'client.js:sideGrabAction', timeout: 1000 },
)
assert.equal(typeof sideGrabAction, 'function')

test('a second undragged press on the divider resets the chat panel width', () => {
  const resetGap = Number(block[0].match(/const SIDE_RESET_GAP = (\d+)/)[1])
  assert.equal(resetGap, 360)
  assert.equal(sideGrabAction({ at: 0, moved: false }, 1_000_000, 0), 'drag')
  assert.equal(sideGrabAction({ at: 1_000_000, moved: false }, 1_000_120, 0), 'reset')
  assert.equal(sideGrabAction({ at: 1_000_000, moved: false }, 1_000_120, 1), 'ignore')
  assert.equal(sideGrabAction({ at: 1_000_000, moved: false }, 1_000_120, 2), 'ignore')
  // Slow double clicks and presses after a drag must keep resizing normally.
  assert.equal(sideGrabAction({ at: 1_000_000, moved: false }, 1_000_000 + resetGap, 0), 'drag')
  assert.equal(sideGrabAction({ at: 1_000_000, moved: true }, 1_000_120, 0), 'drag')
  // A clock that jumps backwards must not be mistaken for a double click.
  assert.equal(sideGrabAction({ at: 1_000_000, moved: false }, 999_000, 0), 'drag')
})

test('the divider uses the reset-aware press handler', () => {
  const resizer = source.match(/className: 'dsr-side-resizer',[\s\S]{0,600}?onPointerDown: (\w+),/)
  assert.ok(resizer, 'the side resizer must keep an onPointerDown handler')
  assert.equal(resizer[1], 'grabSide')
  const drag = source.match(/^([ \t]*)const beginSideResize = event => \{[\s\S]*?^\1\}\n/m)
  assert.ok(drag)
  assert.match(drag[0], /lastGrab\.current\.moved = true/, 'dragging marks the grab so it cannot reset')
})

test('reset restores the default width and persists it', () => {
  const reset = source.match(/^([ \t]*)const resetSide = \(\) => \{[\s\S]*?^\1\}\n/m)
  assert.ok(reset, 'client.js must define resetSide')
  assert.match(reset[0], /sideDefaultWidth\(\)/)
  assert.match(reset[0], /writeStore\('sideWidth', next\)/)
  assert.match(source, /const SIDE_DEFAULT_WIDTH = 382/)
  assert.match(source, /readStore\('sideWidth', SIDE_DEFAULT_WIDTH\)/)
  const fallback = source.match(/const sideDefaultWidth = \(\) => ([^\n]+)/)
  assert.ok(fallback)
  assert.match(fallback[1], /Math\.min\(sideWidthLimit\(\), SIDE_DEFAULT_WIDTH\)/)
  assert.ok(source.includes("resizeSide: '拖动调整聊天栏宽度，双击恢复默认'"))
  assert.ok(source.includes("resizeSide: 'Drag to resize the chat panel, double-click to reset'"))
})
