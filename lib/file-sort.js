/**
 * Order document-picker entries for the file manager: folders first, then the
 * most recently modified entries first. Missing timestamps sort last and use
 * the same natural name order as a stable tie-breaker.
 */
export function compareFileBrowserEntries(left, right) {
  const leftDirectory = left?.type === 'directory'
  const rightDirectory = right?.type === 'directory'
  if (leftDirectory !== rightDirectory) return leftDirectory ? -1 : 1
  const leftTime = Number.isFinite(left?.modifiedAt) ? left.modifiedAt : Number.NEGATIVE_INFINITY
  const rightTime = Number.isFinite(right?.modifiedAt) ? right.modifiedAt : Number.NEGATIVE_INFINITY
  if (leftTime !== rightTime) return rightTime - leftTime
  return String(left?.name ?? '').localeCompare(String(right?.name ?? ''), 'zh-Hans-CN', {
    numeric: true,
    sensitivity: 'base',
  })
}
