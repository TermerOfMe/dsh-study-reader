/**
 * Safe same-machine preview for local HTML documents.
 *
 * The local file is untrusted input: it must never execute with the DSH origin.
 * The response is sandboxed without allow-same-origin, so even allowed inline
 * scripts run in an opaque origin and cannot read DSH, call its APIs with this
 * page's credentials, or touch the parent reader DOM. Network resource loading
 * is denied as well; the document's own inline CSS, data fonts/images and
 * scripts still work. The injected bridge only sends selection (including a
 * text anchor for highlights), scroll, keyboard shortcut and a few navigation
 * messages to the parent; it never exposes parent capabilities to the
 * document. The parent can ask it to paint registered CSS text highlights and
 * to reveal saved excerpts. Inline scripts share this
 * realm, so the bridge's random capability identifies a frame instance and is
 * not a security boundary against a deliberately malicious document.
 */

export const HTML_PREVIEW_CHANNEL = 'study-reader-html-v1'

export const HTML_PREVIEW_CSP = [
  'sandbox allow-scripts',
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "img-src data: blob:",
  "font-src data:",
  "media-src data: blob:",
  "connect-src 'none'",
  "frame-src 'none'",
  "object-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
].join('; ')

/**
 * Decide whether a keydown inside the opaque iframe should be handled by the
 * reader. Kept standalone so the exact same policy can be serialized into the
 * injected bridge and tested without a browser. The bridge must never trust
 * synthetic KeyboardEvents created by the document's own scripts.
 */
