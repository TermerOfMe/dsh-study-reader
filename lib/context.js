/**
 * Context assembly for context-aware translation and the two Q&A modes.
 *
 * In learning mode a bounded preview can suggest a next reading location.
 * The explanation itself must stand on material already read.
 */

import { askSystem, materials, TRANSLATOR } from './prompts.js'

const LATIN_RE = /[A-Za-z][A-Za-z0-9'’-]{1,}/g
const CJK_RUN_RE = /[\u3400-\u9fff]+/g
const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'with', 'is', 'are', 'was', 'were',
  'be', 'been', 'it', 'this', 'that', 'these', 'those', 'as', 'by', 'from', 'at', 'which', 'what',
  'how', 'why', 'can', 'could', 'should', 'would', 'do', 'does', 'did', 'not', 'we', 'you', 'they',
  'he', 'she', 'i', 'but', 'if', 'then', 'than', 'so', 'about', 'into', 'document', 'text', 'does',
])

export const LANGUAGE_NAMES = Object.freeze({
  'zh-CN': '简体中文',
  'zh-TW': '繁體中文',
  en: 'English',
  ja: '日本語',
  ko: '한국어',
  fr: 'Français',
  de: 'Deutsch',
  es: 'Español',
  ru: 'Русский',
  ar: 'العربية',
  pt: 'Português',
  it: 'Italiano',
})

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

export function pageLabelOf(doc, pageIndex) {
  const page = doc.pages?.[pageIndex]
  return page?.label ?? `第 ${Number(pageIndex) + 1} 页`
}

export function blockRef(doc, block) {
  return `${pageLabelOf(doc, block.page)} · B${block.id}`
}

export function findBlock(doc, blockId) {
  if (!Number.isInteger(blockId) || blockId < 0 || blockId >= doc.blocks.length) return undefined
  return doc.blocks[blockId]
}

function nearestHeading(doc, anchor) {
  for (let index = anchor; index >= 0; index -= 1) {
    const block = doc.blocks[index]
    if (block?.type === 'heading') return block
  }
  return undefined
}

const OMITTED = '…（已截断）'

function bounded(text, maxChars, needle = '') {
  const value = String(text ?? '')
  const limit = Math.max(0, Math.floor(maxChars))
  if (value.length <= limit) return value
  if (limit <= OMITTED.length * 2) return value.slice(0, limit)
  const room = limit - OMITTED.length * 2
  const match = needle ? value.toLowerCase().indexOf(String(needle).toLowerCase()) : -1
  const left = Math.min(Math.floor(room / 3), Math.max(0, room - needle.length))
  const start = match < 0 ? 0 : Math.max(0, Math.min(value.length - room, match - left))
  return `${start > 0 ? OMITTED : ''}${value.slice(start, start + room)}${start + room < value.length ? OMITTED : ''}`
}

function integer(value, fallback, min, max) {
  const number = Number(value)
  return Number.isFinite(number) ? clamp(Math.floor(number), min, max) : fallback
}

function outlineText(doc, anchor, learning, maxChars) {
  const items = (doc.toc ?? []).filter(item => !learning || (item.blockId <= anchor && item.page <= doc.blocks[anchor].page))
  if (items.length === 0) return '（无标题）'
  const lines = items.map(item => `${'  '.repeat(integer(item.level, 1, 1, 6) - 1)}- ${bounded(item.title, 180)}（${bounded(pageLabelOf(doc, item.page), 60)} · B${item.blockId}）`)
  const current = items.findLastIndex(item => item.blockId <= anchor)
  return bounded(lines.join('\n'), maxChars, lines[current]?.trim())
}

/** Bounded real outline, suitable for discovering sections without loading prose. */
export function bookMap(doc, options = {}) {
  const lines = []
  let chapter = null
  let sections = 0
  for (const item of doc.toc ?? []) {
    if (lines.length >= 160) break
    if (item.level === 1) {
      chapter = item
      sections = 0
      lines.push(`- ${bounded(item.title, 180)}（${bounded(pageLabelOf(doc, item.page), 60)}）`)
    } else if (item.level === 2 && chapter !== null && sections < 6) {
      sections += 1
      lines.push(`  - ${bounded(item.title, 180)}`)
    }
  }
  return bounded(lines.length > 0 ? lines.join('\n') : '（无目录）', integer(options.maxChars, 6000, 100, 12000))
}

