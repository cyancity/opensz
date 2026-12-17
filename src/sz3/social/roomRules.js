const encoder = new TextEncoder()
export const byteLength = text => encoder.encode(text).length
const between = (v, min, max) => Number.isFinite(v) && v >= min && v <= max
const int = (v, min, max) => Number.isInteger(v) && between(v, min, max)
const id = v => int(v, 1, Number.MAX_SAFE_INTEGER)
export const validName = v => int(v, 1, 32)
export const validToken = v => typeof v === 'string' && /^[A-Za-z0-9_-]{32}$/.test(v)

function record(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

// Check own data properties even for local input. In particular, don't serialize
// getters, toJSON hooks, inherited keys or arbitrary game objects.
function exact(obj, fields) {
  if (!record(obj) || Reflect.ownKeys(obj).length !== fields.length) return false
  return fields.every(key => {
    const prop = Object.getOwnPropertyDescriptor(obj, key)
    return prop?.enumerable && Object.hasOwn(prop, 'value')
  })
}

const stateFields = ['scene', 'x', 'y', 'z', 'yaw', 'pitch', 'look', 'height', 'pose',
  'car', 'gesture', 'left', 'right']

// A stationary roof camera is the only activity that needs an unchanged
// posture refreshed. The gesture is bound to this round of explicit consent.
export const rooftopSignal=s=>s.scene==='roof'&&!s.car&&s.gesture>=18&&s.gesture<=27
export const SIGNAL_PERIOD=240

export function validState(s) {
  if (!exact(s, stateFields) || !['street', 'roof', 'away'].includes(s.scene)) return false
  const roof = s.scene === 'roof'
  return between(s.x, roof ? -22 : -3000, roof ? 22 : 3000) &&
    between(s.z, roof ? -16 : -3000, roof ? 16 : 3000) &&
    between(s.y, roof ? -1 : -30, roof ? 20 : 300) &&
    between(s.yaw, -Math.PI, Math.PI) && between(s.pitch, -1.6, 1.6) &&
    int(s.look, 0, 29) && int(s.height, 140, 205) && int(s.pose, 0, 8) &&
    int(s.car, 0, 32) && int(s.gesture, 0, 31) && int(s.left, 0, 5) && int(s.right, 0, 12)
}

export function stateFrame(s) {
  if (!validState(s)) return null
  const state = Object.fromEntries(stateFields.map(key => [key, s[key]]))
  return JSON.stringify({ op: 'state', state })
}

const ice = /^[A-Za-z0-9+/]{4,256}$/
const decimal = /^\d+$/
function address(value) {
  if (/^[\da-f:]+$/i.test(value) && value.includes(':')) {
    try { return !!new URL('https://[' + value + ']/').hostname } catch { return false }
  }
  return /^(?:[\w-]{1,63}\.)+local$/i.test(value) ||
    (value.split('.').length === 4 &&
      value.split('.').every(part => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255))
}

function candidate(line, relay) {
  if (typeof line !== 'string' || line.length > 768 || !/^[ -~]*$/.test(line)) return false
  if (!line) return true
  const [base, component, protocol, priority, host, port, typ, kind, ...extra] = line.split(' ')
  if (!kind || !/^candidate:[a-zA-Z0-9+/]{1,32}$/.test(base) || !/^[12]$/.test(component) ||
      !/^(udp|tcp)$/i.test(protocol) || !decimal.test(priority) || Number(priority) > 4294967295 ||
      !address(host) || !decimal.test(port) || !int(Number(port), 1, 65535) || typ !== 'typ' ||
      !(kind === 'relay' || (!relay && kind === 'host')) || extra.length % 2) return false
  const seen = new Set()
  for (let i = 0; i < extra.length; i += 2) {
    const key = extra[i], v = extra[i + 1]
    if (seen.has(key)) return false
    seen.add(key)
    switch (key) {
      case 'raddr':
        if (relay ? !['0.0.0.0', '::'].includes(v) : !address(v)) return false
        break
      case 'rport':
        if (!decimal.test(v) || Number(v) > (relay ? 0 : 65535)) return false
        break
      case 'tcptype':
        if (!['active', 'passive', 'so'].includes(v)) return false
        break
      case 'ufrag':
        if (!ice.test(v)) return false
        break
      case 'generation': case 'network-id': case 'network-cost':
        if (!/^\d{1,10}$/.test(v)) return false
        break
      default: return false
    }
  }
  return true
}

const attributes = [
  /^a=(?:group:BUNDLE(?: \d{1,16})+|msid-semantic: *WMS[ \w*-]*|extmap-allow-mixed)$/,
  /^a=(?:ice-options:trickle(?: renomination)?|mid:\d{1,16}|sctp-port:\d+|max-message-size:\d+)$/,
  /^a=(?:sendrecv|recvonly|sendonly|inactive|rtcp-mux(?:-only)?|rtcp-rsize|end-of-candidates|bundle-only)$/,
  /^a=extmap:\d+(?:\/\w+)? (?:urn:|https?:\/\/)[^ ]+$/,
  /^a=msid:[\w-]+(?: [\w-]+)?$/,
  /^a=ssrc:\d+ (?:cname|msid):[\w+/-]+(?: [\w-]+)?$/,
  /^a=rtpmap:\d+ [\w-]+\/\d+(?:\/\d+)?$/,
  /^a=fmtp:\d+ [\w=; .,\/-]+$/,
  /^a=rtcp-fb:\d+ [\w -]+$/,
]

function description(sdp, type, relay) {
  if (typeof sdp !== 'string' || sdp.length > 12288) return false
  const lines = sdp.split(/\r?\n/)
  if (lines.at(-1) === '') lines.pop()
  if (lines[0] !== 'v=0' || lines.length > 160) return false
  const media = new Set()
  const session = new Set()
  let section = session, allowXR = false
  const complete = () => ['ice-ufrag', 'ice-pwd', 'fingerprint', 'setup'].every(
    key => session.has(key) || section.has(key))
  for (const line of lines.slice(1)) {
    if (!/^[ -~]{1,1024}$/.test(line)) return false
    if (line.startsWith('m=')) {
      if (media.size && !complete()) return false
      if (!/^m=(?:audio \d+ UDP\/TLS\/RTP\/SAVPF(?: \d+)+|application \d+ UDP\/DTLS\/SCTP webrtc-datachannel)$/.test(line)) return false
      const kind = line.split(' ')[0]
      if (media.has(kind)) return false
      media.add(kind)
      allowXR = kind === 'm=audio'
      section = new Set()
    } else if (allowXR && line === 'a=rtcp-xr:rcvr-rtt=all') {
      allowXR = false
    } else if (line.startsWith('a=candidate:')) {
      if (!media.size || !candidate(line.slice(2), relay)) return false
    } else if (/^a=(ice-ufrag|ice-pwd|fingerprint|setup):/.test(line)) {
      const key = line.slice(2, line.indexOf(':'))
      if (section.has(key)) return false
      section.add(key)
      if (!/^a=(?:ice-ufrag:[a-zA-Z0-9+/]{4,256}|ice-pwd:[a-zA-Z0-9+/]{22,256}|fingerprint:sha-256 (?:[\da-fA-F]{2}:){31}[\da-fA-F]{2})$/.test(line)
          && !(type === 'offer' ? line === 'a=setup:actpass' : /^a=setup:(active|passive)$/.test(line))) return false
    } else if (/^(?:o=- \d+ \d+ |c=|a=rtcp:\d+ )IN IP[46] [\da-fA-F:.]+$/.test(line)) {
      if (relay && !/ (?:0\.0\.0\.0|127\.0\.0\.1|::|::1)$/.test(line)) return false
    } else if (!/^(?:s=-|t=0 0|b=(AS|TIAS):\d+)$/.test(line) &&
               !attributes.some(pattern => pattern.test(line))) return false
  }
  return media.size > 0 && complete()
}

function signal(s, relay) {
  if (!record(s)) return false
  if (exact(s, ['type', 'sdp'])) {
    return ['offer', 'answer'].includes(s.type) && description(s.sdp, s.type, relay)
  }
  const fields = ['type', 'candidate', 'sdpMid', 'sdpMLineIndex']
  if (Object.hasOwn(s, 'usernameFragment')) fields.push('usernameFragment')
  return exact(s, fields) && s.type === 'candidate' && candidate(s.candidate, relay) &&
    (s.sdpMid === null || (typeof s.sdpMid === 'string' && /^\d{1,16}$/.test(s.sdpMid))) &&
    (s.sdpMLineIndex === null || int(s.sdpMLineIndex, 0, 7)) &&
    (!Object.hasOwn(s, 'usernameFragment') || s.usernameFragment === null ||
      (typeof s.usernameFragment === 'string' && ice.test(s.usernameFragment)))
}

function peerMessage(m, key, relay) {
  if (m.op === 'call') return exact(m, ['op', key, 'value']) && id(m[key]) &&
    ['ask', 'allow', 'deny', 'end'].includes(m.value)
  return m.op === 'signal' && exact(m, ['op', key, 'signal']) &&
    id(m[key]) && signal(m.signal, relay)
}

export function validCommand(m, relay) {
  if (!record(m) || typeof Object.getOwnPropertyDescriptor(m, 'op')?.value !== 'string') return false
  switch (m.op) {
    case 'ping': return exact(m, ['op', 'value']) && int(m.value, 0, 15)
    case 'allow': case 'deny': case 'kick': return exact(m, ['op', 'id']) && id(m.id)
    case 'refresh': case 'close': return exact(m, ['op'])
    default: return peerMessage(m, 'to', relay)
  }
}

function roster(m) {
  if (!id(m.host) || !Array.isArray(m.people) || !int(m.people.length, 1, 8)) return false
  const ids = new Set()
  for (const p of m.people) {
    if (!exact(p, ['id', 'name', 'online', 'state']) || !id(p.id) || ids.has(p.id) ||
        !validName(p.name) || typeof p.online !== 'boolean' ||
        !(p.state === null || (p.online && validState(p.state)))) return false
    ids.add(p.id)
  }
  return ids.has(m.host)
}

const errors = ['invalid', 'limit', 'waiting', 'forbidden', 'missing', 'joined', 'offline',
  'busy', 'consent', 'order']
const endings = ['left', 'closed', 'expired', 'timeout', 'denied', 'revoked', 'kicked',
  'full', 'busy', 'invalid', 'limit']
function serverMessage(m, relay) {
  if (!record(m) || !Object.hasOwn(m, 'op')) return false
  switch (m.op) {
    case 'welcome': {
      const fields = ['op', 'id', 'host', 'ticket', 'people']
      if (m.id === m.host) fields.push('invite')
      return exact(m, fields) && validToken(m.ticket) && id(m.id) && roster(m) &&
        (m.id !== m.host || (validToken(m.invite) && m.invite !== m.ticket)) &&
        m.people.some(p => p.id === m.id && p.online && p.state === null)
    }
    case 'roster': return exact(m, ['op', 'host', 'people']) && roster(m)
    case 'invite': return exact(m, ['op', 'invite']) && validToken(m.invite)
    case 'pending': return exact(m, ['op', 'id', 'name']) && id(m.id) && validName(m.name)
    case 'waiting': case 'cancelled': return exact(m, ['op', 'id']) && id(m.id)
    case 'state': return exact(m, ['op', 'id', 'state']) && id(m.id) && validState(m.state)
    case 'ping': return exact(m, ['op', 'from', 'value']) && id(m.from) && int(m.value, 0, 15)
    case 'error': case 'ended': return exact(m, ['op', 'code']) &&
      (m.op === 'error' ? errors : endings).includes(m.code)
    default: return peerMessage(m, 'from', relay)
  }
}

export function frameLimit(m) {
  if (m.op === 'roster' || m.op === 'welcome') return 16384
  if (m.op === 'state') return 768
  if (m.op === 'signal') return m.signal.type === 'candidate' ? 1024 : 16384
  return 512
}

// A parsed object alone cannot show duplicate keys. Count JSON member names
// before parsing and compare to the surviving keys (including escaped aliases).
export function readPacket(raw, relay) {
  if (typeof raw !== 'string' || raw.length > 16384 || byteLength(raw) > 16384) return null
  let m
  try { m = JSON.parse(raw) } catch { return null }
  if (!serverMessage(m, relay) || byteLength(raw) > frameLimit(m)) return null
  let count = 0
  for (const token of raw.matchAll(/"(?:[^"\\]|\\.)*"|:/g)) if (token[0] === ':') count++
  function keys(value) {
    if (value === null || typeof value !== 'object') return 0
    let n = Array.isArray(value) ? 0 : Object.keys(value).length
    for (const item of Object.values(value)) n += keys(item)
    return n
  }
  return keys(m) === count ? m : null
}
