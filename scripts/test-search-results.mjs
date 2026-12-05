import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import vm from 'node:vm'

const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')
const declarations = ['searchBlocks', 'searchTextIndex', 'searchTextMatches', 'pageSearchGeometry'].map(name => {
  const matches = [...source.matchAll(new RegExp(`^([ \\t]*)function ${name}\\([^\\n]*\\) \\{[\\s\\S]*?^\\1\\}`, 'gm'))]
  assert.equal(matches.length, 1, `expected one ${name} declaration`)
  return matches[0][0]
})
const context = { SEARCH_RESULT_LIMIT: 200 }
const functions = vm.runInNewContext(`${declarations.join('\n')}\n({searchBlocks,searchTextMatches,pageSearchGeometry})`, context)
const plain = value => JSON.parse(JSON.stringify(value))
const doc = (blocks, toc = []) => ({ pages: [{ label: '1' }, { label: '2' }], blocks: blocks.map((text, id) => ({ text, id, page: 0 })), toc })
const search = (...args) => plain(functions.searchBlocks(...args))

test('every occurrence is returned with original snippets and an explicit selection offset', () => {
  const text = 'ﬁle FILE file'
  const results = search(doc([text]), 'file')
  assert.equal(results.length, 3)
  assert.deepEqual(results.map(hit => hit.match), ['ﬁle', 'FILE', 'file'])
  assert.deepEqual(results.map(hit => hit.contextStart), [0, 4, 9])
  assert.deepEqual(results.map(hit => hit.pageOccurrence), [0, 1, 2])
  for (const [index, hit] of results.entries()) {
    assert.equal(functions.searchTextMatches(text, hit.query, hit.context, hit.options, hit).active, index)
  }
})

test('results normalize line hyphens, soft hyphens, ligatures and fullwidth characters', () => {
  const results = search(doc(['inter-\nnational ＯＦＦＩＣＥ co\u00adoperation']), 'international office cooperation')
  assert.equal(results.length, 1)
  assert.equal(results[0].match, 'inter-\nnational ＯＦＦＩＣＥ co\u00adoperation')
})

test('search options filter results and accompany page mark requests', () => {
  const document = doc(['Cat cat scatter cat2 cat.'])
  const options = { caseSensitive: true, wholeWord: true }
  const results = search(document, 'cat', options)
  assert.equal(results.length, 2)
  assert.ok(results.every(hit => hit.match === 'cat'))
  assert.deepEqual(results[0].options, options)
  assert.equal(search(document, 'Cat', options).length, 1)
})

test('page occurrence counts continue across blocks and restart on another page', () => {
  const document = doc(['hit hit', 'hit', 'hit'])
  document.blocks[2].page = 1
  const results = search(document, 'hit')
  assert.deepEqual(results.map(hit => hit.pageOccurrence), [0, 1, 2, 0])
  const pageText = 'hit hit hit'
  assert.equal(functions.searchTextMatches(pageText, results[2].query, results[2].context, results[2].options, results[2]).active, 2)
})

test('outline search remains available without extractable body text and does not skew body ordinals', () => {
  const outline = [{ title: 'hit hit', blockId: 0, page: 0 }]
  assert.equal(search(doc([], outline), 'hit').length, 2)
  const results = search(doc(['hit'], outline), 'hit')
  assert.ok(!Object.hasOwn(results[0], 'pageOccurrence'))
  assert.equal(results[2].pageOccurrence, 0)
})

test('result cap applies within one dense paragraph and empty normalized queries return nothing', () => {
  assert.equal(search(doc(['hit '.repeat(300)]), 'hit').length, 200)
  for (const query of ['', ' \n\u00ad', null]) assert.deepEqual(search(doc(['text']), query), [])
  assert.deepEqual(search(null, 'text'), [])
})