/** Render positional references and text. maxChars includes labels and omission markers. */
export function renderBlocks(doc, blocks, options = {}) {
  const lines = []
  let page = -1
  for (const block of blocks) {
    if (page !== block.page) {
      page = block.page
      lines.push(`\n--- ${bounded(pageLabelOf(doc, page), 60)} ---`)
    }
    const prefix = `[B${block.id}]`
    if (block.type === 'heading') lines.push(`${prefix} ## ${block.text}`)
    else if (block.type === 'list-item') lines.push(`${prefix} - ${block.text}`)
    else if (block.type === 'table') lines.push(`${prefix} [表格]\n${block.text}`)
    else if (block.type === 'note') lines.push(`${prefix} [演讲者备注] ${block.text}`)
    else if (block.type === 'code') lines.push(`${prefix} [代码]\n${block.text}`)
    else lines.push(`${prefix} ${block.text}`)
  }
  const text = lines.join('\n')
  return Number.isFinite(options.maxChars) ? bounded(text, options.maxChars) : text
}

function makeTermScores(query) {
  const scores = new Map()
  const input = String(query ?? '').slice(0, 4000)
  for (const match of input.toLowerCase().matchAll(LATIN_RE)) {
    const term = match[0]
    if (term.length < 2 || STOP_WORDS.has(term)) continue
    scores.set(term, 1)
  }
  for (const match of input.matchAll(CJK_RUN_RE)) {
    const run = match[0]
    if (run.length === 1) scores.set(run, 0.5)
    else for (let index = 0; index < run.length - 1; index += 1) scores.set(run.slice(index, index + 2), 1.5)
  }
  return scores
}

function rankedBlocks(doc, query, anchorId, maxBlockId = doc.blocks.length - 1, sourceBlocks = doc.blocks) {
  const terms = makeTermScores(query)
  if (terms.size === 0) return []
  const blocks = sourceBlocks.filter(block => block.id <= maxBlockId)
  const rows = blocks.map(block => ({ block, lower: block.text.toLowerCase(), matches: [] }))
  for (const [term, weight] of terms) {
    const matches = rows.filter(row => row.lower.includes(term))
    const idf = Math.log(1 + (rows.length + 1) / (matches.length + 1))
    for (const row of matches) row.matches.push({ term, weight: weight * idf })
  }
  return rows.filter(row => row.matches.length > 0).map(row => ({
    block: row.block,
    needle: row.matches.reduce((best, item) => item.weight > best.weight ? item : best).term,
    score: row.matches.reduce((sum, item) => sum + item.weight, 0)
      * (row.block.type === 'heading' ? 1.15 : 1)
      + 0.2 / (1 + Math.abs(row.block.id - anchorId)),
  })).sort((a, b) => b.score - a.score || Math.abs(a.block.id - anchorId) - Math.abs(b.block.id - anchorId) || a.block.id - b.block.id)
}

export function pageNumber(doc, block) {
  return Number(doc.pages?.[block.page]?.pdfPage) || block.page + 1
}

export function readingPageLimit(doc) {
  return doc.processedPdfPages || doc.pages.at(-1)?.pdfPage || doc.pages.length
}

/**
 * Search extracted body and outline titles. page is 1-based; pageIndex/blockId are 0-based.
 * Hits are relevance ordered and deduplicated by block; source is body or outline.
 * maxBlockId and physical maxPage constrain hits and +/-1 neighbor excerpts.
 * Results are bounded (20 hits, 1200 chars/hit, 350 chars/neighbor) and paged.
 */
