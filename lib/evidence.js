/**
 * Resolve a citation to source material, NOT verify its factual support.
 *
 * Accepted forms: [B0], ranges such as [B169–B175], [第 3 页], [第 2 张], and the
 * combined labels the reading tools and the model actually produce, e.g.
 * [第 2 页 · B28–B31], [B28–B31 · 第 2 页] or [R1·B28]. A leading R1…
 * reference id is stripped; the caller decides which document it names.
 * IDs are zero-based, physical PDF pages 1-based. Invalid/unavailable
 * references return null. Results contain at most 6 blocks, 6,000 total
 * block-text characters and a 2,400-character quote; truncation is explicit.
 * `textStatus: 'no-text'` means extracted text is unavailable, not that a page
 * is blank. A renderer may still preview pdfPage as an image.
 *
 * extraction drops empty PDF pages: use page.pdfPage, never page-array indices.
 * PDF blocks carry page-relative `rects` (0..1 viewport fractions); they are
 * forwarded on the preview blocks so a client can highlight the cited lines on
 * the rendered page instead of repeating the text. `documentId`/`canPreview`
 * name the cached document whose /page image shows the location. HTML
 * citations instead carry `previewKind: 'html'` plus the exact previewable
 * `htmlBlockIds` from the injected source anchors; the client opens the
 * sandboxed /preview and asks its bridge to highlight those blocks. No page
 * image is invented for HTML.
 * PDF labels are a fallback for older extracted PDFs. DOCX logical sections and
 * PPTX slide labels do not prove converted physical-page positions: those
 * references have pdfPage:null unless an explicit page.pdfPage exists.
 * `pageCount` must come from the actual preview renderer; it permits image-only
 * physical references and constrains every resolved physical page. No count is
 * inferred from doc.pages.length, stats.pages, or a largest extracted page.
 * Caller owns authorization, learning boundaries, image loading and navigation.
 */
const MAX_QUOTE = 2400
const MAX_BLOCKS = 6
const MAX_TEXT = 6000
const MAX_BLOCK_TEXT = 1200
const SCAN_PLACEHOLDER = '（此 PDF 没有可提取的文本层，可能是扫描件。请切换到“原貌”查看原文件。）'

const positive = n => Number.isSafeInteger(n) && n > 0
const clip = (text, size) => text.length <= size ? text : `${text.slice(0, Math.max(0, size - 1))}…`
const content = block => typeof block?.text === 'string' && block.text.trim() !== SCAN_PLACEHOLDER ? block.text.trim() : ''
const pageLabel = page => typeof page?.label === 'string' ? clip(page.label, 120) : ''
const PAGE_PART = /^第[ \t]*([1-9]\d*)[ \t]*(页|张)$/
const BLOCK_PART = /^B(0|[1-9]\d*)(?:[ \t]*[-–—−~～][ \t]*B?(0|[1-9]\d*))?$/

/**
 * Split a bracketed citation into an optional document reference id plus a page
 * and/or block selector. Several tool results and model answers join the page
 * and block with "·", so both parts are accepted in either order.
 */
function parseCitation(reference) {
  if (!reference.startsWith('[') || !reference.endsWith(']')) return null
  const inner = reference.slice(1, -1).trim()
  if (inner === '') return null
  const parts = inner.split(/[ \t]*[·.｜|][ \t]*/).map(part => part.trim()).filter(part => part !== '')
  if (parts.length === 0) return null
  let referenceId = null
  if (parts.length > 1 && /^R\d+$/i.test(parts[0])) {
    referenceId = parts.shift().toUpperCase()
    if (parts.length === 0) return null
  }
  const page = parts.map(part => PAGE_PART.exec(part)).find(match => match !== null) ?? null
  const block = parts.map(part => BLOCK_PART.exec(part)).find(match => match !== null) ?? null
  const consumed = Number(page !== null) + Number(block !== null)
  if (consumed === 0 || consumed !== parts.length) return null
  return {
    referenceId,
    page: page === null ? null : { number: Number(page[1]), unit: page[2] },
    block: block === null ? null : { start: Number(block[1]), end: block[2] === undefined ? Number(block[1]) : Number(block[2]) },
  }
}

function physicalPage(doc, page) {
  if (positive(page?.pdfPage)) return page.pdfPage
  if (doc.kind !== 'pdf') return null
  const match = /^第[ \t]*([1-9]\d*)[ \t]*页$/.exec(page?.label ?? '')
  const number = match ? Number(match[1]) : null
  return positive(number) ? number : null
}

