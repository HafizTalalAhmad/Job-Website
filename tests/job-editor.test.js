import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import { webcrypto } from 'node:crypto'

const sources = {}
for (const name of ['supabaseAuth', 'editorAuth', 'jobsApi', 'editorJobsApi']) {
  sources[name] = await readFile(new URL('../src/lib/' + name + '.js', import.meta.url), 'utf8')
}
sources.jobQuality = await readFile(new URL('../src/utils/jobQuality.js', import.meta.url), 'utf8')
const uid = '11111111-1111-4111-8111-111111111111'
const user = { id: uid, email: 'editor@example.invalid', user_metadata: { role: 'administrator' } }
const session = { user, access_token: 'editor-token', refresh_token: 'editor-refresh', expires_at: Date.now() / 1000 + 3600 }
const env = { VITE_SUPABASE_URL: 'https://project.invalid', VITE_SUPABASE_ANON_KEY: 'publishable', DEV: false }
function storage() {
  const entries = new Map()
  return { getItem: k => entries.get(k) || null, setItem: (k, v) => entries.set(k, v), removeItem: k => entries.delete(k) }
}
function response(data, status = 200) { return new Response(status === 204 ? null : JSON.stringify(data), { status }) }
async function harness(handle) {
  const calls = [], sessionStorage = storage(), localStorage = storage()
  const context = vm.createContext({ URL, Date, console, crypto: webcrypto, sessionStorage, localStorage,
    fetch: async (url, options = {}) => {
      const call = { url, method: options.method || 'GET', headers: options.headers, body: options.body }
      calls.push(call)
      return handle(call)
    }
  })
  const modules = Object.fromEntries(Object.entries(sources).map(([name, source]) =>
    [name, new vm.SourceTextModule(source, { context, initializeImportMeta: meta => { meta.env = env } })]))
  await modules.editorJobsApi.link(spec => spec === '../utils/jobQuality' ? modules.jobQuality : modules[spec.slice(2)])
  await modules.editorJobsApi.evaluate()
  return { auth: modules.editorAuth.namespace, api: modules.editorJobsApi.namespace, admin: modules.supabaseAuth.namespace, calls, sessionStorage }
}
test('editor sign-in fails closed without an actual allowlist row, regardless of metadata', async () => {
  const h = await harness(call => call.url.includes('/job_editors?') ? response([]) : response(session))
  await assert.rejects(h.auth.loginEditor(user.email, 'password'), /not been granted/)
  assert.equal(await h.auth.getEditorAccessToken(), '')
  assert.equal(await h.admin.getAdminAccessToken(), '')
  assert.equal(h.sessionStorage.getItem('jobs_hub_editor_session'), null)
})
test('editors use a separate session and a verified ownership endpoint', async () => {
  const h = await harness(call => {
    if (call.url.includes('/job_editors?')) return response([{ user_id: uid }])
    if (call.url.includes('/auth/v1/token')) return response(session)
    if (call.url.includes('/job_editor_posts?')) return response([])
    if (call.url.includes('/logout')) return response(null, 204)
    throw Error('unexpected request: ' + call.url)
  })
  assert.equal((await h.auth.loginEditor(user.email, 'password')).id, uid)
  assert.equal(await h.admin.getAdminAccessToken(), '')
  assert.equal((await h.api.fetchEditorJobs()).length, 0)
  const read = h.calls.find(c => c.url.includes('/job_editor_posts?'))
  assert.equal(read.headers.Authorization, 'Bearer editor-token')
  await h.auth.logoutEditor()
  assert.equal(await h.auth.getEditorAccessToken(), '')
  assert.equal(h.calls.at(-1).method, 'POST')
})
test('editor publishes with the editor token, no feature or archive flags, and no alert dispatch', async () => {
  let payload
  const h = await harness(call => {
    if (call.url.includes('/job_editors?')) return response([{ user_id: uid }])
    if (call.url.includes('/auth/v1/token')) return response(session)
    if (call.url.endsWith('/jobs_public') && call.method === 'POST') {
      assert.equal(call.headers.Authorization, 'Bearer editor-token')
      payload = JSON.parse(call.body)
      return response([{ id: uid, ...payload }])
    }
    throw Error('unexpected request: ' + call.url)
  })
  await h.auth.loginEditor(user.email, 'password')
  const created = await h.api.publishEditorJob({ title: 'Job', organization: 'Employer', applyLink: 'https://njp.gov.pk/', isArchived: true, isFeatured: true })
  assert.equal(created.id, uid)
  assert.equal(payload.is_archived, false)
  assert.equal(payload.is_featured, false)
  assert.ok(!h.calls.some(call => call.url.includes('send-job-alert')))
})
test('revoked membership is detected on session verification and clears the separate token', async () => {
  let allowed = true
  const h = await harness(call => {
    if (call.url.includes('/job_editors?')) return response(allowed ? [{ user_id: uid }] : [])
    if (call.url.includes('/auth/v1/user')) return response(user)
    return response(session)
  })
  await h.auth.loginEditor(user.email, 'password')
  allowed = false
  assert.equal(await h.auth.fetchCurrentEditor(), null)
  assert.equal(await h.auth.getEditorAccessToken(), '')
  await assert.rejects(h.api.publishEditorJob({ applyLink: 'https://njp.gov.pk/' }), /login required/)
})
test('editor portal cannot call administrator team-management helpers with an editor session', async () => {
  const h = await harness(call => call.url.includes('/job_editors?') ? response([{ user_id: uid }]) : response(session))
  await h.auth.loginEditor(user.email, 'password')
  await assert.rejects(h.auth.listJobEditors(), /Administrator sign-in required/)
  await assert.rejects(h.auth.grantJobEditor(uid, 'Another editor'), /Administrator sign-in required/)
  await assert.rejects(h.auth.revokeJobEditor(uid), /Administrator sign-in required/)
})