export function searchDocument(doc, query, { anchorId = 0, maxBlockId, maxPage = Infinity, limit = 6, offset = 0 } = {}) {
  const max = integer(maxBlockId, doc.blocks.length - 1, -1, doc.blocks.length - 1)
  const pageCap = integer(maxPage, Infinity, 0, Number.MAX_SAFE_INTEGER)
  const anchor = integer(anchorId, 0, 0, Math.max(0, doc.blocks.length - 1))
  const count = integer(limit, 6, 1, 20)
  const skip = integer(offset, 0, 0, Number.MAX_SAFE_INTEGER)
  const outlines = (doc.toc ?? []).filter(item => Number.isInteger(item.blockId)
    && item.blockId >= 0 && item.blockId <= max && typeof item.title === 'string'
    && Number.isInteger(item.page) && item.page >= 0 && item.page < doc.pages.length)
    .map(item => ({ id: item.blockId, page: item.page, type: 'heading', text: item.title, source: 'outline' }))
  const combined = rankedBlocks(doc, query, anchor, max, [...doc.blocks, ...outlines].filter(block => pageNumber(doc, block) <= pageCap))
  const bestByBlock = new Map()
  for (const row of combined) {
    const previous = bestByBlock.get(row.block.id)
    if (!previous || (previous.block.source === 'outline' && row.block.source !== 'outline' && row.score >= previous.score / 1.3)) bestByBlock.set(row.block.id, row)
  }
  const ranked = [...bestByBlock.values()].sort((a, b) => b.score - a.score || Math.abs(a.block.id - anchor) - Math.abs(b.block.id - anchor) || a.block.id - b.block.id)
  const excerpt = (block, size, needle = '') => ({
    blockId: block.id, page: pageNumber(doc, block), pageIndex: block.page,
    ref: bounded(blockRef(doc, block), 100), text: bounded(block.text, size, needle),
    truncated: block.text.length > size,
  })
  const hits = ranked.slice(skip, skip + count).map(({ block, score, needle }) => ({
    ...excerpt(block, 1200, needle), score, source: block.source ?? 'body',
    neighbors: [doc.blocks[block.id - 1], doc.blocks[block.id + 1]]
      .filter(neighbor => neighbor !== undefined && neighbor.id <= max && pageNumber(doc, neighbor) <= pageCap)
      .map(neighbor => excerpt(neighbor, 350)),
  }))
  const hasMore = skip + hits.length < ranked.length
  return { hits, total: ranked.length, offset: skip, limit: count, hasMore, nextOffset: hasMore ? skip + hits.length : null }
}

function neighborhood(doc, anchorId, radius, maxBlockId = doc.blocks.length - 1) {
  return doc.blocks.slice(Math.max(0, anchorId - radius), Math.min(maxBlockId, anchorId + radius) + 1)
}

function contextHeader(doc, anchor, options, learning, budget) {
  const directoryBudget = Math.min(options.adaptiveReading === true ? 1000 : 3000, Math.floor(budget / 4))
  const heading = nearestHeading(doc, anchor)
  return [
    '# 文档',
    `标题：${bounded(doc.title, 240)}`,
    `类型：${bounded(doc.kindLabel ?? doc.kind, 40)}　总${readingPageLimit(doc)}个阅读单元　共${doc.stats?.chars ?? 0}字`,
    '# 目录（仅定位，非正文证据）',
    outlineText(doc, anchor, learning, directoryBudget),
    '# 用户当前位置',
    `位置：${bounded(blockRef(doc, doc.blocks[anchor]), 100)}${heading && heading.id !== anchor ? `，所在小节「${bounded(heading.text, 160)}」` : ''}`,
  ].join('\n')
}