/** Pure location resolver. A resolved location is not a verified claim. */
export function resolveEvidence(doc, reference, { pageCount } = {}) {
  if (!doc || !Array.isArray(doc.blocks) || !Array.isArray(doc.pages)
    || typeof reference !== 'string' || reference.length > 64) return null
  if (pageCount !== undefined && !positive(pageCount)) return null
  const parsed = parseCitation(reference.trim())
  if (parsed === null) return null
  const pagePart = parsed.page
  const blockPart = parsed.block
  if (pagePart !== null && !Number.isSafeInteger(pagePart.number)) return null
  if (blockPart !== null && (!Number.isSafeInteger(blockPart.start) || !Number.isSafeInteger(blockPart.end))) return null
  let selected, pdfPage = null, label, canonical
  const inRange = page => page === null || pageCount === undefined || page <= pageCount
  const idCounts = new Map()
  for (const block of doc.blocks) idCounts.set(block?.id, (idCounts.get(block?.id) ?? 0) + 1)
  const validBlock = block => Number.isSafeInteger(block?.id) && block.id >= 0
    && Number.isSafeInteger(block.page) && block.page >= 0 && block.page < doc.pages.length
    && idCounts.get(block.id) === 1

  if (blockPart !== null) {
    // A page next to the block range is a locator hint; the validated blocks
    // remain the source of truth so a mislabelled page cannot misplace them.
    const start = blockPart.start
    const end = blockPart.end
    if (end < start) return null
    selected = doc.blocks.filter(block => block?.id >= start && block?.id <= end)
      .sort((a, b) => a.id - b.id)
    // Validate the whole range without allocating or iterating over untrusted IDs.
    if (selected.length !== end - start + 1 || selected.some(block => !validBlock(block)
      || !inRange(physicalPage(doc, doc.pages[block.page])))) return null
    const page = doc.pages[selected[0].page]
    const lastPage = doc.pages[selected[selected.length - 1].page]
    pdfPage = physicalPage(doc, page)
    canonical = end === start ? `[B${start}]` : `[B${start}–B${end}]`
    const firstLabel = pageLabel(page) || '正文'
    const lastLabel = pageLabel(lastPage) || '正文'
    label = `${firstLabel}${firstLabel === lastLabel ? '' : ' – ' + lastLabel} · ${canonical.slice(1, -1)}`
  } else if (pagePart.unit === '张') {
    const number = pagePart.number
    const indices = doc.pages.map((page, index) => ({ page, index }))
      .filter(({ page }) => new RegExp(`^第[ \\t]*${number}[ \\t]*张$`).test(page?.label ?? ''))
    if (indices.length !== 1) return null
    pdfPage = physicalPage(doc, indices[0].page)
    if (!inRange(pdfPage)) return null
    selected = doc.blocks.filter(block => block?.page === indices[0].index && validBlock(block))
    canonical = `[第 ${number} 张]`
    label = `第 ${number} 张`
  } else {
    const number = pagePart.number
    const indices = doc.pages.map((page, index) => ({ page, index }))
      .filter(({ page }) => physicalPage(doc, page) === number)
    // A duplicate explicit mapping is ambiguous, not evidence for a first hit.
    if (indices.length > 1 || (pageCount === undefined && indices.length === 0)
      || (pageCount !== undefined && number > pageCount)) return null
    pdfPage = number
    selected = indices.length ? doc.blocks.filter(block => block?.page === indices[0].index && validBlock(block)) : []
    canonical = `[第 ${number} 页]`
    label = `第 ${number} 页`
  }

  const available = selected.filter(block => content(block))
  const blocks = []
  const htmlAnchors = new Set(doc.kind === 'html' && doc.canPreview === true && Array.isArray(doc.htmlAnchors)
    ? doc.htmlAnchors.map(anchor => anchor?.blockId).filter(id => Number.isSafeInteger(id) && id >= 0)
    : [])
  const htmlBlockIds = []
  let remaining = MAX_TEXT
  for (const block of available.slice(0, MAX_BLOCKS)) {
    const text = content(block)
    const excerpt = clip(text, Math.min(MAX_BLOCK_TEXT, remaining))
    const preview = { blockId: block.id, text: excerpt, truncated: excerpt !== text }
    // Page-relative rectangles (PDF extraction) let the client highlight the
    // cited lines on the page image instead of displaying the excerpt. Their
    // page label keeps a multi-page range from drawing later pages' rectangles
    // onto the first page's image.
    if (Array.isArray(block.rects) && block.rects.length > 0) {
      preview.rects = block.rects
      const page = physicalPage(doc, doc.pages[block.page])
      if (positive(page)) preview.pdfPage = page
    }
    blocks.push(preview)
    if (htmlAnchors.has(block.id)) htmlBlockIds.push(block.id)
    remaining -= excerpt.length
    if (remaining <= 0) break
  }
  const fullQuote = blocks.map(block => block.text).join('\n\n')
  const quote = clip(fullQuote, MAX_QUOTE)
  const documentId = typeof doc.id === 'string' && doc.id !== '' ? doc.id : undefined
  const htmlPreview = documentId !== undefined && htmlBlockIds.length > 0
  return {
    reference: canonical, referenceId: parsed.referenceId, label, pdfPage,
    blockId: blockPart !== null ? blockPart.start : blocks[0]?.blockId ?? null,
    quote, blocks,
    textStatus: available.length ? 'available' : 'no-text',
    truncated: available.length > blocks.length || blocks.some(block => block.truncated) || quote !== fullQuote,
    // The client can render pdfPage through /page for this cached document.
    documentId,
    canPreview: doc.canPreview === true && positive(pdfPage),
    documentKind: doc.kind,
    previewKind: htmlPreview ? 'html' : null,
    htmlBlockIds: htmlPreview ? htmlBlockIds : [],
  }
}
