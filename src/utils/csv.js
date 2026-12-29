// CSV cells opened by spreadsheet applications must remain literal text.
// Quote every cell and neutralize formula prefixes, even after whitespace.
export function escapeCsvCell(value) {
  let text = Array.isArray(value) ? value.join(' | ') : String(value ?? '')
  if (/^[\s\p{Cc}\uFEFF]*[=+\-@＝＋－＠]/u.test(text) || /^[\t\r\n]/.test(text)) {
    text = "'" + text
  }
  return '"' + text.replace(/"/g, '""') + '"'
}