/** Fit priority-ordered blocks, then display selected evidence in document order. */
function fitBlocks(doc, candidates, maxChars, { maxBlockChars = 2400, focus = new Map(), neighborIds = [], anchor } = {}) {
  const chosen = []
  const seen = new Set()
  let used = 0
  let cut = false
  for (const block of candidates) {
    if (!block || seen.has(block.id)) continue
    seen.add(block.id)
    if (maxChars - used < 40) { cut = true; break }
    const overhead = renderBlocks(doc, [{ ...block, text: '' }]).length + 1
    const local = neighborIds.includes(block.id)
    const room = Math.min(local ? Math.floor(maxChars * 0.12) : maxBlockChars, maxChars - used - overhead)
    if (room < 40) { cut = true; continue }
    const needle = focus.get(block.id) ?? ''
    const text = !needle && block.id === anchor - 1 && block.text.length > room
      ? OMITTED + block.text.slice(OMITTED.length - room)
      : bounded(block.text, room, needle)
    chosen.push({ ...block, text })
    used += renderBlocks(doc, [{ ...block, text }]).length + 1
    if (text !== block.text) cut = true
  }
  chosen.sort((a, b) => a.id - b.id)
  return { blocks: chosen, text: renderBlocks(doc, chosen), trimmed: cut }
}

// Preserve local continuity even when distant matches would fill the budget.
// Center long excerpts around an exact selection or the rarest matching term.
function fitEvidence(doc, anchor, ranked, remainder, room, options, learning) {
  const focus = new Map(ranked.map(row => [row.block.id, row.needle]))
  const selected = []
  for (const item of options.focusPassages ?? []) {
    const block = findBlock(doc, item.blockId)
    if (!block || (learning && block.id > anchor)) continue
    selected.push(block)
    if (item.text && block.text.includes(item.text)) focus.set(block.id, item.text)
  }
  const adjacent = [doc.blocks[anchor - 1], ...(!learning ? [doc.blocks[anchor + 1]] : [])].filter(Boolean)
  const candidates = [doc.blocks[anchor], ...selected, ...adjacent, ...ranked.map(row => row.block), ...remainder]
  return fitBlocks(doc, candidates, room, {
    anchor, focus, neighborIds: adjacent.map(block => block.id),
    maxBlockChars: Math.min(learning ? 8000 : 12000, Math.floor(room * (learning ? 0.4 : 0.32))),
  })
}

/** Learning evidence never retrieves beyond anchor; the separate preview is judgment-only. */
export function buildLearningContext(doc, anchorId, options = {}, question = '') {
  if (anchorId === -1 && Number.isInteger(options.currentPage)) {
    return {
      text: `# 文档\n标题：${bounded(doc.title, 240)}\n当前位置：第 ${options.currentPage} 页。当前位置及之前没有可提取的正文。`,
      anchor: -1, trimmed: true, aheadIds: [], aheadEnd: -1,
    }
  }
  const anchor = integer(anchorId, 0, 0, doc.blocks.length - 1)
  const configuredBudget = integer(options.learningContextChars, 24000, 4000, 120000)
  const budget = options.adaptiveReading === true ? Math.min(8000, configuredBudget) : configuredBudget
  const header = contextHeader(doc, anchor, options, true, budget)
  const beforeTitle = '\n\n# 已读内容（当前位置及之前）\n'
  const aheadTitle = '\n\n# 后文预览（仅判断跳转位置，禁止用于解答）\n'
  const room = Math.max(0, budget - header.length - beforeTitle.length)
  const previewBudget = Math.min(integer(options.lookaheadChars, 6000, 0, 20000), Math.floor(room / 4))
  const aheadCandidates = doc.blocks.slice(anchor + 1)
  const ahead = fitBlocks(doc, aheadCandidates, previewBudget, { maxBlockChars: Math.max(100, previewBudget) })
  const readBudget = room - (ahead.blocks.length ? aheadTitle.length + ahead.text.length : 0)
  const ranked = rankedBlocks(doc, question, anchor, anchor)
  const recent = doc.blocks.slice(0, anchor).reverse()
  const before = fitEvidence(doc, anchor, ranked, recent, readBudget, options, true)
  const text = header + beforeTitle + before.text + (ahead.blocks.length ? aheadTitle + ahead.text : '')
  return {
    text, anchor,
    trimmed: before.trimmed || before.blocks.length < anchor + 1 || ahead.trimmed || ahead.blocks.length < aheadCandidates.length || text.includes(OMITTED),
    aheadIds: ahead.blocks.map(block => block.id),
    aheadEnd: ahead.blocks.at(-1)?.id ?? anchor,
  }
}

