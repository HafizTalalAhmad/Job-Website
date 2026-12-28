import test from 'node:test'
import assert from 'node:assert/strict'
import { paginate } from '../src/utils/pagination.js'

test('archive and admin pages show bounded slices with accurate totals', () => {
  const data = Array.from({length:1251},(_,i)=>i)
  const first = paginate(data,1)
  assert.equal(first.total,1251)
  assert.equal(first.items.length,50)
  assert.equal(first.first,1)
  assert.equal(first.last,50)
  assert.equal(first.pageCount,26)
  const last = paginate(data,26)
  assert.deepEqual(last.items,[1250])
  assert.equal(last.first,1251)
  assert.equal(last.last,1251)
  assert.equal(paginate(data,99).current,26)
  assert.deepEqual(paginate([],10),{items:[],total:0,current:1,pageCount:1,first:0,last:0})
})
