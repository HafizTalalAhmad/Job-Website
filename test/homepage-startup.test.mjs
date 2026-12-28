import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('homepage does not display a static fallback while React starts', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const body = html.match(/<body>([\s\S]*?)<\/body>/i)?.[1]
  assert.ok(body, 'HTML has a body')
  const fallback = body.match(/<noscript>([\s\S]*?)<\/noscript>/i)?.[1]
  assert.ok(fallback, 'No-JavaScript visitors retain the fallback')
  assert.match(fallback, /href="\/vacancies\/government\/"/)
  assert.match(fallback, /href="\/vacancies\/private\/"/)
  const scriptedBody = body.replace(/<noscript>[\s\S]*?<\/noscript>/gi, '')
  assert.match(scriptedBody, /<div id="root">\s*<\/div>/)
  assert.doesNotMatch(scriptedBody, /<main\b|<h1\b|<p\b|<a\b/i)
  assert.match(scriptedBody, /<script type="module" src="\/src\/main\.jsx"><\/script>/)
})