/** Whole rendered context (labels and directory included) fits the configured budget. */
export function buildRereadContext(doc, anchorId, question, options = {}) {
  const anchor = integer(anchorId, 0, 0, doc.blocks.length - 1)
  const configuredBudget = integer(options.rereadContextChars, 48000, 4000, 160000)
  const budget = options.adaptiveReading === true ? Math.min(8000, configuredBudget) : configuredBudget
  const header = contextHeader(doc, anchor, options, false, budget)
  const title = '\n\n# 正文依据（按位置排序）\n'
  const room = Math.max(0, budget - header.length - title.length)
  const whole = renderBlocks(doc, doc.blocks)
  if (whole.length <= room) return { text: header + title + whole, anchor, full: true, trimmed: header.includes(OMITTED) }
  const ranked = rankedBlocks(doc, question, anchor).slice(0, 24)
  const candidates = ranked.flatMap(row => neighborhood(doc, row.block.id, 1))
  candidates.push(...neighborhood(doc, anchor, 10).sort((a, b) => Math.abs(a.id - anchor) - Math.abs(b.id - anchor)))
  for (const item of doc.toc ?? []) candidates.push(findBlock(doc, item.blockId))
  const picked = fitEvidence(doc, anchor, ranked, candidates, room, options, false)
  return { text: header + title + picked.text, anchor, full: false, trimmed: true }
}

/** Keep the selected passage's local window before spending budget on neighbors. */
export function buildTranslationContext(doc, blockId, selection, options = {}) {
  const block = findBlock(doc, blockId) ?? doc.blocks[0]
  const anchor = block.id
  const budget = integer(options.translationContextChars, 6000, 1000, 20000)
  const heading = nearestHeading(doc, anchor)
  const title = `选中内容所在段落（${bounded(blockRef(doc, block), 100)}）：\n`
  const selected = String(selection ?? '').trim()
  const anchorBudget = Math.min(Math.floor(budget * 0.7), budget - title.length)
  const local = bounded(block.text, anchorBudget, selected)
  let text = title + local
  if (heading && heading.id !== anchor) text += `\n所在小节：${bounded(heading.text, Math.min(160, budget - text.length - 10))}`
  const neighbors = []
  for (let distance = 1; distance <= 3; distance += 1) neighbors.push(doc.blocks[anchor - distance], doc.blocks[anchor + distance])
  const fitted = fitBlocks(doc, neighbors, Math.max(0, budget - text.length - 10), { anchor, maxBlockChars: Math.max(120, Math.floor(budget / 6)) })
  if (fitted.blocks.length) text += `\n附近上下文：\n${fitted.text}`
  return { text, block, selection: selected, heading: heading?.text ?? '', trimmed: local !== block.text || fitted.trimmed || text.includes(OMITTED) }
}

/** Pick the language instruction that best matches a free-form target setting. */
export function languageNameFor(code, fallback = '简体中文') {
  if (typeof code !== 'string' || code.trim() === '') return fallback
  return LANGUAGE_NAMES[code.trim()] ?? code.trim()
}

function historyTurns(history) {
  const turns = []
  let pending
  for (const entry of Array.isArray(history) ? history : []) {
    if (entry?.role === 'user') pending = undefined
    if (!entry || typeof entry.content !== 'string' || !entry.content.trim()) continue
    if (entry.role === 'user') pending = entry
    else if (entry.role === 'assistant' && pending) {
      turns.push([pending, entry])
      pending = undefined
    }
  }
  return turns.slice(-5)
}

/** Keep newest complete user/assistant turns, including their local citation metadata. */
export function sanitizeHistory(history, maxChars = 12000) {
  return formatHistory(historyTurns(history), maxChars)
}

