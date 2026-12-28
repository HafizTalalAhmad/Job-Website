import test from 'node:test'
import assert from 'node:assert/strict'
import { parseAuthRedirect, consumeAuthRedirect, makePasswordSetup, requestPasswordSetup } from '../src/lib/authSetup.js'

const response = (body, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), { status })
const token = 'synthetic-invite-token'
const identity = { id: 'synthetic-user', email: 'team@example.invalid' }
function harness(handler) {
  const calls = []
  return { calls, options: { base: 'https://test.invalid', key: 'public-key', request: async (url, opts = {}) => {
    const call = { url, ...opts }; calls.push(call); return handler(call)
  } } }
}
test('normal hash routes are untouched and expired links are recognized', () => {
  assert.equal(parseAuthRedirect('#/editor'), null)
  assert.equal(parseAuthRedirect('#/admin'), null)
  assert.deepEqual(parseAuthRedirect('#error=access_denied&error_code=otp_expired&error_description=Expired'), { kind: 'expired', token: '' })
  assert.deepEqual(parseAuthRedirect('', '?error=access_denied&error_code=otp_expired'), { kind: 'expired', token: '' })
})
test('authorization fragment is removed before the router starts; no token is exposed on setup object', () => {
  const history = []
  const setup = consumeAuthRedirect({ hash: '#access_token=' + token + '&refresh_token=never-store&type=invite', search: '', pathname: '/' }, { replaceState: (...args) => history.push(args) })
  assert.equal(setup.kind, 'invite')
  assert.equal(history[0][2], '/#/account-setup')
  assert.ok(!JSON.stringify(setup).includes(token))
  assert.equal(setup.token, undefined)
})
test('only verified invite or recovery session can set a password, then local link session is revoked', async () => {
  const h = harness(call => call.url.includes('/logout') ? response(null, 204) : response(identity))
  const setup = makePasswordSetup({ kind: 'invite', token }, h.options)
  await assert.rejects(setup.savePassword('a-long-new-password'), /valid invitation/)
  assert.deepEqual(await setup.verify(), identity)
  await assert.rejects(setup.savePassword('short'), /12 characters/)
  assert.deepEqual(await setup.savePassword('a-long-new-password'), { signedOut: true })
  const update = h.calls.find(call => call.method === 'PUT')
  assert.equal(update.url, 'https://test.invalid/auth/v1/user')
  assert.equal(update.headers.Authorization, 'Bearer ' + token)
  assert.deepEqual(JSON.parse(update.body), { password: 'a-long-new-password' })
  assert.match(h.calls.at(-1).url, /logout\?scope=local$/)
  await assert.rejects(setup.verify(), /expired/)
})
test('invalid or mismatched tokens fail closed and never update a password', async () => {
  const failed = harness(() => response({}, 401))
  const invalid = makePasswordSetup({ kind: 'recovery', token }, failed.options)
  await assert.rejects(invalid.verify(), /invalid or expired/)
  await assert.rejects(invalid.savePassword('a-long-new-password'), /valid invitation/)
  assert.ok(failed.calls.every(call => call.method !== 'PUT'))
  let n = 0
  const mismatch = harness(() => response(n++ === 0 ? identity : { ...identity, id: 'other-user' }))
  const changed = makePasswordSetup({ kind: 'recovery', token }, mismatch.options)
  await changed.verify()
  await assert.rejects(changed.savePassword('a-long-new-password'), /Account verification failed/)
  assert.ok(mismatch.calls.every(call => call.method !== 'PUT'))
})
test('password request is self-service through Auth and redirects only to the production site', async () => {
  const h = harness(() => response({}))
  await requestPasswordSetup('team@example.invalid', h.options)
  const call = h.calls[0]
  assert.equal(call.method, 'POST')
  const endpoint = new URL(call.url)
  assert.equal(endpoint.pathname, '/auth/v1/recover')
  assert.equal(endpoint.searchParams.get('redirect_to'), 'https://pakistanjobservice.com/')
  assert.deepEqual(JSON.parse(call.body), { email: 'team@example.invalid' })
  assert.equal(call.headers.Authorization, undefined)
  assert.ok(!call.url.includes('send-job-alert'))
})
test('successful password update remains successful even if logout fails', async () => {
  const h = harness(call => call.url.includes('/logout') ? response({}, 500) : response(identity))
  const setup = makePasswordSetup({ kind: 'recovery', token }, h.options)
  await setup.verify()
  assert.deepEqual(await setup.savePassword('a-long-new-password'), { signedOut: false })
  await assert.rejects(setup.verify(), /expired/)
})

test('native browser fetch is invoked with its Window receiver for recovery and password setup', async () => {
  const original = globalThis.fetch
  const calls = []
  // Model the Web IDL receiver check enforced by Window.fetch. Injecting a
  // simple mock via options.request used to hide this production-only failure.
  globalThis.fetch = async function(input, init = {}) {
    if (this !== globalThis) throw new TypeError("Failed to execute 'fetch' on 'Window': Illegal invocation")
    calls.push({ input, ...init })
    return input.includes('/logout') ? response(null, 204) : response(identity)
  }
  try {
    const config = { base: 'https://test.invalid', key: 'public-key' }
    await requestPasswordSetup('team@example.invalid', config)
    const setup = makePasswordSetup({ kind: 'recovery', token }, config)
    await setup.verify()
    assert.deepEqual(await setup.savePassword('a-long-new-password'), { signedOut: true })
    assert.equal(calls[0].method, 'POST')
    assert.ok(calls.some(call => call.method === 'PUT'))
    assert.match(calls.at(-1).input, /\/logout\?scope=local$/)
  } finally {
    globalThis.fetch = original
  }
})
