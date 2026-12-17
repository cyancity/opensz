// node --test mirror.test.mjs   No credentials, network or filesystem fixtures.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mirror, planMirror } from './mirror.mjs'

const config = { allowedRepo: 'city/opensz', botId: 7 }
const remote = { ...config, remote: true, githubToken: 'fake-target', giteeToken: 'fake-source' }
const updated_at = '2026-01-01T00:00:00Z'
const issue = { number: 'IF00', title: '地图', body: '道路', state: 'open', updated_at }
const pull = { number: 3, state: 'merged', updated_at }
const snapshot = { issues: [issue], pulls: [pull], github: [] }
const plan = overrides => planMirror(config, { ...snapshot, ...overrides })
const bot = (fields, number = 42) => ({ ...fields, number, user: { id: config.botId } })

// Stateful API double. Never follow server-supplied URLs, even in pagination.
function server({ issues, pulls, github } = snapshot) {
  const rows = [...github]
  const calls = []
  async function fetchMock(url, init) {
    const { pathname, origin, searchParams } = new URL(url)
    const target = origin === 'https://api.github.com'
    assert.equal(init.redirect, 'error')
    assert.equal(init.credentials, 'omit')
    assert.equal(init.headers.Authorization, target ? 'Bearer fake-target' : 'token fake-source')
    assert.doesNotMatch(url, /fake-|token/i)
    if (target) assert.match(url, /^https:\/\/api\.github\.com\/repos\/city\/opensz\/issues(?:\?|\/\d+$|$)/)
    else {
      assert.match(url, /^https:\/\/gitee\.com\/api\/v5\/repos\/city\/opensz\/(issues|pulls)\?/)
      assert.equal(init.method, 'GET')
    }
    const data = init.body && JSON.parse(init.body)
    calls.push({ method: init.method, pathname, searchParams, data })
    if (init.method === 'GET') {
      assert.equal(searchParams.get('state'), 'all')
      const size = Number(searchParams.get('per_page'))
      const start = (Number(searchParams.get('page')) - 1) * size
      const source = target ? rows : pathname.endsWith('/pulls') ? pulls : issues
      return Response.json(source.slice(start, start + size))
    }
    if (init.method === 'POST') {
      assert.deepEqual(Object.keys(data).sort(), ['body', 'title'])
      const created = bot({ ...data, state: 'open' }, rows.length + 1)
      rows.push(created)
      return Response.json(created)
    }
    assert.equal(init.method, 'PATCH')
    const row = rows.find(r => r.number === Number(pathname.split('/').pop()))
    return Response.json(Object.assign(row, data))
  }
  return { fetchMock, calls, rows }
}

test('offline by default, strict flags and exact allowlist before any I/O', async () => {
  let calls = 0
  const run = options => mirror({ ...config, snapshot, ...options }, () => { calls++ })
  assert.deepEqual(await run({}), { dryRun: true, create: 2, update: 0 })
  await assert.rejects(run({ apply: true, remote: 'true' }))
  await assert.rejects(run({ remote: true }))
  await assert.rejects(run({ ...remote, repo: 'city/other' }))
  for (const allowedRepo of ['../x', 'x/..', 'a/b?x', 'a/%2f', 'a/b/c', 'a/b\n', 'a/b#x']) {
    await assert.rejects(run({ ...remote, allowedRepo }))
  }
  assert.equal(calls, 0)
})