function formatHistory(turns, maxChars) {
  const budget = integer(maxChars, 12000, 0, 12000)
  const format = entry => {
    const quote = typeof entry.quote === 'string' ? entry.quote : entry.quote?.text
    const page = entry.page ?? entry.quote?.page ?? entry.quote?.pdfPage
    const pdfPage = entry.pdfPage ?? entry.quote?.pdfPage ?? (typeof page === 'number' ? page : undefined)
    const blockId = entry.blockId ?? entry.quote?.blockId
    const crop = entry.crop ?? entry.quote?.crop
    let cropText = ''
    if (crop && typeof crop === 'object') {
      const { x, y, width, height } = Object.fromEntries(['x', 'y', 'width', 'height'].map(key => [key, Number(crop[key])]))
      if ([x, y, width, height].every(Number.isFinite) && x >= 0 && y >= 0 && x < 1 && y < 1 && width > 0 && height > 0) {
        const normalized = { x, y, width: Math.min(width, 1 - x), height: Math.min(height, 1 - y) }
        cropText = JSON.stringify(Object.fromEntries(Object.entries(normalized).map(([key, value]) => [key, Number(value.toFixed(6))])))
      }
    }
    const referenced = Array.isArray(entry.references)
      ? entry.references.map(item => bounded(typeof item === 'string' ? item : item?.name || item?.title || '', 120)).filter(Boolean).slice(0, 4)
      : []
    const label = typeof page === 'number' && Number.isFinite(page) && page >= 1
      ? `第 ${Math.floor(page)} 页` : typeof page === 'string' ? bounded(page, 100) : ''
    const metadata = [
      label ? `引用位置：${label}` : '',
      Number.isInteger(pdfPage) && pdfPage >= 1 ? `引用 PDF 页：pdfPage=${pdfPage}` : '',
      Number.isInteger(blockId) && blockId >= 0 ? `引用块：B${blockId}（blockId=${blockId}）` : '',
      cropText ? `引用框选（归一化坐标）：crop=${cropText}` : '',
      referenced.length ? `同时 @ 引用文档：${referenced.join('、')}（本轮未重新附上其正文）` : '',
      typeof quote === 'string' && quote.trim() ? `引用原文：${bounded(quote.trim(), 800)}` : '',
    ].filter(Boolean).join('\n')
    const role = entry.role === 'user' ? '用户' : '助手'
    return `${role}：${bounded(entry.content.trim(), Math.max(100, 3000 - metadata.length - role.length - 3))}${metadata ? `\n${metadata}` : ''}`
  }
  const selected = []
  let used = 0
  for (const pair of turns.toReversed()) {
    const turn = pair.map(format).join('\n\n')
    const length = turn.length + (selected.length ? 2 : 0)
    if (used + length > budget) break
    selected.unshift(turn)
    used += length
  }
  return selected.join('\n\n')
}

function baseName(value) {
  const text = String(value ?? '')
  const cut = Math.max(text.lastIndexOf('\\'), text.lastIndexOf('/'))
  return cut >= 0 ? text.slice(cut + 1) : text
}

/**
 * One compact card per @-referenced document: identity, bounded outline and a
 * few question-relevant snippets. The referenced book's prose is deliberately
 * not sent; the model retrieves it with the document tools when it needs it.
 */
