/**
 * Node 20+  node mirror.mjs < snapshot.json  (offline, counts only)
 * Snapshot = { issues: [], pulls: [], github: [] } with raw API records.
 * Trusted server settings: MIRROR_ALLOWED_REPO=owner/name, MIRROR_BOT_ID
 * (numeric GitHub user ID of a dedicated bot), optional MIRROR_SINCE (ISO).
 * --remote reads APIs. Only --remote --apply writes. Use GITHUB_TOKEN
 * (issues only) and optionally GITEE_TOKEN (read only) on the server.
 * Serialize runs per repo. Persist nextSince externally only on success.
 * GitHub may notify subscribers. Never run workflows on mirrored input.
 */
import { pathToFileURL } from 'node:url'

const GITEE = 'https://gitee.com/api/v5'
const GITHUB = 'https://api.github.com'
const PAGE = 100

function check(ok, message = 'Invalid mirror data') {
  if (!ok) throw new Error(message)
}

function positiveId(value) {
  check(Number.isSafeInteger(value) && value > 0)
  return value
}

function time(value) {
  check(typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value))
  const ms = Date.parse(value)
  check(Number.isFinite(ms))
  return ms
}

function settings({ allowedRepo, repo = allowedRepo, botId, since }) {
  check(typeof repo === 'string' && repo === allowedRepo &&
    /^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,99}$/.test(repo) &&
    !repo.includes('..'), 'Repository not allowed')
  return { repo, botId: positiveId(botId), start: since == null ? 0 : time(since) }
}

// The title is plain text. Fence the description and neutralize delimiters,
// mentions, HTML, issue references and direction controls before rendering.
function plain(value, limit) {
  check(typeof value === 'string')
  return Array.from(value.slice(0, limit * 2).normalize('NFKC')
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]|[\p{Cc}\p{Cf}\p{Cs}]/gu, c => c === '\n' ? c : ' ')
    .replace(/[@#<&>`]/g, c => ({ '@': '(at)', '#': '№', '<': '‹', '&': '＆', '>': '›', '`': '’' })[c])
  ).slice(0, limit).join('').trim()
}

function render(repo, kind, item) {
  const pr = kind === 'pull'
  if (typeof item.number !== 'string') positiveId(item.number)
  const id = String(item.number)
  check(pr ? /^[1-9]\d{0,15}$/.test(id) && Number.isSafeInteger(Number(id))
    : /^[A-Z0-9]{1,32}$/.test(id))
  const state = item.state
  check((pr ? ['open', 'closed', 'merged'] : ['open', 'progressing', 'closed', 'rejected']).includes(state))
  const marker = `<!-- gitee-mirror:v1:${repo}:${kind}:${id} -->`
  const ref = `${repo}/${pr ? 'pulls' : 'issues'}/${id}`
  let title = `[Gitee ${pr ? 'PR' : 'Issue'} ${id}]`
  let body = `${marker}\nGitee \`${ref}\` · ${state}`
  body+='\n\n[前往 Gitee 原帖](https://gitee.com/'+ref+')'
  if (!pr) {
    title += ' ' + plain(item.title, 100).replace(/[^\p{L}\p{N} ,，。!?！？()-]/gu, ' ').replace(/ +/g, ' ').trim()
    body += '\n\n```text\n' + plain(item.body ?? '', 12000) + '\n```'
  }
  return { marker, title: title.trim(), body, state: ['open', 'progressing'].includes(state) ? 'open' : 'closed' }
}

function matches(issue, fields) {
  return issue.title === fields.title && issue.state === fields.state &&
    issue.body?.replace(/\r\n/g, '\n') === fields.body
}

export function planMirror(config, { issues, pulls, github }) {
  const { repo, botId, start } = settings(config)
  check([issues, pulls, github].every(Array.isArray))
  const index = new Map()
  for (const issue of github) {
    if (issue.pull_request || issue.user?.id !== botId || typeof issue.body !== 'string') continue
    const marker = issue.body.split(/\r?\n/, 1)[0]
    if (!marker.startsWith(`<!-- gitee-mirror:v1:${repo}:`)) continue
    const previous = index.get(marker)
    check(!previous || previous.number === issue.number, 'Duplicate mirror marker')
    positiveId(issue.number)
    index.set(marker, issue)
  }

  const latest = new Map()
  for (const [kind, rows] of [['issue', issues], ['pull', pulls]]) {
    for (const item of rows) {
      if (kind === 'issue' && item.pull_request) continue
      const source = kind === 'pull' ? item.base?.repo : item.repository
      check(source?.full_name == null || source.full_name === repo, 'Unexpected source repository')
      const updated = time(item.updated_at)
      if (updated < start) continue
      const { marker, ...fields } = render(repo, kind, item)
      if (updated > (latest.get(marker)?.updated ?? -Infinity)) latest.set(marker, { updated, fields })
    }
  }

  const changes = []
  for (const [marker, { fields }] of latest) {
    const old = index.get(marker)
    if (!old) changes.push({ action: 'create', fields })
    else if (!matches(old, fields)) {
      changes.push({ action: 'update', number: old.number, fields })
    }
  }
  return changes
}

