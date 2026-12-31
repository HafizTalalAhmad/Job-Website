import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blogPosts } from '../src/data/blogPosts.js'
import { generateEditorialPages } from '../scripts/editorial.mjs'
import { generatePages } from '../scripts/seo.mjs'
test('editorial pages have original visible text, clean URLs, links and canonical metadata', () => {
  const content = generateEditorialPages()
  assert.equal(content.length, blogPosts.length+3)
  assert.equal(new Set(content.map(p=>p.path)).size,content.length)
  const { sitemap, jobCount } = generatePages([], '2027-01-01', content)
  assert.equal(jobCount,0)
  for (const p of content) {
    assert.ok(p.html.includes('<h1>'))
    assert.ok(p.html.includes('rel="canonical" href="https://pakistanjobservice.com'+p.path+'"'))
    assert.ok(sitemap.includes('https://pakistanjobservice.com'+p.path))
    assert.ok(!p.html.includes('adsbygoogle'))
    assert.ok(!p.html.includes('pagead2.googlesyndication'))
    assert.ok(!p.html.includes('noindex,follow'))
  }
  assert.ok(content.find(p=>p.path==='/contact/').html.includes('/#/contact'))
  assert.ok(content.find(p=>p.path==='/about/').html.includes('not a government department'))
  for (const post of blogPosts.slice(0,3)) assert.ok(post.content.join(' ').split(/\s+/).length>=180)
})
