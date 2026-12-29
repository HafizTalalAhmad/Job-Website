import test from 'node:test'
import assert from 'node:assert/strict'
import { escapeCsvCell } from '../src/utils/csv.js'
test('CSV formulas, whitespace and control prefixes are literal text', () => {
  for (const value of ['=1+1','+1','-1','@formula','\tplain','\rplain','  =1+1','\uFEFF=1','＝1']) {
    assert.equal(escapeCsvCell(value), '"\'' + value + '"')
  }
})
test('CSV retains normal fields and escapes quotes and delimiters', () => {
  assert.equal(escapeCsvCell('Engineer, "Level 1"'), '"Engineer, ""Level 1"""')
  assert.equal(escapeCsvCell(['A','B']), '"A | B"')
  assert.equal(escapeCsvCell(null), '""')
})
