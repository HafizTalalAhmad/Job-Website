export function paginate(items, page = 1, pageSize = 50) {
  const size = Number.isSafeInteger(pageSize) && pageSize > 0 ? pageSize : 50
  const total = items.length
  const pageCount = Math.max(1, Math.ceil(total / size))
  const current = Math.max(1, Math.min(pageCount, Number.isSafeInteger(page) ? page : 1))
  const start = (current - 1) * size
  return {
    items: items.slice(start, start + size),
    total,
    current,
    pageCount,
    first: total ? start + 1 : 0,
    last: Math.min(total, start + size)
  }
}