function referenceCard(ref, question, maxChars) {
  const id = bounded(ref.id, 24)
  const doc = ref.doc
  const title = bounded(doc?.title || baseName(ref.path) || '文档', 160)
  if (ref.error) {
    return `## ${id} · 《${title}》\n状态：无法读取（${bounded(ref.error, 160)}）；不要引用这份文档的内容。`
  }
  if (!doc || !Array.isArray(doc.blocks) || doc.blocks.length === 0) {
    return `## ${id} · 《${title}》\n状态：没有可提取的正文（可能是扫描件）；不要猜测其内容。`
  }
  const chars = Number(doc.stats?.chars) || doc.blocks.reduce((sum, block) => sum + String(block.text ?? '').length, 0)
  const meta = `类型：${bounded(doc.kindLabel ?? doc.kind ?? '文档', 40)}；阅读单元 ${readingPageLimit(doc)} 个；约 ${chars} 字`
  const head = `## ${id} · 《${title}》\n${meta}\n结构概览：\n`
  const outline = bookMap(doc, { maxChars: Math.max(120, Math.floor(maxChars * 0.45)) })
  let card = head + outline
  const room = maxChars - card.length
  if (room >= 120 && question !== '') {
    const found = searchDocument(doc, question, { anchorId: 0, limit: 2 })
    const lines = []
    let used = 0
    for (const hit of found.hits) {
      if (hit.source !== 'body') continue
      if (used >= room - 40) break
      const text = bounded(hit.text, Math.min(420, room - used - 60), question)
      if (text === '') break
      const line = `- [${id}·B${hit.blockId}]（${bounded(hit.ref, 60)}）${text}`
      if (used + line.length > room - 20) break
      lines.push(line)
      used += line.length + 1
    }
    if (lines.length) card += `\n按问题检索到的片段（自动截取，非全文）：\n${lines.join('\n')}`
  }
  return bounded(card, maxChars)
}

/** Bounded-scan: keeps reference overhead small so it cannot crowd out the current document. */
export function buildReferencesContext(references, question, options = {}) {
  const list = Array.isArray(references) ? references.filter(ref => ref && typeof ref.id === 'string') : []
  if (list.length === 0) return { text: '', stats: { count: 0, chars: 0, excerpts: 0 } }
  const budget = integer(options.referenceContextChars, 6000, 1200, 24000)
  const perReference = Math.max(600, Math.floor(budget / list.length))
  const cards = []
  let used = 0
  let excerpts = 0
  for (const ref of list) {
    const room = Math.min(perReference, budget - used - (cards.length ? 2 : 0))
    if (room < 300) break
    const card = referenceCard(ref, question, room)
    cards.push(card)
    used += card.length + 2
    if (card.includes('检索到的片段')) excerpts += 1
  }
  const text = cards.join('\n\n')
  return { text, stats: { count: cards.length, chars: text.length, excerpts } }
}

function formatSelections(items, images) {
  if (!items.length) return ''
  const lines = items.map((item, index) => {
    const page = Number(item.pdfPage)
    const label = Number.isInteger(page) && page > 0 ? ` · 第 ${page} 页` : ''
    const text = String(item.text ?? '').trim()
    const attached = images?.some(image => image.quoteIndex === index)
    const content = text ? `<<<\n${text}\n>>>` : attached || images === undefined
      ? '（区域截图，见随附图片）' : '（截图未附上，内容不可见）'
    return `### 引用 ${index + 1}${label}\n${content}`
  })
  const title = items.length === 1 ? '用户框选的原文：' : `用户引用了多处原文（共 ${items.length} 处）：`
  return [title, ...lines].join('\n')
}

function imageList(images) {
  if (!images?.length) return ''
  return '# 页面图片（按附件顺序）\n' + images.map((image, index) => {
    const source = Number.isInteger(image.quoteIndex) ? `引用 ${image.quoteIndex + 1} 的区域截图` : '当前页'
    return `图片 ${index + 1} → ${source}（第 ${image.page} 页）`
  }).join('\n')
}

// Follow-up questions often have no searchable nouns. Reuse the last reader's
// topic and retrieve the source again, never an assistant answer as evidence.
function retrievalFocus(question, items, previous, anchorId) {
  const passages = items.map(item => ({ blockId: item.blockId, text: String(item.text ?? '').trim() }))
  if (passages.length === 1) passages[0].blockId ??= anchorId
  const terms = [question, ...passages.map(item => item.text.slice(0, 200))]
  if (!items.length && previous && question.length <= 100 &&
      /这|那|它|上面|刚才|继续|为什么|举例|怎么得|再讲|\b(it|this|that|they|why|continue|example)\b/i.test(question)) {
    const quote = typeof previous.quote === 'string' ? previous.quote : previous.quote?.text
    terms.push(previous.content.slice(0, 200), String(quote ?? '').slice(0, 200))
    passages.push({ blockId: previous.blockId ?? previous.quote?.blockId, text: quote })
  }
  return { query: terms.join('\n'), passages }
}

