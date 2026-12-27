import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'
import vm from 'node:vm'
import { webcrypto } from 'node:crypto'

const source = async (path) => stripTypeScriptTypes(await readFile(new URL(path, import.meta.url), 'utf8'), { mode: 'strip' })
const sharedSource = await source('../supabase/functions/_shared/security.ts')
const alertSource = await source('../supabase/functions/send-job-alert/index.ts')
const archiveSource = await source('../supabase/functions/auto-archive-jobs/index.ts')
const canonicalJob = {
  id: 'job-1', title: '<b>Job</b>', organization: 'Org & Co', city: 'City', province: 'Province',
  country: 'Pakistan', deadline: '2099-01-01', summary: '<script>danger</script>',
  apply_link: 'https://example.invalid/apply?x=1&y=2', is_archived: false
}
const secrets = {
  SUPABASE_URL: 'https://test.invalid', SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: 'service',
  JOBS_CRON_SECRET: 'x'.repeat(40)
}

async function harness({ kind = 'alert', role = true, job = canonicalJob, duplicate = false,
 } = {}) {
  const calls = [], sent = []
  let handler
  const service = {
    from(table) {
      const query = {
        op: 'select', where: [],
        select(fields) { this.fields = fields; return this },
        update(body) { this.op = 'update'; this.body = body; return this },
        insert(body) { this.op = 'insert'; this.body = body; return this },
        eq(field, value) { this.where.push([field, value]); return this },
        lte(field, value) { this.where.push([field, value]); return this },
        order() { return this },
        range() { return this },
        maybeSingle() { return this },
        then(resolve, reject) {
          calls.push({ table, op: this.op, body: this.body, where: this.where })
          let result = { data: null, error: null, count: 2 }
          if (table === 'jobs_public' && this.op === 'select') result.data = job
          if (table === 'job_alert_dispatches' && this.op === 'insert' && duplicate) result.error = { code: '23505' }
          if (table === 'subscribers') throw new Error('Subscriber access is not allowed while delivery is paused')
          return Promise.resolve(result).then(resolve, reject)
        }
      }
      return query
    }
  }
  const context = vm.createContext({
    Request, Response, URL, Date, TextEncoder, Uint8Array, crypto: webcrypto, console, setTimeout,
    Deno: { env: { get: (key) => secrets[key] }, serve: (callback) => { handler = callback } },
    fetch: async () => {
      sent.push('unexpected request')
      throw new Error('Unexpected external request')
    }
  })
  const sdk = new vm.SyntheticModule(['createClient'], function () {
    this.setExport('createClient', (_url, key, options) => {
      if (key === 'service') {
        calls.push({ service: true })
        return service
      }
      return {
        auth: { getUser: async (token) => ({
          data: { user: token === 'invalid' ? null : {
            id: 'verified-user', app_metadata: { jobs_admin: !role }, user_metadata: { jobs_admin: true }
          } },
          error: token === 'invalid' ? { message: 'invalid' } : null
        }) },
        from: (table) => {
          assert.equal(table, 'admin_users')
          assert.match(options.global.headers.Authorization, /^Bearer /)
          return {
            select(column) { assert.equal(column, 'user_id'); return this },
            eq(column, id) { assert.equal(column, 'user_id'); assert.equal(id, 'verified-user'); return this },
            maybeSingle: async () => ({ data: role ? { user_id: 'verified-user' } : null, error: null })
          }
        }
      }
    })
  }, { context })
  const shared = new vm.SourceTextModule(sharedSource, { context })
  const mod = new vm.SourceTextModule(kind === 'alert' ? alertSource : archiveSource, { context })
  await mod.link((specifier) => specifier.startsWith('https:') ? sdk : shared)
  await mod.evaluate()
  const request = (body = { jobId: 'job-1' }, authorization = 'Bearer token', extra = {}, method = 'POST') =>
    handler(new Request('https://test.invalid/function', {
      method, headers: { ...(authorization ? { Authorization: authorization } : {}), ...extra },
      ...(method === 'POST' ? { body: JSON.stringify(body) } : {})
    }))
  return { request, calls, sent }
}

test('alert endpoint rejects anonymous and ordinary authenticated requests without service access', async () => {
  const h = await harness({ role: false })
  assert.equal((await h.request({}, null)).status, 403)
  assert.equal((await h.request()).status, 403)
  assert.equal((await h.request({}, 'Bearer invalid')).status, 403)
  assert.equal(h.calls.length, 0)
  assert.equal(h.sent.length, 0)
})

test('alert endpoint rejects archived or expired jobs and unsafe links', async () => {
  for (const job of [
    { ...canonicalJob, is_archived: true },
    { ...canonicalJob, deadline: '2001-01-01' },
    { ...canonicalJob, apply_link: 'javascript:alert(1)' }
  ]) {
    const h = await harness({ job })
    const res = await h.request()
    assert.ok(res.status >= 400)
    assert.equal(h.sent.length, 0)
  }
})

test('alert records only the persisted job ID; no subscriber read or external delivery', async () => {
  const h = await harness()
  const res = await h.request({ jobId: 'job-1', job: { title: 'FAKE', applyLink: 'https://evil.invalid' } })
  assert.equal(res.status, 202)
  assert.deepEqual(await res.json(), { delivery: 'paused', recorded: true })
  assert.equal(h.sent.length, 0)
  assert.ok(!h.calls.some((call) => call.table === 'subscribers'))
  const claim = h.calls.find((call) => call.table === 'job_alert_dispatches')
  assert.deepEqual(JSON.parse(JSON.stringify(claim.body)), { job_id: 'job-1', state: 'awaiting_approval' })
})

test('duplicate alert claim stays paused without a duplicate dispatch or external delivery', async () => {
  const h = await harness({ duplicate: true })
  const res = await h.request()
  assert.equal(res.status, 202)
  assert.deepEqual(await res.json(), { delivery: 'paused', alreadyRecorded: true })
  assert.equal(h.sent.length, 0)
  assert.ok(!h.calls.some((call) => call.table === 'subscribers'))
})

test('archive rejects unauthorized callers and non-POST requests', async () => {
  const h = await harness({ kind: 'archive', role: false })
  assert.equal((await h.request({}, null)).status, 403)
  assert.equal((await h.request({}, null, { 'x-jobs-cron-secret': 'bad' })).status, 403)
  assert.equal((await h.request({}, null, {}, 'GET')).status, 405)
  assert.equal(h.calls.length, 0)
})

test('archive permits a verified scheduler and includes both deadline and archive filters', async () => {
  const h = await harness({ kind: 'archive', role: false })
  const res = await h.request({}, null, { 'x-jobs-cron-secret': secrets.JOBS_CRON_SECRET })
  assert.equal(res.status, 200)
  const update = h.calls.find((call) => call.table === 'jobs_public')
  assert.equal(update.op, 'update')
  assert.deepEqual(JSON.parse(JSON.stringify(update.body)), { is_archived: true })
  assert.equal(update.where[0][0], 'is_archived')
  assert.equal(update.where[0][1], false)
  assert.equal(update.where[1][0], 'deadline')
})