export async function mirror(config, fetchImpl = globalThis.fetch) {
  const { repo, botId, start } = settings(config)
  const githubRepo=config.githubRepo==null?repo:settings({allowedRepo:config.githubRepo,botId}).repo
  const remote = config.remote === true
  const apply = config.apply === true
  check(!apply || remote, 'Writes require remote mode')
  let snapshot = config.snapshot
  const nextSince = new Date(Date.now() - 60000).toISOString()

  async function request(service, path, method = 'GET', data) {
    const github = service === GITHUB
    check(remote && (github || service === GITEE))
    check(method === 'GET' || (apply && github))
    const token = github ? config.githubToken : config.giteeToken
    const headers = { Accept: 'application/json' }
    if (token) headers.Authorization = (github ? 'Bearer ' : 'token ') + token
    if (data) headers['Content-Type'] = 'application/json'
    try {
      const res = await fetchImpl(`${service}/repos/${github?githubRepo:repo}/${path}`, {
        method, headers, redirect: 'error', credentials: 'omit',
        signal: AbortSignal.timeout(30000), body: data && JSON.stringify(data)
      })
      check(res.ok && !res.redirected)
      return { value: await res.json(), headers: res.headers }
    } catch {
      throw new Error(`${github ? 'GitHub' : 'Gitee'} ${method} failed`)
    }
  }

  async function list(service, path, extra = '') {
    const rows = []
    for (let page = 1; page <= 1000; page++) {
      const { value: batch, headers } = await request(service, `${path}?state=all&per_page=${PAGE}&page=${page}${extra}`)
      check(Array.isArray(batch) && batch.length <= PAGE)
      // A server can cap per_page. Use only hints, never fetch a response URL.
      const more = /\brel="?next\b/i.test(headers.get('link')) || Number(headers.get('total_page')) > page
      check(batch.length || !more, 'Incomplete pagination')
      rows.push(...batch)
      if (!more && batch.length < PAGE) return rows
    }
    throw new Error('Pagination limit reached')
  }

  if (remote) {
    check(typeof config.githubToken === 'string' && config.githubToken.trim(), 'Missing server token')
    check(!start || start <= Date.now(), 'Future cursor')
    const since = start ? '&since=' + encodeURIComponent(new Date(start - 1000).toISOString()) : ''
    snapshot = {
      issues: await list(GITEE, 'issues', '&sort=updated&direction=asc' + since),
      // Pulls may not support since. Filter by updated_at locally.
      pulls: await list(GITEE, 'pulls'),
      github: await list(GITHUB, 'issues', '&sort=created&direction=asc')
    }
  }
  const changes = planMirror(config, snapshot)
  let create = 0
  for (const change of changes) {
    const isNew = change.action === 'create'
    if (isNew) create++
    if (!apply) continue
    const { title, body, state } = change.fields
    let id = change.number
    if (isNew) {
      const { value: created } = await request(GITHUB, 'issues', 'POST', { title, body })
      check(created.user?.id === botId && !created.pull_request &&
        matches(created, { title, body, state: 'open' }), 'Unexpected created issue')
      id = positiveId(created.number)
      if (state === 'open') continue
    }
    const { value: saved } = await request(GITHUB, `issues/${id}`, 'PATCH', change.fields)
    check(saved.number === id && saved.user?.id === botId && !saved.pull_request &&
      matches(saved, change.fields), 'Issue update not confirmed')
  }
  return { dryRun: !apply, create, update: changes.length - create, ...(apply && { nextSince }) }
}

async function main(args) {
  check(args.length === 0 || (args[0] === '--remote' &&
    (args.length === 1 || (args.length === 2 && args[1] === '--apply'))), 'Invalid flags')
  const env = process.env
  const config = { githubRepo:env.MIRROR_GITHUB_REPO, allowedRepo: env.MIRROR_ALLOWED_REPO, botId: Number(env.MIRROR_BOT_ID), since: env.MIRROR_SINCE }
  if (args.length) {
    Object.assign(config, { remote: true, apply: args.length === 2,
      githubToken: env.GITHUB_TOKEN, giteeToken: env.GITEE_TOKEN })
  } else {
    check(!process.stdin.isTTY, 'Provide a snapshot on stdin')
    let input = ''
    process.stdin.setEncoding('utf8')
    for await (const chunk of process.stdin) input += chunk
    config.snapshot = JSON.parse(input)
  }
  console.log(JSON.stringify(await mirror(config)))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(() => {
    console.error('Mirror failed. Check flags, server settings, input and API access. Keep the previous cursor.')
    process.exitCode = 1
  })
}