export function buildAskPrompt({ doc, mode, anchorId, question, selection, selections, history, references, brief, images, options = {} }) {
  const learning = mode !== 'reread'
  const items = (Array.isArray(selections) && selections.length > 0
    ? selections : [{ text: selection }])
    .filter(item => item && (String(item.text ?? '').trim() || item.crop != null))
    .slice(0, 8)
  const turns = historyTurns(history).filter(pair => !learning || pair.every(entry =>
    entry.mode !== 'reread' && !(Number.isInteger(entry.blockId) && entry.blockId > anchorId)))
  const transcript = formatHistory(turns, options.historyContextChars)
  const task = String(question).trim()
  const { query, passages } = retrievalFocus(task, items, transcript && turns.at(-1)?.[0], anchorId)
  const settings = { ...options, focusPassages: passages }
  const context = learning
    ? buildLearningContext(doc, anchorId, settings, query)
    : buildRereadContext(doc, anchorId, query, settings)
  const referenceContext = buildReferencesContext(references, query, options)
  const quote = formatSelections(items, images)
  const system = askSystem({ learning, references: Boolean(referenceContext.text), tools: options.adaptiveReading !== false })
  const data = materials([
    context.text,
    !learning && brief && `# 辅助概览（根据目录与章首页生成，仅定位）\n${bounded(brief, 4000)}`,
    referenceContext.text && `# 用户 @ 引用的其他文档（辅助资料）\n${referenceContext.text}`,
    transcript && `# 此前的对话（仅供理解追问）\n${transcript}`,
    quote,
    imageList(images),
  ])
  const prompt = `${data}\n\n# 用户的问题\n${task}`
  return {
    system, prompt,
    ahead: { anchor: context.anchor, ids: context.aheadIds ?? [], full: context.full ?? false },
    stats: {
      contextChars: context.text.length,
      trimmed: context.trimmed === true,
      full: context.full === true,
      historyChars: transcript.length,
      referenceChars: referenceContext.text.length,
      referenceCount: referenceContext.stats.count,
      selectionCount: items.length,
      selectionChars: quote.length,
      briefInjected: !learning && Boolean(brief),
      systemChars: system.length,
      promptChars: prompt.length,
    },
  }
}

export function buildTranslatePrompts({ doc, blockId, selection, targetLanguage, imagePage, options }) {
  const context = buildTranslationContext(doc, blockId, selection, options)
  const target = languageNameFor(targetLanguage)
  const system = TRANSLATOR
  const prompt = [
    materials([
      `# 文档\n${bounded(doc.title, 240)}（${doc.kindLabel ?? doc.kind}）`,
      `# 上下文（仅供消歧）\n${context.text}`,
      imagePage && `# 框选区域图片\n附件 1 来自第 ${imagePage} 页。`,
      context.selection && `# 选中内容（位于 ${blockRef(doc, context.block)}）\n${context.selection}`,
    ]),
    `目标语言：${JSON.stringify(target)}`,
    context.selection ? '只翻译选中内容。' : '只翻译附件 1 中的文字。',
  ].join('\n')
  return {
    system,
    prompt,
    context,
    stats: {
      contextChars: context.text.length,
      trimmed: context.trimmed === true,
      selectionChars: context.selection.length,
      systemChars: system.length,
      promptChars: prompt.length,
    },
  }
}

/** Apply the learning-mode marker, accepting it only for a real look-ahead block. */
export function acceptAheadMarker(markerText, ahead) {
  const match = /^\s*\[\[AHEAD:B?(\d+)\]\]\s*$/i.exec(markerText.trim())
  if (match === null) return undefined
  const id = Number(match[1])
  if (!Number.isInteger(id)) return undefined
  if (ahead === undefined || ahead.full) return undefined
  if (!ahead.ids.includes(id)) return undefined
  return id
}
