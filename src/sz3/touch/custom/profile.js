// Pure storage boundary. The host owns the installation token and profile scope.
const version = 1
const pages = new Map([
  ['wide.walk', 'left right gesture view run car near2 near3'],
  ['tall.walk', 'left right gesture view run car near2 near3'],
  ['wide.drive', 'left right park horn car view'],
  ['tall.drive', 'left right park horn car view'],
  ['tall.assist', 'left horn car view'],
  ['wide.bicycle', 'left run right view car'],
  ['tall.bicycle', 'left run right view car']
])

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const only = (value, fields) => record(value) && Object.keys(value).every(k => fields.includes(k))
const distance = n => Number.isFinite(n) && n >= 0 && n <= 32768
export const validScale = n => Number.isFinite(n) && n >= .6 && n <= 1.3

export function layoutKey(device) {
  if (typeof device !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(device))
    throw new TypeError('Expected a local device token')
  return 'opensz-layout-v' + version + ':' + device
}

function validOverride(value) {
  if (!only(value, ['scale', 'anchor']) || !validScale(value.scale)) return false
  if (!Object.hasOwn(value, 'anchor')) return true
  const a = value.anchor
  return only(a, ['corner', 'dx', 'dy']) && ['bl', 'br', 'tl', 'tr'].includes(a.corner)
    && distance(a.dx) && distance(a.dy)
}

export function validProfile(device, profile) {
  return only(profile, ['version', 'device', 'pages']) && profile.version === version
    && profile.device === device && record(profile.pages)
    && Object.entries(profile.pages).every(([page, overrides]) =>
      pages.has(page) && only(overrides, pages.get(page).split(' '))
      && Object.values(overrides).every(validOverride))
}

export function readProfile(device, raw) {
  layoutKey(device)
  if (typeof raw === 'string' && raw.length <= 16384) {
    try {
      const profile = JSON.parse(raw)
      if (validProfile(device, profile)) return profile
    } catch { /* Truncated or corrupt. Do not write back on load. */ }
  }
  return {version, device, pages: {}}
}

export function resetPage(profile, page) {
  if (!pages.has(page)) throw new TypeError('Unknown touch page')
  const next = {...profile.pages}
  delete next[page]
  return {...profile, pages: next}
}
