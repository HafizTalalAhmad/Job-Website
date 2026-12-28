import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

test('isolated transport makes no request until a valid parent event; only coarse payload reaches tag', () => {
  const source = readFileSync(new URL('../public/analytics-frame.html',import.meta.url),'utf8')
  const script = source.match(/<script>([\s\S]*?)<\/script>/)[1]
  let listener
  const parent = {}
  const loaded = []
  const window = {parent,addEventListener:(_,callback)=>listener=callback}
  const document = {createElement:()=>({}),head:{appendChild:tag=>loaded.push(tag)}}
  const context = {window,document, gtag:(...args)=>window.gtag(...args)}
  runInNewContext(script,context)
  assert.equal(loaded.length,0)
  const valid = {origin:'https://pakistanjobservice.com',source:parent,data:{type:'pjh-analytics-v1',action:'page_view',category:'government_jobs'}}
  for (const event of [{...valid,origin:'https://other.example'}, {...valid,source:{}}, {...valid,data:{...valid.data,category:'admin'}},{...valid,data:{...valid.data,action:'login'}}]) listener(event)
  assert.equal(loaded.length,0)
  listener({...valid,data:{...valid.data,email:'must-not-leak',url:'https://example.org/?search=private'}})
  assert.equal(loaded.length,1)
  assert.match(loaded[0].src,/googletagmanager/)
  assert.equal(loaded[0].referrerPolicy,'no-referrer')
  const data = JSON.stringify(window.dataLayer)
  assert.ok(!data.includes('must-not-leak'))
  assert.ok(!data.includes('search=private'))
  assert.match(data,/government_jobs/)
  assert.match(data,/ad_personalization.*denied/)
  assert.match(data,/send_page_view.*false/)
})
