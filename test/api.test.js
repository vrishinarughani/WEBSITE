import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, readdir, unlink, rmdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { request } from 'node:http'
import { hostedSettings, website } from '../server.js'

const sample = {
  name: 'Preview QA',
  email: 'qa@example.com',
  topic: 'General enquiry',
  phone: '+91 1234567890',
  message: 'Test of a lighting enquiry',
}
async function setup(t, options = {}) {
  const parent = resolve('review/test-data')
  await mkdir(parent, { recursive: true })
  const inbox = await mkdtemp(resolve(parent, 'temp-'))
  const api = website({ inbox, limit: 40, ...options })
  await new Promise((done) => api.listen(0, '127.0.0.1', done))
  const origin = `http://127.0.0.1:${api.address().port}`
  t.after(async () => {
    api.close()
    for (const name of await readdir(inbox)) await unlink(resolve(inbox, name))
    await rmdir(inbox)
  })
  const post = (body, headers = {}) =>
    fetch(origin + '/api/enquiries', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
  return { origin, post, inbox }
}
test('valid enquiries persist and remain private', async (t) => {
  const { origin, post, inbox } = await setup(t)
  const res = await post(sample)
  assert.equal(res.status, 201)
  const { reference } = await res.json()
  const file = JSON.parse(await readFile(resolve(inbox, reference + '.json'), 'utf8'))
  assert.equal(file.message, sample.message)
  for (const path of [
    '/private/enquiries/' + reference + '.json',
    '/.env',
    '/server.js',
    '/assets/%2e%2e/server.js',
    '/review/files.json',
    '/missing',
    '/projects',
    '/project',
    '/project.html',
    '/projects.html',
    '/projects/',
    '/portfolio',
    '/projects/school',
    '/assets/projects/69-540.webp',
    '/assets/brand/103-440.webp',
    '//example.com/',
  ]) {
    const response = await fetch(origin + path, { redirect: 'manual' })
    assert.equal(response.status, 404, path)
  }
  const home = await fetch(origin)
  assert.match(home.headers.get('content-security-policy'), /frame-ancestors 'none'/)
  assert.equal(home.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(home.headers.get('cross-origin-resource-policy'), 'same-origin')
  assert.equal(home.headers.get('x-frame-options'), 'DENY')
  assert.ok(!home.headers.has('access-control-allow-origin'))
  assert.ok(!home.headers.has('strict-transport-security'))
})
test('rejects cross-origin, invalid and spam submissions', async (t) => {
  const { origin, post, inbox } = await setup(t)
  assert.equal((await fetch(origin + '/api/enquiries')).status, 405)
  assert.equal((await post(sample, { origin: 'https://example.com' })).status, 403)
  assert.equal((await post(sample, { 'content-type': 'text/plain' })).status, 415)
  assert.equal((await post('{')).status, 400)
  assert.equal((await post('x'.repeat(17000))).status, 413)
  for (const bad of [
    { name: ' ' },
    { name: 'x\r\ncc:qa' },
    { email: 'a@bad' },
    { email: 'a@-bad.in' },
    { phone: '123' },
    { topic: 'unlisted' },
    { message: 'short' },
    { website: false },
    { code: 'PRX-DN104' },
    { extra: 'field' },
    { phone: null },
    { topic: 'Surface downlights', code: 'not-listed' },
    { website: 'spam' },
    { message: [] },
    { message: ' '.repeat(3001) },
  ]) {
    assert.equal((await post({ ...sample, ...bad })).status, 422)
  }
  assert.equal((await post(sample, { 'sec-fetch-site': 'cross-site' })).status, 403)
  assert.equal((await post(sample, { 'content-encoding': 'gzip' })).status, 415)
  assert.deepEqual(await readdir(inbox), [])
})
test('rate limit rejects bursts', async (t) => {
  const { post } = await setup(t, { limit: 1 })
  await post({})
  const res = await post(sample)
  assert.equal(res.status, 429)
  assert.ok(res.headers.get('retry-after'))
})
test('storage failure never returns a success', async (t) => {
  const { post } = await setup(t, { inbox: resolve('package.json') })
  const res = await post(sample)
  assert.equal(res.status, 500)
  assert.ok(!(await res.text()).includes('package.json'))
})

test('optional public origin requires an exact HTTPS origin', () => {
  for (const publicOrigin of [
    'http://example.org',
    'https://example.org/path',
    'https://example.org/',
    'https://user@example.org',
  ])
    assert.throws(() => website({ publicOrigin }))
})
test('untrusted input remains inert in private storage', async (t) => {
  const { post, inbox } = await setup(t)
  const message = 'Lighting for <b>reading</b> & dining'
  const response = await post({ ...sample, topic: 'Surface downlights', code: 'PRX-DN104', message })
  assert.equal(response.status, 201)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  const result = await response.json()
  assert.deepEqual(Object.keys(result), ['reference'])
  const entry = JSON.parse(await readFile(resolve(inbox, result.reference + '.json'), 'utf8'))
  assert.equal(entry.message, message)
  assert.equal(entry.code, 'PRX-DN104')
})

test('hosted mode requires a private mount and a Render environment', () => {
  const env = {
    RENDER: 'true',
    PUBLIC_ORIGIN: 'https://prinex.co.in',
    INBOX_DIR: resolve('..', 'volume'),
  }
  assert.equal(hostedSettings(env).renderProxy, true)
  for (const change of [
    { RENDER: '' },
    { PUBLIC_ORIGIN: '' },
    { INBOX_DIR: '' },
    { INBOX_DIR: 'relative' },
    { INBOX_DIR: resolve('dist') },
  ]) {
    assert.throws(() => hostedSettings({ ...env, ...change }))
  }
})
test('hosted origin, health endpoint and trusted proxy rate limits', async (t) => {
  const publicOrigin = 'https://prinex.co.in'
  const { origin, inbox } = await setup(t, { publicOrigin, renderProxy: true, limit: 1 })
  const check = await fetch(origin + '/healthz')
  assert.equal(check.status, 200)
  assert.equal((await fetch(origin)).status, 403)
  const send = (ip, source = publicOrigin) =>
    new Promise((done, reject) => {
      const req = request(
        origin + '/api/enquiries',
        {
          method: 'POST',
          headers: {
            Host: 'prinex.co.in',
            Origin: source,
            'Content-Type': 'application/json',
            'CF-Connecting-IP': ip,
          },
        },
        (res) => {
          res.resume()
          res.on('end', () => done(res))
        },
      )
      req.on('error', reject)
      req.end(JSON.stringify(sample))
    })
  assert.equal((await send('192.0.2.1', 'https://example.org')).statusCode, 403)
  const first = await send('192.0.2.1')
  assert.equal(first.statusCode, 201)
  assert.match(first.headers['strict-transport-security'], /max-age=/)
  assert.equal((await send('192.0.2.1')).statusCode, 429)
  assert.equal((await send('192.0.2.2')).statusCode, 201)
  assert.equal((await readdir(inbox)).length, 2)
})