test('search dialog options reset selection and preserve Enter and result navigation', () => {
  const match = source.match(/^([ \t]*)function SearchDialog\([^\n]*\) \{[\s\S]*?^\1\}/m)
  assert.ok(match)
  const states = []
  let cursor = 0, queried = 0
  const jumps = []
  const ui = {
    ...functions, SEARCH_RESULT_LIMIT: 200,
    useState: initial => { const index = cursor++; if (!(index in states)) states[index] = initial; return [states[index], value => { states[index] = typeof value === 'function' ? value(states[index]) : value }] },
    useRef: () => ({ current: null }), useMemo: fn => fn(), useEffect: () => {}, useModalFocus: () => {},
    h: (type, props, ...children) => ({ type, props: props || {}, children: children.flat(Infinity) }),
    cls: (...values) => values.filter(Boolean).join(' '), Icon: () => {}, tr: (_, key) => key,
    isKeyboardInput: () => false, keyboardCommand: event => event.key === 'ArrowRight' ? 'next-result' : null,
    useFloatingCard: () => ({ style: {}, moveProps: {}, resizeProps: () => ({}) }),
    CardGrip: () => null, CardResizeHandles: () => null,
  }
  const dialog = vm.runInNewContext(`${match[0]}\nSearchDialog`, ui)
  const document = doc(['hit HIT hit'])
  const render = () => { cursor = 0; return dialog({ doc: document, t: key => key, onJump: result => jumps.push(plain(result)), onClose: () => {}, onQuery: () => queried++ }) }
  const all = tree => [tree, ...tree.children.filter(child => child && typeof child === 'object').flatMap(all)]
  let tree = render()
  const input = () => all(tree).find(node => node.props.className === 'dsr-search-input')
  input().props.onChange({ target: { value: 'hit' } })
  tree = render()
  const enter = { key: 'Enter', preventDefault() {}, stopPropagation() {} }
  input().props.onKeyDown(enter)
  tree = render()
  const panel = all(tree).find(node => node.props.role === 'dialog')
  panel.props.onKeyDown({ key: 'ArrowRight', target: {}, preventDefault() {}, stopPropagation() {} })
  assert.deepEqual(jumps.map(hit => hit.contextStart), [0, 4])
  tree = render()
  all(tree).filter(node => node.props.type === 'checkbox')[0].props.onChange()
  tree = render()
  assert.equal(states[2], 0, 'option change resets active result')
  assert.equal(states[3], false, 'option change returns to input mode')
  assert.equal(queried, 2, 'query and option changes clear old page marks')
  input().props.onKeyDown(enter)
  assert.equal(jumps.at(-1).contextStart, 0)
  assert.equal(jumps.at(-1).options.caseSensitive, true)
  assert.equal(all(tree).filter(node => node.props.className?.startsWith('dsr-search-result')).length, 2)
  const labels = () => all(tree).filter(node => node.props.className === 'dsr-search-page').map(node => node.children.join(''))
  document.extension = 'docx'; document.pages[0].label = '第1节'
  tree = render()
  assert.ok(labels().every(label => label === '第1节 · searchTextUnit'))
  document.pages[0].label = ''
  tree = render()
  assert.ok(labels().every(label => label === 'searchTextUnit'))
  document.extension = 'pdf'
  tree = render()
  assert.ok(labels().every(label => label === 'PDF 1'))
  document.extension = 'docx'; document.pages[0].pdfPage = 7
  tree = render()
  assert.ok(labels().every(label => label === 'PDF 7'))
})

test('geometry retains explicit PDF line breaks and selects the requested duplicate', () => {
  const textNode = textContent => ({ nodeType: 3, textContent })
  const first = textNode('inter-'), second = textNode('national '), third = textNode('international')
  const nodes = [first, { nodeType: 1, tagName: 'BR' }, second, third]
  const layer = { dataset: { searchPage: '1' } }
  const page = { dataset: { page: '1' }, querySelector: () => layer, getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }) }
  const ranges = []
  context.NodeFilter = { SHOW_TEXT: 4, SHOW_ELEMENT: 1 }
  context.document = {
    createTreeWalker: (_, mask) => { assert.equal(mask, 5); let index = 0; return { nextNode: () => nodes[index++] } },
    createRange: () => {
      const range = { setStart: (node, offset) => { range.start = [node, offset] }, setEnd: (node, offset) => { range.end = [node, offset] }, getClientRects: () => [{ left: ranges.length * 10, top: 10, width: 10, height: 5 }] }
      ranges.push(range)
      return range
    },
  }
  const hit = { query: 'international', context: 'international international', contextStart: 14, pageOccurrence: 1, options: {} }
  const result = plain(functions.pageSearchGeometry(page, hit))
  assert.equal(result.marks.length, 2)
  assert.deepEqual(result.marks.map(mark => mark.active), [false, true])
  assert.equal(ranges[0].start[0], first)
  assert.equal(ranges[0].end[0], second)
  assert.equal(ranges[1].start[0], third)
  assert.equal(ranges[1].start[1], 0)
  assert.equal(ranges[1].end[1], 13)
  layer.dataset.searchPage = '2'
  assert.equal(functions.pageSearchGeometry(page, hit), null)
})
