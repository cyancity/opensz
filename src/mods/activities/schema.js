import {validateMod} from '../modSchema.js'

// API 2 is a route-only profile. Template names and parameters are closed
// vocabulary. Never forward the work to the API 1 runner.
export const ACTIVITY_API = 2
export const ACTIVITY_LIMIT = 128 * 1024
const gestures = ['wave','like','heart','clap','selfie','dance','call','stretch','crouch','sit']
const templates = ['checkIn','gesture','photo','companion','wavePair']
const grants = ['missions','activities']
const freeze = Object.freeze

function invalid(code) {
  throw new TypeError(code)
}

// Data from a bounded JSON parser only. Do not invoke getters or coerce values.
function read(obj, key) {
  const d = Object.getOwnPropertyDescriptor(obj, key)
  if (!d?.enumerable || !Object.hasOwn(d, 'value') || d.value === undefined) invalid('activity.field')
  return d.value
}

function record(obj, required, optional = []) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj) ||
      Object.getPrototypeOf(obj) !== Object.prototype) invalid('activity.object')
  const out = Object.create(null)
  for (const key of required) out[key] = read(obj, key)
  for (const key of optional) if (Object.hasOwn(obj, key)) out[key] = read(obj, key)
  if (Reflect.ownKeys(obj).length !== Object.keys(out).length) invalid('activity.fields')
  return out
}

function list(input, max, parse, min = 1) {
  if (!Array.isArray(input) || Object.getPrototypeOf(input) !== Array.prototype ||
      input.length < min || input.length > max || Reflect.ownKeys(input).length !== input.length + 1)
    invalid('activity.list')
  return freeze(Array.from({length: input.length}, (_, i) => parse(read(input, i), i)))
}

function index(n, length) {
  if (!Number.isInteger(n) || n < 0 || n >= length) invalid('activity.index')
  return n === 0 ? 0 : n
}

function binding(row, missions) {
  const b = record(row, ['mission','step','template'], ['gesture','solo'])
  const mission = index(b.mission, missions.length)
  const step = index(b.step, missions[mission].steps.length)
  const {template} = b
  if (!templates.includes(template)) invalid('activity.template')
  const out = {mission, step, template}
  if (template === 'gesture') {
    if (!gestures.includes(b.gesture)) invalid('activity.gesture')
    out.gesture = b.gesture
  }
  if (template === 'companion' || template === 'wavePair' && b.solo !== undefined) {
    if (!gestures.includes(b.solo)) invalid('activity.solo')
    out.solo = b.solo
  }
  if (Object.keys(b).length !== Object.keys(out).length) invalid('activity.parameters')
  return freeze(out)
}

// The base validator already excludes punctuation used for paths, markup,
// scripts and URLs. Also exclude full stop/IDN domain separators between words.
function screen(text) {
  if (/[\p{L}\p{N}]。[^\s，。、！？《》【】]/u.test(text) ||
      /(?:javascript|vbscript|eval|onmessage|onclick|onfocus|onmouseover|alert|fetch|function|import|require|localstorage|documentcookie|windowlocation)/i
        .test(text.replace(/[^a-z0-9]/gi, ''))) invalid('activity.text')
  return text
}

function withinLimit(text) {
  if (typeof text !== 'string' || text.length > ACTIVITY_LIMIT ||
      new TextEncoder().encode(text).length > ACTIVITY_LIMIT) invalid('activity.size')
}

export function normalizeActivity(input) {
  const v = record(input, ['api','id','title','permissions','missions','activities'])
  if (v.api !== ACTIVITY_API) invalid('activity.api')
  const permissions = list(v.permissions, 2, p => p)
  if (!grants.every(p => permissions.includes(p))) invalid('activity.permissions')

  // Reuse the exact workshop ID, text, coordinate and route limits only after
  // checking the complete v2 envelope. No spreading or stripping unknown keys.
  let base
  try {
    base = validateMod({api:1, id:v.id, title:v.title, permissions:['missions'], missions:v.missions})
  } catch {
    invalid('activity.missions')
  }
  const missions = freeze(base.missions.map(m => freeze({
    title: screen(m.title),
    steps: freeze(m.steps.map(s => freeze({x:s.x || 0, z:s.z || 0, text:screen(s.text)}))),
  })))
  const seen = new Set()
  const rows = list(v.activities, 16, row => {
    const b = binding(row, missions)
    const key = b.mission * 16 + b.step
    if (seen.has(key)) invalid('activity.duplicate')
    seen.add(key)
    return b
  })
  const activities = freeze([...rows].sort((a,b) => a.mission-b.mission || a.step-b.step))
  const work = freeze({api:ACTIVITY_API, id:screen(base.id), title:screen(base.title),
    permissions:freeze([...grants]), missions, activities})
  withinLimit(JSON.stringify(work))
  return work
}

export function parseActivity(source) {
  withinLimit(source)
  let input
  try {
    input = JSON.parse(source.replace(/^\uFEFF/, ''))
  } catch {
    invalid('activity.json')
  }
  return normalizeActivity(input)
}

// Validate the saved entry even for a missing or replaced card. Only a valid
// but stale entry may be skipped without protecting the file from writes.
export function matchActivitySave(input, work, mission) {
  const v = record(input, ['version','work','mission'], ['steps','completed'])
  const saved = normalizeActivity(v.work)
  const n = saved.missions[index(v.mission, saved.missions.length)].steps.length
  let completed
  if (v.version === 1 && v.completed === undefined) {
    let count = 0
    const flags = list(v.steps, n, (flag, i) => {
      if (typeof flag !== 'boolean' || flag && i !== count) invalid('activity.prefix')
      if (flag) count++
      return flag
    })
    if (flags.length !== n) invalid('activity.prefix')
    completed = Array.from({length:count}, (_,i) => i)
  } else if (v.version === 2 && v.steps === undefined) {
    completed = list(v.completed, n, (value,i) => {
      if (value !== i) invalid('activity.prefix')
      return i
    }, 0)
  } else invalid('activity.save')
  if (!work || v.mission !== mission) return null
  const current = normalizeActivity(work)
  if (JSON.stringify(saved) !== JSON.stringify(current)) return null
  return freeze({version:2, work:current, mission, completed:freeze(completed)})
}

export function upgradeActivitySave(input, work, mission = 0) {
  const save = matchActivitySave(input, work, mission)
  if (!save) invalid('activity.mismatch')
  return save
}