test('individual featured access is read from verified membership, not user metadata', async () => {
  let enabled = true
  const h = await harness(call => {
    if (call.url.includes('/job_editors?')) return response([{ user_id: uid, can_feature_jobs: enabled }])
    if (call.url.includes('/auth/v1/token')) return response(session)
    if (call.url.includes('/auth/v1/user')) return response(user)
    if (call.url.endsWith('/jobs_public') && call.method === 'POST') {
      const payload = JSON.parse(call.body)
      assert.equal(payload.is_featured, true)
      assert.equal(payload.is_archived, false)
      return response([{ id: uid, ...payload }])
    }
    throw Error('unexpected request: ' + call.url)
  })
  const editor = await h.auth.loginEditor(user.email, 'password')
  assert.equal(editor.canFeatureJobs, true)
  const created = await h.api.publishEditorJob({ title: 'Job', organization: 'Employer', applyLink: 'https://njp.gov.pk/', isFeatured: true, isArchived: true }, { canFeatureJobs: editor.canFeatureJobs })
  assert.equal(created.isFeatured, true)
  await assert.rejects(h.auth.setJobEditorFeaturedAccess(uid, true), /Administrator sign-in required/)
  enabled = false
  assert.equal((await h.auth.fetchCurrentEditor()).canFeatureJobs, false)
})

test('archive permission rechecked against membership and archives only the selected job', async () => {
  let enabled = true, patches = 0
  const h = await harness(call => {
    if (call.url.includes('/job_editors?')) return response([{ user_id: uid, can_feature_jobs: true, can_archive_jobs: enabled }])
    if (call.url.includes('/auth/v1/token')) return response(session)
    if (call.url.includes('/auth/v1/user')) return response(user)
    if (call.method === 'PATCH' && call.url.endsWith('/jobs_public?id=eq.' + uid + '&is_archived=eq.false')) {
      patches++
      assert.deepEqual(JSON.parse(call.body), { is_archived: true })
      assert.equal(call.headers.Authorization, 'Bearer editor-token')
      return response([{ id: uid, is_archived: true, is_featured: true }])
    }
    throw Error('unexpected request: ' + call.url)
  })
  const editor = await h.auth.loginEditor(user.email, 'password')
  assert.equal(editor.canArchiveJobs, true)
  const archived = await h.api.archiveEditorJob(uid)
  assert.equal(archived.isArchived, true)
  assert.equal(archived.isFeatured, true)
  assert.equal(patches, 1)
  await assert.rejects(h.auth.setJobEditorArchiveAccess(uid, true), /Administrator sign-in required/)
  enabled = false
  await assert.rejects(h.api.archiveEditorJob(uid), /Archive access is not enabled/)
  assert.equal(patches, 1)
})

test('job manager uses verified membership, all-job inventory, and a restore-only PATCH', async () => {
  let enabled = true, restoreCalls = 0
  const h = await harness(call => {
    if (call.url.includes('/job_editors?')) return response([{ user_id: uid, can_feature_jobs: false, can_archive_jobs: false, can_manage_all_jobs: enabled }])
    if (call.url.includes('/auth/v1/token')) return response(session)
    if (call.url.includes('/auth/v1/user')) return response(user)
    if (call.url.includes('/jobs_public?select=*')) return response(call.url.includes('&id=gt.') ? [] : [{ id: uid, is_archived: true }])
    if (call.method === 'PATCH' && call.url.endsWith('/jobs_public?id=eq.' + uid + '&is_archived=eq.true')) {
      restoreCalls++
      assert.deepEqual(JSON.parse(call.body), { is_archived: false })
      assert.equal(call.headers.Authorization, 'Bearer editor-token')
      return response([{ id: uid, is_archived: false }])
    }
    throw Error('unexpected request: ' + call.url)
  })
  const editor = await h.auth.loginEditor(user.email, 'password')
  assert.equal(editor.canManageAllJobs, true)
  assert.equal(editor.canFeatureJobs, true)
  assert.equal(editor.canArchiveJobs, true)
  assert.equal((await h.api.fetchEditorJobs({ allJobs: true })).length, 1)
  assert.equal((await h.api.restoreEditorJob(uid)).isArchived, false)
  assert.equal(restoreCalls, 1)
  await assert.rejects(h.auth.setJobEditorManagerAccess(uid,true), /Administrator sign-in required/)
  enabled = false
  await assert.rejects(h.api.restoreEditorJob(uid), /Job manager access is required/)
  await assert.rejects(h.api.fetchEditorJobs({ allJobs: true }), /Job manager access is not enabled/)
  assert.equal(restoreCalls, 1)
})