test('inert issue text and reference-only PR, including same source number', () => {
  const attack = '@org/admin #12 \u202e\n```\n<!-- fake --> ![image](https://invalid) &#64;user'
  const [a, b] = plan({
    issues: [{ ...issue, number: '3', title: attack, body: attack.repeat(1000) }],
    pulls: [{ ...pull, title: attack, body: attack, head: { ref: 'UNTRUSTED' }, html_url: 'https://invalid' }]
  }).map(change => change.fields)
  assert.doesNotMatch(a.title + a.body, /[@#\u202e]|<!-- fake|&#64;/)
  assert.equal(a.body.match(/```/g).length, 2)
  assert.ok(a.body.length < 13000)
  assert.match(a.body, /:issue:3 -->/)
  assert.match(b.body, /:pull:3 -->/)
  assert.match(b.body, /city\/opensz\/pulls\/3` · merged/)
  assert.doesNotMatch(JSON.stringify(b), /org|image|invalid|UNTRUSTED|fake/)
  assert.equal(b.state, 'closed')
  assert.equal(plan({ issues: [{ ...issue, pull_request: {} }] }).length, 1)
})

test('only exact first-line bot markers on issues authorize updates', () => {
  const first = bot(plan({})[0].fields)
  const forged = [{ ...first, user: { id: 99 } }, { ...first, pull_request: {} },
    { ...first, body: 'quote\n' + first.body }]
  assert.equal(plan({ github: forged })[0].action, 'create')
  assert.throws(() => plan({ github: [first, { ...first, number: 2 }] }), /Duplicate/)
  assert.throws(() => plan({ github: [{ ...first, number: '1?x' }] }))
  assert.throws(() => plan({ issues: [{ ...issue, repository: { full_name: 'other/repo' } }] }))
  for (const number of [null, ['IF00'], '../3', '3\n@someone', '<!--']) {
    assert.throws(() => plan({ issues: [{ ...issue, number }] }))
  }
})

test('remote dry run reads all pages, overlaps cursor, skips stale records, deduplicates', async () => {
  const old = { ...issue, updated_at: '2025-12-31T23:59:59Z' }
  const github = [...Array(100).fill({}), bot(plan({})[0].fields)]
  const api = server({ issues: [...Array(100).fill(old), issue, issue],
    pulls: [...Array(100).fill({ ...pull, updated_at: old.updated_at }), pull, pull], github })
  assert.deepEqual(await mirror({ ...remote, since: updated_at }, api.fetchMock),
    { dryRun: true, create: 1, update: 0 })
  assert.equal(api.calls.length, 6)
  assert.ok(api.calls.every(c => c.method === 'GET'))
  assert.equal(api.calls[0].searchParams.get('since'), '2025-12-31T23:59:59.000Z')
  assert.equal(api.calls[5].searchParams.has('since'), false)
})

test('short page hints never select a destination, incomplete reads block all writes', async () => {
  const api = server({ ...snapshot, pulls: [] })
  const headers = { Link: '<https://invalid.example/steal>; rel="next"' }
  const read = async (url, init) => {
    const response = await api.fetchMock(url, init)
    if (!url.startsWith('https://api.github.com/')) return response
    if (url.includes('&page=1')) return Response.json([{ number: 1 }], { headers })
    return Response.json([bot(plan({})[0].fields)])
  }
  assert.equal((await mirror(remote, read)).create, 0)
  assert.equal(api.calls.at(-1).searchParams.get('page'), '2')
  await assert.rejects(mirror({ ...remote, apply: true }, (url, init) =>
    url.includes('&page=2') ? Response.json([], { headers }) : read(url, init)), /Incomplete/)
  assert.ok(api.calls.every(c => c.method === 'GET'))
})

test('create, close, rerun without writes, sync edits and reopen', async () => {
  const source = { ...snapshot, pulls: [{ ...pull }], issues: [{ ...issue }] }
  const api = server(source)
  const run = () => mirror({ ...remote, apply: true }, api.fetchMock)
  const first = await run()
  assert.ok(first.nextSince)
  assert.equal(first.create, 2)
  assert.equal(api.rows[1].state, 'closed')
  api.calls.length = 0
  await run()
  assert.ok(api.calls.every(c => c.method === 'GET'))
  Object.assign(source.issues[0], { body: 'edited', state: 'rejected' })
  source.pulls[0].state = 'open'
  assert.equal((await run()).update, 2)
  assert.equal(api.rows[0].state, 'closed')
  assert.match(api.rows[0].body, /edited/)
  assert.equal(api.rows[1].state, 'open')
  assert.equal(api.rows.length, 2)
})

test('partial close failure recovers via marker, no blind retry or leaked error', async () => {
  const api = server({ ...snapshot, issues: [] })
  const write = { ...remote, apply: true }
  await assert.rejects(mirror(write, (url, init) => {
    if (init.method === 'PATCH') throw new Error('private details')
    return api.fetchMock(url, init)
  }), { message: 'GitHub PATCH failed' })
  assert.equal((await mirror(write, api.fetchMock)).update, 1)
  assert.equal(api.rows.length, 1)
  assert.equal(api.rows[0].state, 'closed')
  await assert.rejects(mirror(write, () => new Response('private', { status: 302 })),
    { message: 'Gitee GET failed' })
})