export function htmlFrameShortcut(event, immersive = false) {
  if (!event || event.isTrusted !== true || event.defaultPrevented || event.isComposing || event.keyCode === 229) return null
  const target = event.target
  if (target && typeof target.closest === 'function' &&
      target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"]')) return null
  const literal = String(event.key || '').toLowerCase()
  if (event.ctrlKey || event.metaKey) {
    if (event.altKey || event.shiftKey) return null
    return literal === 'f' ? 'command' : null
  }
  if (event.altKey) {
    if (event.shiftKey) return null
    return literal === 'arrowleft' || literal === 'arrowright' || literal === 'a' || literal === 'd' ? 'command' : null
  }
  if (literal === '·' || literal === '`' || literal === '~' || event.code === 'Backquote') return 'command'
  if (event.shiftKey) return null
  if (immersive === true && literal === 'p') return 'command'
  if (literal === 'arrowup' || literal === 'arrowdown' || literal === 'w' || literal === 's') return 'scroll'
  if (literal === 'escape' || literal === 'f' || literal === 'o' || literal === 'q' || literal === 'x' ||
      literal === 'c' || literal === 't' || literal === 'e' || literal === 'r' || literal === 'z') return 'command'
  return null
}

export const HTML_BRIDGE_SCRIPT = String.raw`<script data-study-reader-bridge>
(function () {
  'use strict';
  var channel = ${JSON.stringify(HTML_PREVIEW_CHANNEL)};
  var frameShortcut = ${htmlFrameShortcut.toString()};
  var capability = '';
  var immersiveMode = false;
  try {
    var random = new Uint32Array(4);
    crypto.getRandomValues(random);
    for (var r = 0; r < random.length; r++) capability += ('00000000' + random[r].toString(16)).slice(-8);
  } catch (_) {
    capability = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2) + '-' + Math.random().toString(36).slice(2);
  }
  function post(type, payload) {
    try {
      var message = { channel: channel, type: type, capability: capability };
      if (payload) for (var key in payload) if (Object.prototype.hasOwnProperty.call(payload, key)) message[key] = payload[key];
      window.parent.postMessage(message, '*');
    } catch (_) {}
  }
  function hostFor(node) {
    var element = node && (node.nodeType === 1 ? node : node.parentElement);
    return element && element.closest ? element.closest('[data-dsr-block-id]') : null;
  }
  function blockIdFor(node) {
    var host = hostFor(node);
    if (!host) return null;
    var id = Number(host.getAttribute('data-dsr-block-id'));
    return Number.isInteger(id) && id >= 0 ? id : null;
  }
  function cleanSelection(value) {
    return String(value || '').replace(/\u200b/g, '').replace(/\u2060/g, '').replace(/\u00a0/g, ' ').trim();
  }
  function blockHost(value) {
    var id = Number(value);
    if (!Number.isInteger(id) || id < 0) return null;
    return document.querySelector('[data-dsr-block-id="' + id + '"]');
  }
  function partialText(host, node, offset) {
    try {
      var boundary = document.createRange();
      boundary.setStart(host, 0);
      boundary.setEnd(node, offset);
      return boundary.toString().length;
    } catch (_) { return null; }
  }
  function hostTextLength(host) {
    var walker = document.createTreeWalker(host, 4, null);
    var total = 0;
    var node;
    while ((node = walker.nextNode())) total += node.nodeValue ? node.nodeValue.length : 0;
    return total;
  }
  // A selection anchor is relative to text, never pixels. Range.toString()
  // concatenates exactly the text nodes the rebuilt Range will cover, so its
  // UTF-16 length is stable across responsive reflow and window resizes. When
  // selection drags into the margins (or Ctrl+A starts at the document root),
  // clamp that boundary to the first/last anchored host the Range intersects;
  // the visible selected text is unchanged and its highlight stays located.
  function anchorForRange(range) {
    var startHost = hostFor(range.startContainer);
    var endHost = hostFor(range.endContainer);
    var startOffset = startHost ? partialText(startHost, range.startContainer, range.startOffset) : null;
    var endOffset = endHost ? partialText(endHost, range.endContainer, range.endOffset) : null;
    if (!startHost || !endHost) {
      var intersecting = [];
      var allHosts = document.querySelectorAll('[data-dsr-block-id]');
      for (var hostIndex = 0; hostIndex < allHosts.length; hostIndex++) {
        if (range.intersectsNode && range.intersectsNode(allHosts[hostIndex])) intersecting.push(allHosts[hostIndex]);
      }
      if (!startHost && intersecting.length) {
        startHost = intersecting[0];
        startOffset = 0;
      }
      if (!endHost && intersecting.length) {
        endHost = intersecting[intersecting.length - 1];
        endOffset = hostTextLength(endHost);
      }
    }
    if (!startHost || !endHost || startOffset === null || endOffset === null) return null;
    if (startHost !== endHost && !(startHost.compareDocumentPosition(endHost) & 4)) return null;
    var startId = Number(startHost.getAttribute('data-dsr-block-id'));
    var endId = Number(endHost.getAttribute('data-dsr-block-id'));
    if (!Number.isInteger(startId) || startId < 0 || !Number.isInteger(endId) || endId < 0) return null;
    if (startId === endId ? endOffset <= startOffset : endId < startId) return null;
    return {
      start: { blockId: startId, offset: startOffset },
      end: { blockId: endId, offset: endOffset }
    };
  }
  function pointAtTextOffset(host, offset) {
    if (!Number.isInteger(offset) || offset < 0) return null;
    var walker = document.createTreeWalker(host, 4, null);
    var total = 0;
    var node;
    while ((node = walker.nextNode())) {
      var length = node.nodeValue ? node.nodeValue.length : 0;
      if (length === 0) continue;
      if (offset <= total + length) return { node: node, offset: offset - total };
      total += length;
    }
    return null;
  }
  function rangeFromAnchor(anchor) {
    if (!anchor || typeof anchor !== 'object' || !anchor.start || !anchor.end) return null;
    var startHost = blockHost(anchor.start.blockId);
    var endHost = blockHost(anchor.end.blockId);
    if (!startHost || !endHost) return null;
    if (startHost !== endHost && !(startHost.compareDocumentPosition(endHost) & 4)) return null;
    var start = pointAtTextOffset(startHost, Number(anchor.start.offset));
    var end = pointAtTextOffset(endHost, Number(anchor.end.offset));
    if (!start || !end) return null;
    try {
      var range = document.createRange();
      range.setStart(start.node, start.offset);
      range.setEnd(end.node, end.offset);
      return range.collapsed ? null : range;
    } catch (_) { return null; }
  }
  var highlightStyleAdded = false;
  function ensureHighlightStyle() {
    if (highlightStyleAdded) return;
    highlightStyleAdded = true;
    try {
      var style = document.createElement('style');
      style.setAttribute('data-study-reader-highlights', '');
      style.textContent =
        '::highlight(study-reader-annotations){background-color:rgba(59,130,246,.28);text-decoration:underline;text-decoration-color:rgba(37,99,235,.75)}' +
        '::highlight(study-reader-evidence){background-color:rgba(250,204,21,.55);text-decoration:underline;text-decoration-color:rgba(202,138,4,.9)}' +
        '::highlight(study-reader-reveal){background-color:rgba(43,157,233,.38)}';
      (document.head || document.documentElement).appendChild(style);
    } catch (_) {}
  }
  function setHighlight(name, ranges) {
    if (!window.CSS || !window.CSS.highlights || typeof window.Highlight !== 'function') return false;
    try {
      window.CSS.highlights.delete(name);
      if (!ranges.length) return true;
      ensureHighlightStyle();
      window.CSS.highlights.set(name, new window.Highlight(...ranges));
      return true;
    } catch (_) { return false; }
  }
  function applyAnnotations(items) {
    var ranges = [];
    for (var index = 0; index < (Array.isArray(items) ? items.length : 0); index++) {
      var item = items[index];
      var range = rangeFromAnchor(item && item.anchor);
      if (range) ranges.push(range);
    }
    setHighlight('study-reader-annotations', ranges);
    applyRegionMarks(items);
  }
  function scrollRangeIntoView(range) {
    if (!range || typeof range.getBoundingClientRect !== 'function') return;
    var rect = range.getBoundingClientRect();
    if (!rect || (!rect.height && !rect.top)) return;
    var margin = Math.min(120, window.innerHeight * 0.2);
    window.scrollTo(0, Math.max(0, window.scrollY + rect.top - margin));
  }
  var revealTimer = 0;
  function revealRange(range) {
    if (!range) return false;
    scrollRangeIntoView(range);
    setHighlight('study-reader-reveal', [range]);
    clearTimeout(revealTimer);
    revealTimer = setTimeout(function () { setHighlight('study-reader-reveal', []); }, 1800);
    return true;
  }
  function applyEvidence(blockIds, focusBlockId) {
    var ranges = [];
    var focusRange = null;
    for (var index = 0; index < (Array.isArray(blockIds) ? blockIds.length : 0); index++) {
      var host = blockHost(blockIds[index]);
      if (!host) continue;
      try {
        var range = document.createRange();
        range.selectNodeContents(host);
        if (!range.collapsed) {
          ranges.push(range);
          if (focusRange === null && Number(blockIds[index]) === Number(focusBlockId)) focusRange = range;
        }
      } catch (_) {}
    }
    var focusHost = blockHost(focusBlockId || (Array.isArray(blockIds) ? blockIds[0] : null));
    setHighlight('study-reader-evidence', ranges);
    // Prefer the citation's first block for scrolling, even when it lacks an
    // anchor and only later blocks can be painted.
    if (focusRange) scrollRangeIntoView(focusRange);
    else if (focusHost && focusHost.scrollIntoView) focusHost.scrollIntoView({ block: 'center', behavior: 'auto' });
    else if (ranges.length) scrollRangeIntoView(ranges[0]);
  }
  var selectionTimer = 0;
  var activeRegion = null;
  var regionDrag = null;
  var regionLayerNode = null;
  var regionDraftNode = null;
  var regionNodes = [];
  var revealedRegion = null;
  var revealedRegionNode = null;
  var revealedRegionTimer = 0;

  function editableTarget(target) {
    return !!(target && target.closest &&
      target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"]'));
  }
  function regionScrollSize() {
    var root = document.documentElement;
    var body = document.body;
    return {
      width: Math.max(1, Number(window.innerWidth) || 0, root && root.scrollWidth || 0, body && body.scrollWidth || 0),
      height: Math.max(1, Number(window.innerHeight) || 0, root && root.scrollHeight || 0, body && body.scrollHeight || 0)
    };
  }
  function cleanRegion(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    var x = Number(value.x), y = Number(value.y), width = Number(value.width), height = Number(value.height);
    if (!isFinite(x) || !isFinite(y) || !isFinite(width) || !isFinite(height)) return null;
    if (x < 0 || y < 0 || width <= 0 || height <= 0 || x + width > 1.000001 || y + height > 1.000001) return null;
    var round = function (number) { return Math.round(Math.min(1, Math.max(0, number)) * 1e6) / 1e6; };
    var floor = function (number) { return Math.floor(Math.min(1, Math.max(0, number)) * 1e6) / 1e6; };
    var nx = round(x), ny = round(y), nw = round(width), nh = round(height);
    if (nx + nw > 1) nw = floor(1 - nx);
    if (ny + nh > 1) nh = floor(1 - ny);
    var clean = { x: nx, y: ny, width: nw, height: nh };
    return clean.width > 0 && clean.height > 0 && clean.x + clean.width <= 1 && clean.y + clean.height <= 1
      ? clean : null;
  }
  function regionViewport(region) {
    var size = regionScrollSize();
    return {
      left: region.x * size.width - (Number(window.scrollX) || 0),
      top: region.y * size.height - (Number(window.scrollY) || 0),
      width: region.width * size.width,
      height: region.height * size.height
    };
  }
  function detachNode(node) {
    if (!node) return;
    try {
      if (node.parentNode && typeof node.parentNode.removeChild === 'function') node.parentNode.removeChild(node);
      else if (typeof node.remove === 'function') node.remove();
    } catch (_) {}
  }
  function ensureRegionLayer() {
    if (regionLayerNode) return regionLayerNode;
    var layer = document.createElement('div');
    layer.setAttribute('data-study-reader-region-layer', '');
    layer.style.cssText =
      'position:fixed !important;left:0 !important;top:0 !important;width:100vw !important;height:100vh !important;' +
      'overflow:hidden !important;z-index:2147483000 !important;pointer-events:none !important;display:block !important;' +
      'visibility:visible !important;opacity:1 !important;margin:0 !important;padding:0 !important;border:0 !important;' +
      'background:transparent !important;transform:none !important;filter:none !important;mix-blend-mode:normal !important;';
    (document.documentElement || document.body).appendChild(layer);
    regionLayerNode = layer;
    return layer;
  }
  function styleRegionNode(node, region, reveal) {
    var box = regionViewport(region);
    node.style.cssText =
      'position:absolute !important;box-sizing:border-box !important;display:block !important;' +
      'visibility:visible !important;opacity:1 !important;pointer-events:none !important;margin:0 !important;padding:0 !important;' +
      'border-radius:4px !important;transform:none !important;filter:none !important;mix-blend-mode:normal !important;' +
      'left:' + box.left.toFixed(2) + 'px !important;top:' + box.top.toFixed(2) + 'px !important;' +
      'width:' + Math.max(1, box.width).toFixed(2) + 'px !important;height:' + Math.max(1, box.height).toFixed(2) + 'px !important;' +
      (reveal
        ? 'background-color:rgba(43,157,233,.36) !important;border:2px solid rgba(43,157,233,.9) !important;'
        : 'background-color:rgba(59,130,246,.22) !important;border:1.5px solid rgba(37,99,235,.62) !important;');
  }
  function layoutRegionNodes() {
    for (var index = 0; index < regionNodes.length; index++) {
      styleRegionNode(regionNodes[index].node, regionNodes[index].region, false);
    }
    if (revealedRegionNode && revealedRegion) styleRegionNode(revealedRegionNode, revealedRegion, true);
  }
  function applyRegionMarks(items) {
    var next = [];
    for (var index = 0; index < (Array.isArray(items) ? items.length : 0); index++) {
      var region = cleanRegion(items[index] && items[index].region);
      if (region) next.push({ id: items[index].id, region: region });
    }
    if (next.length === 0 && !regionLayerNode) {
      regionNodes = [];
      return;
    }
    ensureRegionLayer();
    for (var oldIndex = 0; oldIndex < regionNodes.length; oldIndex++) detachNode(regionNodes[oldIndex].node);
    regionNodes = [];
    for (var nextIndex = 0; nextIndex < next.length; nextIndex++) {
      var node = document.createElement('div');
      node.setAttribute('data-study-reader-region', 'annotation');
      if (next[nextIndex].id) node.setAttribute('data-study-reader-region-id', String(next[nextIndex].id));
      ensureRegionLayer().appendChild(node);
      regionNodes.push({ node: node, region: next[nextIndex].region });
    }
    layoutRegionNodes();
  }
  function revealRegion(value) {
    var region = cleanRegion(value);
    if (!region) return false;
    var box = regionViewport(region);
    var margin = Math.min(120, Math.max(0, Number(window.innerHeight) || 0) * 0.2);
    window.scrollTo(0, Math.max(0, (Number(window.scrollY) || 0) + box.top - margin));
    ensureRegionLayer();
    detachNode(revealedRegionNode);
    revealedRegionNode = document.createElement('div');
    revealedRegionNode.setAttribute('data-study-reader-region', 'reveal');
    ensureRegionLayer().appendChild(revealedRegionNode);
    revealedRegion = region;
    styleRegionNode(revealedRegionNode, region, true);
    clearTimeout(revealedRegionTimer);
    revealedRegionTimer = setTimeout(function () {
      detachNode(revealedRegionNode);
      revealedRegionNode = null;
      revealedRegion = null;
    }, 1800);
    return true;
  }
  function overlapBox(left, right) {
    var width = Math.max(0, Math.min(left.left + left.width, right.left + right.width) - Math.max(left.left, right.left));
    var height = Math.max(0, Math.min(left.top + left.height, right.top + right.height) - Math.max(left.top, right.top));
    return width * height;
  }
  function regionTextForRect(box, blockId) {
    var hosts = document.querySelectorAll('[data-dsr-block-id]');
    var pieces = [];
    for (var index = 0; index < hosts.length; index++) {
      var host = hosts[index];
      var number = Number(host.getAttribute('data-dsr-block-id'));
      if (blockId !== null && number !== blockId) continue;
      var hostRect = host.getBoundingClientRect ? host.getBoundingClientRect() : null;
      if (hostRect && !overlapBox(hostRect, box)) continue;
      var walker = document.createTreeWalker(host, 4, null);
      var parts = [];
      var node;
      while ((node = walker.nextNode())) {
        var text = node.nodeValue ? String(node.nodeValue) : '';
        if (!text.trim()) continue;
        var hit = false;
        try {
          var range = document.createRange();
          range.selectNodeContents(node);
          var rects = typeof range.getClientRects === 'function' ? range.getClientRects() : [range.getBoundingClientRect()];
          for (var rectIndex = 0; rectIndex < rects.length; rectIndex++) {
            if (rects[rectIndex].width > 0 && rects[rectIndex].height > 0 && overlapBox(rects[rectIndex], box) > 0) {
              hit = true;
              break;
            }
          }
        } catch (_) { hit = false; }
        if (hit) parts.push(text);
      }
      var piece = cleanSelection(parts.join(' '));
      if (piece) pieces.push(piece);
    }
    return pieces.join('\n');
  }
  function blockIdForRegionRect(box) {
    var hosts = document.querySelectorAll('[data-dsr-block-id]');
    for (var index = 0; index < hosts.length; index++) {
      var host = hosts[index];
      var rect = host.getBoundingClientRect ? host.getBoundingClientRect() : null;
      if (rect && overlapBox(rect, box) > 0) return blockIdFor(host);
    }
    return null;
  }
  // Ctrl/⌘ selections are visual regions. Keep their text for questions where
  // it helps, but save a real raster snapshot so Z shows the same picture the
  // reader selected. The snapshot is rendered inside the opaque sandbox by
  // serializing the page into SVG foreignObject; the parent only ever receives
  // the validated PNG/JPEG bytes in a data URL.
  //
  // The SVG must keep the iframe's original viewport width. A narrow
  // foreignObject makes responsive pages reflow into their mobile layout, so
  // the serialized paragraph ends up at different coordinates than the region
  // the reader dragged. Render one viewport at its real size, then crop that
  // picture (translated by the current scroll position) to the selected box.
  var REGION_IMAGE_MAX_CHARS = 2000000;
  var REGION_IMAGE_MAX_SIDE = 4096;
  function regionCaptureScale(width, height) {
    var ratio = Number(window.devicePixelRatio) || 1;
    var scale = Math.min(3, Math.max(2, ratio));
    var longest = Math.max(width, height);
    if (longest > 0) scale = Math.min(scale, REGION_IMAGE_MAX_SIDE / longest);
    return Math.max(0.01, scale);
  }
  function regionCaptureSize(width, height) {
    var scale = regionCaptureScale(width, height);
    return {
      width: Math.max(1, Math.min(REGION_IMAGE_MAX_SIDE, Math.round(width * scale))),
      height: Math.max(1, Math.min(REGION_IMAGE_MAX_SIDE, Math.round(height * scale)))
    };
  }
  function regionBackgroundColor() {
    try {
      var root = getComputedStyle(document.documentElement);
      var body = document.body ? getComputedStyle(document.body) : null;
      var candidates = [body && body.backgroundColor, root && root.backgroundColor];
      for (var index = 0; index < candidates.length; index++) {
        var value = String(candidates[index] || '');
        if (value !== '' && value !== 'transparent' && !/^rgba\([^)]*,0(?:\.0+)?\)$/.test(value)) return value;
      }
    } catch (_) {}
    return '#ffffff';
  }
  function regionStyleNodesForCapture() {
    var styles = document.querySelectorAll('style');
    var markup = '';
    for (var index = 0; index < styles.length; index++) {
      var node = styles[index];
      if (node.hasAttribute && (node.hasAttribute('data-study-reader-highlights') || node.hasAttribute('data-study-reader-region-style'))) continue;
      try { markup += xmlSerialized(node.cloneNode(true)); } catch (_) {}
    }
    return markup;
  }
  function xmlSerialized(node) {
    return new XMLSerializer().serializeToString(node);
  }
  function regionCaptureBodyClone() {
    var clone = document.body.cloneNode(true);
    if (!clone || typeof clone.querySelectorAll !== 'function') return clone;
    // A position:sticky bar is pinned in the live viewport, but the static SVG
    // clone has no scroll position to pin it against. Replace visible sticky
    // and fixed elements with a clone at the box they really occupied on
    // screen. Sticky elements keep a hidden placeholder so their original flow
    // space (and everything below them) stays put. Work backwards so a sticky
    // ancestor copies the already-pinned children of a nested fixed element.
    try {
      var sourceElements = document.body.querySelectorAll('*');
      var cloneElements = clone.querySelectorAll('*');
      if (sourceElements.length === cloneElements.length && typeof getComputedStyle === 'function') {
        for (var index = sourceElements.length - 1; index >= 0; index--) {
          var source = sourceElements[index];
          var target = cloneElements[index];
          var position = '';
          try { position = getComputedStyle(source).position; } catch (_) { continue; }
          if (position !== 'sticky' && position !== 'fixed') continue;
          var rect = source.getBoundingClientRect ? source.getBoundingClientRect() : null;
          if (!rect || !(rect.width > 0) || !(rect.height > 0)) continue;
          if (rect.bottom <= 0 || rect.top >= (Number(window.innerHeight) || 0) ||
              rect.right <= 0 || rect.left >= (Number(window.innerWidth) || 0)) continue;
          var parent = target.parentNode;
          if (!parent) continue;
          var pinned = target.cloneNode(true);
          pinned.style.setProperty('position', 'fixed', 'important');
          pinned.style.setProperty('left', (rect.left + (Number(window.scrollX) || 0)) + 'px', 'important');
          pinned.style.setProperty('top', (rect.top + (Number(window.scrollY) || 0)) + 'px', 'important');
          pinned.style.setProperty('right', 'auto', 'important');
          pinned.style.setProperty('bottom', 'auto', 'important');
          pinned.style.setProperty('width', rect.width + 'px', 'important');
          pinned.style.setProperty('height', rect.height + 'px', 'important');
          pinned.style.setProperty('margin', '0', 'important');
          pinned.style.setProperty('box-sizing', 'border-box', 'important');
          if (position === 'sticky') {
            target.style.setProperty('visibility', 'hidden', 'important');
            parent.insertBefore(pinned, target.nextSibling);
          } else {
            parent.replaceChild(pinned, target);
          }
        }
      }
    } catch (_) {}
    var ignored = clone.querySelectorAll('script,[data-study-reader-region-layer],[data-study-reader-highlights]');
    for (var index = 0; index < ignored.length; index++) detachNode(ignored[index]);
    return clone;
  }
  function captureRegionImage(box) {
    return new Promise(function (resolve, reject) {
      try {
        if (typeof XMLSerializer !== 'function' || typeof Image !== 'function' || !document.body) {
          reject(new Error('region capture unavailable'));
          return;
        }
        var width = Math.max(1, Math.round(Number(box.width) || 0));
        var height = Math.max(1, Math.round(Number(box.height) || 0));
        var left = Math.max(0, Math.round(Number(box.left) || 0));
        var top = Math.max(0, Math.round(Number(box.top) || 0));
        var scrollLeft = Math.max(0, Number(window.scrollX) || 0);
        var scrollTop = Math.max(0, Number(window.scrollY) || 0);
        // Keep the dimensions that controlled the responsive layout in the live
        // frame. The scrollbar-free clone still needs the original content
        // width (clientWidth), otherwise its text wraps 15px wider than what
        // the reader saw and every line below can drift horizontally.
        var viewportWidth = Math.max(1, Math.round(Number(window.innerWidth) || 0) || width);
        var viewportHeight = Math.max(1, Math.round(Number(window.innerHeight) || 0) || height);
        var contentWidth = Math.max(1, Math.round(Number(document.documentElement.clientWidth) || 0) || viewportWidth);
        if (left + width > viewportWidth) width = Math.max(1, viewportWidth - left);
        if (top + height > viewportHeight) height = Math.max(1, viewportHeight - top);
        var output = regionCaptureSize(width, height);
        var styles = regionStyleNodesForCapture();
        var bodyClone = regionCaptureBodyClone();
        var background = regionBackgroundColor();
        var page = '<div style="width:' + contentWidth + 'px;transform:translate(-' + scrollLeft + 'px,-' +
          scrollTop + 'px)">' + styles + xmlSerialized(bodyClone) + '</div>';
        var root = '<div xmlns="http://www.w3.org/1999/xhtml" style="width:' + contentWidth +
          'px;background-color:' + background + '">' + page + '</div>';
        var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + viewportWidth + '" height="' +
          viewportHeight + '" viewBox="0 0 ' + viewportWidth + ' ' + viewportHeight +
          '"><foreignObject x="0" y="0" width="' + viewportWidth + '" height="' + viewportHeight + '">' +
          root + '</foreignObject></svg>';
        var image = new Image();
        image.onload = function () {
          try {
            var canvas = document.createElement('canvas');
            canvas.width = output.width;
            canvas.height = output.height;
            var context = canvas.getContext('2d');
            if (!context) throw new Error('region canvas unavailable');
            context.fillStyle = background;
            context.fillRect(0, 0, output.width, output.height);
            // drawImage rasterizes the SVG at its destination pixel size, so
            // this crop stays sharp while the region is enlarged in the card.
            context.drawImage(image, left, top, width, height, 0, 0, output.width, output.height);
            var data = canvas.toDataURL('image/png');
            if (data.length > REGION_IMAGE_MAX_CHARS) data = canvas.toDataURL('image/jpeg', 0.9);
            if (data.length > REGION_IMAGE_MAX_CHARS) throw new Error('region image too large');
            if (!/^data:image\/(?:png|jpeg);base64,/.test(data)) throw new Error('region image format unavailable');
            resolve({ image: data, width: output.width, height: output.height });
          } catch (error) { reject(error); }
        };
        image.onerror = function () { reject(new Error('region snapshot failed')); };
        image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      } catch (error) { reject(error); }
    });
  }
  function regionBoxForPoints(clientX, clientY) {
    var viewportWidth = Number(window.innerWidth) || 0;
    var viewportHeight = Number(window.innerHeight) || 0;
    var left = Math.min(Math.max(0, Math.min(dragStartX(), clientX)), viewportWidth);
    var right = Math.min(Math.max(0, Math.max(dragStartX(), clientX)), viewportWidth);
    var top = Math.min(Math.max(0, Math.min(dragStartY(), clientY)), viewportHeight);
    var bottom = Math.min(Math.max(0, Math.max(dragStartY(), clientY)), viewportHeight);
    return { left: left, top: top, width: right - left, height: bottom - top, right: right, bottom: bottom };
  }
  function dragStartX() { return regionDrag ? regionDrag.startX : 0; }
  function dragStartY() { return regionDrag ? regionDrag.startY : 0; }
  function styleRegionDraft(box) {
    ensureRegionLayer();
    if (!regionDraftNode) {
      regionDraftNode = document.createElement('div');
      regionDraftNode.setAttribute('data-study-reader-region', 'draft');
      ensureRegionLayer().appendChild(regionDraftNode);
    }
    regionDraftNode.style.cssText =
      'position:absolute !important;box-sizing:border-box !important;display:block !important;visibility:visible !important;' +
      'pointer-events:none !important;margin:0 !important;padding:0 !important;border-radius:2px !important;' +
      'background-color:rgba(37,99,235,.13) !important;border:1.5px solid rgba(37,99,235,.9) !important;' +
      'left:' + box.left.toFixed(2) + 'px !important;top:' + box.top.toFixed(2) + 'px !important;' +
      'width:' + box.width.toFixed(2) + 'px !important;height:' + box.height.toFixed(2) + 'px !important;';
  }
  function removeRegionDraft() {
    detachNode(regionDraftNode);
    regionDraftNode = null;
  }
  function cancelRegionDrag() {
    regionDrag = null;
    removeRegionDraft();
  }
  function dropActiveRegion(notify) {
    if (!activeRegion) return;
    activeRegion = null;
    if (notify) post('selection', { selection: null });
  }
  function regionPointerDown(event) {
    if (event.button !== 0 || (!event.ctrlKey && !event.metaKey)) {
      dropActiveRegion(true);
      return;
    }
    if (editableTarget(event.target)) return;
    event.preventDefault();
    if (typeof event.stopPropagation === 'function') event.stopPropagation();
    clearTimeout(selectionTimer);
    activeRegion = null;
    regionDrag = { startX: Number(event.clientX) || 0, startY: Number(event.clientY) || 0,
      pointerId: event.pointerId, moved: false };
    try { var selection = window.getSelection(); if (selection) selection.removeAllRanges(); } catch (_) {}
    styleRegionDraft(regionBoxForPoints(Number(event.clientX) || 0, Number(event.clientY) || 0));
    try {
      if (event.target && typeof event.target.setPointerCapture === 'function' && event.pointerId !== undefined) {
        event.target.setPointerCapture(event.pointerId);
      }
    } catch (_) {}
  }
  function regionPointerMove(event) {
    if (!regionDrag) return;
    if (event.pointerId !== undefined && regionDrag.pointerId !== undefined && event.pointerId !== regionDrag.pointerId) return;
    if (typeof event.preventDefault === 'function') event.preventDefault();
    var box = regionBoxForPoints(Number(event.clientX) || 0, Number(event.clientY) || 0);
    if (box.width > 4 || box.height > 4) regionDrag.moved = true;
    styleRegionDraft(box);
  }
  function regionPointerUp(event) {
    if (!regionDrag) return;
    if (event.pointerId !== undefined && regionDrag.pointerId !== undefined && event.pointerId !== regionDrag.pointerId) return;
    var current = regionDrag;
    var box = regionBoxForPoints(Number(event.clientX) || 0, Number(event.clientY) || 0);
    regionDrag = null;
    removeRegionDraft();
    try {
      if (event.target && typeof event.target.releasePointerCapture === 'function' && event.pointerId !== undefined) {
        event.target.releasePointerCapture(event.pointerId);
      }
    } catch (_) {}
    if (!current.moved) {
      post('selection', { selection: null });
      return;
    }
    if (typeof event.preventDefault === 'function') event.preventDefault();
    if (box.width < 8 || box.height < 8) {
      post('selection', { selection: null });
      return;
    }
    var size = regionScrollSize();
    var region = cleanRegion({
      x: (box.left + (Number(window.scrollX) || 0)) / size.width,
      y: (box.top + (Number(window.scrollY) || 0)) / size.height,
      width: box.width / size.width,
      height: box.height / size.height
    });
    if (!region) {
      post('selection', { selection: null });
      return;
    }
    var blockId = blockIdForRegionRect(box);
    var rawText = regionTextForRect(box, null);
    var regionSelection = {
      text: rawText.slice(0, 4000),
      truncated: rawText.length > 4000,
      blockId: blockId,
      region: region,
      rect: { top: box.top, left: box.left, width: box.width, height: box.height, bottom: box.bottom },
      source: 'html',
      image: null, imageWidth: null, imageHeight: null, imagePending: true, imageError: false
    };
    activeRegion = regionSelection;
    post('selection', { selection: regionSelection });
    captureRegionImage(box).then(function (shot) {
      if (activeRegion !== regionSelection) return;
      regionSelection.image = shot.image;
      regionSelection.imageWidth = shot.width;
      regionSelection.imageHeight = shot.height;
      regionSelection.imagePending = false;
      post('selection', { selection: regionSelection });
    }, function () {
      if (activeRegion !== regionSelection) return;
      regionSelection.image = null;
      regionSelection.imageWidth = null;
      regionSelection.imageHeight = null;
      regionSelection.imagePending = false;
      regionSelection.imageError = true;
      post('selection', { selection: regionSelection });
    });
  }
  function regionPointerCancel(event) {
    if (!regionDrag) return;
    cancelRegionDrag();
    post('selection', { selection: null });
  }
  document.addEventListener('pointerdown', regionPointerDown, true);
  document.addEventListener('pointermove', regionPointerMove, true);
  document.addEventListener('pointerup', regionPointerUp, true);
  document.addEventListener('pointercancel', regionPointerCancel, true);
  function sendSelection(delay) {
    clearTimeout(selectionTimer);
    selectionTimer = setTimeout(function () {
      if (regionDrag) return;
      if (activeRegion) {
        post('selection', { selection: activeRegion });
        return;
      }
      var selection;
      try { selection = window.getSelection(); } catch (_) { return; }
      if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
        post('selection', { selection: null });
        return;
      }
      var text = cleanSelection(selection.toString());
      if (text.length < 2) {
        post('selection', { selection: null });
        return;
      }
      var range = selection.getRangeAt(0);
      var rect = range.getBoundingClientRect();
      var blockId = blockIdFor(range.startContainer);
      var anchor = anchorForRange(range);
      post('selection', { selection: {
        text: text.slice(0, 8000),
        truncated: text.length > 8000,
        blockId: blockId,
        anchor: anchor,
        rect: { top: rect.top, left: rect.left, width: rect.width, height: rect.height, bottom: rect.bottom },
        source: 'html'
      } });
    }, typeof delay === 'number' ? delay : 70);
  }
  document.addEventListener('selectionchange', function () { sendSelection(80); });
  document.addEventListener('mouseup', function () { sendSelection(0); });
  document.addEventListener('keyup', function (event) {
    if (event.key === 'Escape') {
      activeRegion = null;
      cancelRegionDrag();
      try { window.getSelection().removeAllRanges(); } catch (_) {}
      sendSelection(0);
    } else if (event.shiftKey || event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      sendSelection(40);
    }
  });

  // Scrolling stays inside the sandboxed document, so the page keeps the
  // browser's native smooth wheel/selection behavior. Command shortcuts are
  // sent to the parent after the original page had its chance to consume them.
  var heldScroll = new Map();
  var forwardedKeys = new Set();
  var scrollFrame = 0;
  var scrollPrevious = 0;
  var scrollVelocity = 0;
  function lastScrollDirection() {
    var direction = 0;
    heldScroll.forEach(function (value) { direction = value; });
    return direction;
  }
  function stopScroll() {
    heldScroll.clear();
    if (scrollFrame) cancelAnimationFrame(scrollFrame);
    scrollFrame = 0;
    scrollPrevious = 0;
    scrollVelocity = 0;
  }
  function scrollTick(now) {
    scrollFrame = 0;
    if (!heldScroll.size) { stopScroll(); return; }
    var dt = Math.min(32, Math.max(0, now - scrollPrevious));
    scrollPrevious = now;
    var direction = lastScrollDirection();
    scrollVelocity += (direction * 900 - scrollVelocity) * (1 - Math.exp(-dt / 55));
    window.scrollBy(0, scrollVelocity * dt / 1000);
    scrollFrame = requestAnimationFrame(scrollTick);
  }
  function startScroll(event, direction) {
    var key = event.code || event.key;
    if (event.repeat || heldScroll.has(key)) return;
    var previous = lastScrollDirection();
    heldScroll.set(key, direction);
    if (previous && previous !== direction) scrollVelocity = 0;
    if (!scrollFrame) {
      window.scrollBy(0, direction * 18);
      scrollPrevious = performance.now();
      scrollFrame = requestAnimationFrame(scrollTick);
    }
  }
  function releaseScroll(event) {
    var key = event.code || event.key;
    if (!heldScroll.has(key)) return;
    var before = lastScrollDirection();
    heldScroll.delete(key);
    var after = lastScrollDirection();
    if (!heldScroll.size) stopScroll();
    else if (after !== before) scrollVelocity = 0;
  }
  window.addEventListener('keydown', function (event) {
    var action = frameShortcut(event, immersiveMode);
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    if (action === 'scroll') {
      var literal = String(event.key || '').toLowerCase();
      startScroll(event, literal === 'arrowdown' || literal === 's' ? 1 : -1);
      return;
    }
    var identity = event.code || event.key;
    forwardedKeys.add(identity);
    post('shortcut', {
      phase: 'keydown',
      key: String(event.key || ''),
      code: String(event.code || ''),
      altKey: !!event.altKey,
      ctrlKey: !!event.ctrlKey,
      metaKey: !!event.metaKey,
      shiftKey: !!event.shiftKey,
      repeat: !!event.repeat
    });
  });
  window.addEventListener('keyup', function (event) {
    releaseScroll(event);
    var identity = event.code || event.key;
    if (!forwardedKeys.has(identity)) return;
    forwardedKeys.delete(identity);
    post('shortcut', { phase: 'keyup', key: String(event.key || ''), code: String(event.code || '') });
  });
  window.addEventListener('blur', function () {
    stopScroll();
    forwardedKeys.clear();
    if (regionDrag) {
      cancelRegionDrag();
      post('selection', { selection: null });
    }
  });
  document.addEventListener('pointerdown', stopScroll, true);
  document.addEventListener('wheel', stopScroll, { capture: true, passive: true });
  document.addEventListener('visibilitychange', function () { if (document.hidden) stopScroll(); });

  var positionTimer = 0;
  function scrollProgress() {
    var element = document.scrollingElement || document.documentElement || document.body;
    var max = Math.max(0, element.scrollHeight - window.innerHeight);
    return max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
  }
  function currentBlockId() {
    var elements = document.querySelectorAll('[data-dsr-block-id]');
    var best = null;
    for (var index = 0; index < elements.length; index++) {
      var rect = elements[index].getBoundingClientRect();
      if (rect.top <= 130) best = elements[index];
      else if (best !== null) break;
    }
    if (best === null) return elements.length > 0 ? Number(elements[0].getAttribute('data-dsr-block-id')) : null;
    return Number(best.getAttribute('data-dsr-block-id'));
  }
  function sendPosition() {
    clearTimeout(positionTimer);
    positionTimer = setTimeout(function () {
      if (activeRegion || regionDrag) {
        activeRegion = null;
        cancelRegionDrag();
        post('selection', { selection: null });
      }
      var y = scrollProgress();
      var blockId = currentBlockId();
      post('position', { y: y, blockId: Number.isInteger(blockId) && blockId >= 0 ? blockId : null });
      sendSelection(0);
    }, 120);
  }
  window.addEventListener('scroll', sendPosition, { passive: true });
  window.addEventListener('resize', sendPosition, { passive: true });
  window.addEventListener('scroll', layoutRegionNodes, { passive: true });
  window.addEventListener('resize', layoutRegionNodes, { passive: true });

  window.addEventListener('message', function (event) {
    if (event.source !== window.parent) return;
    var data = event.data;
    if (!data || data.channel !== channel) return;
    var scroller = document.scrollingElement || document.documentElement || document.body;
    if (data.type === 'jump') {
      if (data.region && revealRegion(data.region)) { sendPosition(); return; }
      if (data.anchor) {
        var anchored = rangeFromAnchor(data.anchor);
        if (anchored && revealRange(anchored)) { sendPosition(); return; }
      }
      var blockId = Number(data.blockId);
      if (!Number.isInteger(blockId) || blockId < 0) return;
      var target = blockHost(blockId);
      if (!target) return;
      target.scrollIntoView({ block: 'start', behavior: 'auto' });
      var previousOutline = target.style.outline;
      var previousOffset = target.style.outlineOffset;
      target.style.outline = '2px solid #2b9de9';
      target.style.outlineOffset = '4px';
      setTimeout(function () {
        target.style.outline = previousOutline;
        target.style.outlineOffset = previousOffset;
      }, 1400);
      sendPosition();
    } else if (data.type === 'annotations') {
      applyAnnotations(data.items);
    } else if (data.type === 'evidence') {
      applyEvidence(data.blockIds, data.focusBlockId);
    } else if (data.type === 'scroll') {
      var delta = Number(data.delta);
      if (Number.isFinite(delta)) window.scrollBy({ top: delta, left: 0, behavior: 'instant' });
    } else if (data.type === 'restore') {
      var y = Math.min(1, Math.max(0, Number(data.y) || 0));
      var max = Math.max(0, scroller.scrollHeight - window.innerHeight);
      window.scrollTo(0, y * max);
    } else if (data.type === 'clear-selection') {
      activeRegion = null;
      cancelRegionDrag();
      clearTimeout(selectionTimer);
      try { window.getSelection().removeAllRanges(); } catch (_) {}
    } else if (data.type === 'hello') {
      // The parent may attach its message listener after the initial ready
      // announcement. Re-announce the same bridge instance on request.
      ready();
    } else if (data.type === 'snapshot') {
      sendPosition();
    } else if (data.type === 'immersive') {
      immersiveMode = data.active === true;
    }
  });

  function ready() {
    post('ready', { title: document.title });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
})();
</script>`

/**
 * Add source anchors (used by TOC, search and citations) and the read-only
 * parent bridge. The original markup and the document's own inline script are
 * intentionally retained; isolation comes from CSP and the iframe sandbox.
 */
export function injectHtmlPreview(html, anchors = []) {
  const edits = []
  const usedOffsets = new Set()
  for (const anchor of Array.isArray(anchors) ? anchors : []) {
    const id = Number(anchor?.blockId)
    const endOffset = Number(anchor?.offset)
    if (!Number.isSafeInteger(id) || id < 0 || !Number.isInteger(endOffset) || endOffset <= 0 || endOffset > html.length) continue
    // parse5's startTag.endOffset is one past the closing '>'. Insert before
    // it, not at it, or the attribute becomes text content inside the element.
    let offset = endOffset - 1
    if (html[offset] !== '>' || usedOffsets.has(offset)) continue
    if (html[offset - 1] === '/') offset -= 1
    const start = html.lastIndexOf('<', offset - 1)
    if (start < 0 || html[start + 1] === '/' || html[start + 1] === '!' || html[start + 1] === '?') continue
    usedOffsets.add(offset)
    edits.push({ offset, text: ' data-dsr-block-id="' + id + '"' })
  }
  edits.sort((left, right) => right.offset - left.offset)
  let annotated = html
  for (const edit of edits) annotated = annotated.slice(0, edit.offset) + edit.text + annotated.slice(edit.offset)
  const lower = annotated.toLowerCase()
  const closing = lower.lastIndexOf('</body')
  if (closing >= 0) return annotated.slice(0, closing) + HTML_BRIDGE_SCRIPT + '\n' + annotated.slice(closing)
  return annotated + '\n' + HTML_BRIDGE_SCRIPT
}
