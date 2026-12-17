const PREFIX = 'SZ1_'
const TEXT_LIMIT = 6144
const PACKED_LIMIT = Math.floor((TEXT_LIMIT - PREFIX.length) * 3 / 4) - 4
const BYTE_LIMIT = 16384
const INVALID = '邀请串无效，请重新复制。'
const EXPIRED = '邀请已过期，请重新邀请。'
const expired = Symbol()

function check(ok) {
  if (!ok) throw new Error(INVALID)
}

function fields(value, required, optional = []) {
  check(value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype)
  const keys = Reflect.ownKeys(value)
  check(required.every(k => keys.includes(k)))
  for (const key of keys) {
    check(required.includes(key) || optional.includes(key))
    const d = Object.getOwnPropertyDescriptor(value, key)
    check(d.enumerable && 'value' in d)
  }
}

function number(text, min, max) {
  check(typeof text === 'string' && /^(0|[1-9]\d{0,9})$/.test(text))
  const n = Number(text)
  check(n >= min && n <= max)
  return n
}

// Only direct unicast destinations. No DNS, zone IDs, IPv4 aliases or embedded IPv4.
function address(ip) {
  if (!ip.includes(':')) {
    const octets = ip.split('.')
    check(octets.length === 4)
    const [a, b, c, d] = octets.map(part => number(part, 0, 255))
    check(a > 0 && a < 224 && a !== 127 && !(a === 169 && b === 254))
    // Without a subnet mask, conservatively exclude common directed broadcasts.
    check(!(a === 192 && b === 0 && c === 0) && d !== 255)
    return 'IP4'
  }
  const halves = ip.split('::')
  check(halves.length <= 2)
  const parts = halves.flatMap(half => half ? half.split(':') : [])
  check(parts.every(part => /^[\da-f]{1,4}$/i.test(part)))
  check(halves.length === 1 ? parts.length === 8 : parts.length < 8)
  const [first, second] = ip.split(':', 2).map(part => parseInt(part || '0', 16))
  check((first >= 0x2000 && first < 0x4000) || (first & 0xfe00) === 0xfc00)
  check(first !== 0x2002 && !(first === 0x2001 && second === 0))
  return 'IP6'
}

function candidate(line, ufrag) {
  const [foundation, component, transport, priority, host, port, typ, kind, ...rest] = line.split(' ')
  check(/^[A-Za-z0-9+/]{1,32}$/.test(foundation) && component === '1')
  check(typ === 'typ' && (kind === 'host' || kind === 'srflx'))
  number(priority, 1, 0x7fffffff)
  const mdns = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.local$/i.test(host)
  if (mdns) check(kind === 'host')
  const family = mdns ? null : address(host)
  const udp = transport.toLowerCase() === 'udp'
  if (udp) number(port, 1024, 65535)
  else check(transport.toLowerCase() === 'tcp' && kind === 'host' && port === '9')

  const seen = new Set()
  check(rest.length % 2 === 0)
  for (let i = 0; i < rest.length; i += 2) {
    const key = rest[i], value = rest[i + 1]
    check(!seen.has(key))
    seen.add(key)
    switch (key) {
      case 'raddr': {
        check(kind === 'srflx' && i === 0 && rest[2] === 'rport')
        if (value === (family === 'IP4' ? '0.0.0.0' : '::')) check(rest[3] === '0')
        else {
          check(address(value) === family)
          number(rest[3], 1024, 65535)
        }
        i += 2
        break
      }
      case 'tcptype': check(!udp && value === 'active'); break
      case 'ufrag': check(value === ufrag); break
      case 'generation': number(value, 0, 0xffffffff); break
      case 'network-id': number(value, 0, 65535); break
      case 'network-cost': number(value, 0, 999); break
      default: check(false)
    }
  }
  check(udp || seen.has('tcptype'))
  return udp && !mdns ? port + ' IN ' + family + ' ' + host : null
}

function one(lines, prefix, required = true) {
  const matches = lines.filter(line => line.startsWith(prefix))
  check(matches.length === 1 || (!required && !matches.length))
  return matches[0]?.slice(prefix.length)
}

const sessionExtras = [
  /^a=extmap-allow-mixed$/,
  /^a=msid-semantic: *WMS(?: [\w{}.-]+| \*)* *$/,
]
const mediaExtras = [
  /^a=ice-options:trickle(?: renomination)?$/,
  /^a=end-of-candidates$/,
  /^a=bundle-only$/,
]
const audioExtras = [
  // Chromium emits this specific RTCP XR report on the audio section.
  /^a=rtcp-xr:rcvr-rtt=all$/,
  /^a=(?:sendrecv|recvonly|sendonly|inactive|rtcp-mux|rtcp-rsize|rtcp-mux-only|extmap-allow-mixed)$/,
  /^a=extmap:\d{1,3}(?:\/(?:recvonly|sendonly|sendrecv))? (?:urn:|https?:\/\/)[\w.:/#-]+(?: vad=on)?$/,
  /^a=ssrc:\d{1,10} cname:[\w+/.=-]+$/,
  /^a=(?:ssrc:\d{1,10} )?msid:[\w{}.-]+(?: [\w{}.-]+)?$/,
  /^a=(?:fmtp|rtcp-fb):\d{1,3} [\w .;=+\/-]+$/,
  /^a=(?:maxptime|ptime):\d{1,4}$/,
]

const voiceCodec = /^(?:opus\/48000(?:\/2)?|(?:PCMU|PCMA|G722|iLBC)\/8000|ISAC\/(?:16000|32000))$/i
const auxiliaryCodec = /^(?:red\/48000(?:\/2)?|(?:CN|telephone-event)\/(?:8000|16000|32000|48000))$/i

function validateMedia(lines, type, endpoints, defaults) {
  const [kind, port, proto, ...formats] = lines[0].split(' ')
  const audio = kind === 'm=audio'
  if (audio) {
    check(proto === 'UDP/TLS/RTP/SAVPF' && formats.length > 0 && new Set(formats).size === formats.length)
    formats.forEach(pt => number(pt, 0, 127))
    check(lines.includes('a=rtcp-mux'))
  } else {
    check(kind === 'm=application' && proto === 'UDP/DTLS/SCTP' && formats.join(' ') === 'webrtc-datachannel')
    number(one(lines, 'a=sctp-port:'), 1, 65535)
    const size = one(lines, 'a=max-message-size:', false)
    if (size !== undefined) number(size, 0, 0xffffffff)
  }
  const bundled = lines.includes('a=bundle-only')
  if (bundled) check(port === '0' && type === 'offer')
  else if (port !== '9') number(port, 1024, 65535)
  defaults.push(port + ' ' + one(lines, 'c='))
  if (audio) {
    const rtcp = one(lines, 'a=rtcp:', false)
    if (rtcp !== undefined) defaults.push(rtcp)
  }

  const mid = one(lines, 'a=mid:')
  const ufrag = one(lines, 'a=ice-ufrag:')
  const pwd = one(lines, 'a=ice-pwd:')
  const fingerprint = one(lines, 'a=fingerprint:')
  const setup = one(lines, 'a=setup:')
  check(/^\d{1,4}$/.test(mid))
  check(/^[a-zA-Z0-9+/]{4,256}$/.test(ufrag) && /^[a-zA-Z0-9+/]{22,256}$/.test(pwd))
  check(/^sha-256 (?:[\da-f]{2}:){31}[\da-f]{2}$/i.test(fingerprint))
  check(type === 'offer' ? setup === 'actpass' : /^(active|passive)$/.test(setup))

  let codec = false
  const mapped = new Set()
  for (const line of lines.slice(1)) {
    if (/^(?:c=|a=(?:mid|ice-ufrag|ice-pwd|fingerprint|setup):)/.test(line)) continue
    if (line.startsWith('a=candidate:')) {
      check(endpoints.length < 32)
      endpoints.push(candidate(line.slice(12), ufrag))
    } else if (mediaExtras.some(re => re.test(line))) continue
    else if (!audio) check(/^a=(?:sctp-port|max-message-size):/.test(line))
    else if (line.startsWith('a=rtpmap:')) {
      const match = /^a=rtpmap:(\d{1,3}) (.+)$/.exec(line)
      check(match && formats.includes(match[1]) && !mapped.has(match[1]))
      mapped.add(match[1])
      if (voiceCodec.test(match[2])) codec = true
      else check(auxiliaryCodec.test(match[2]))
    } else check(line.startsWith('a=rtcp:') || audioExtras.some(re => re.test(line)))
  }
  check(!audio || (codec && mapped.size === formats.length))
  return { kind, mid, bundled }
}

function validateSdp(type, sdp) {
  check(type === 'offer' || type === 'answer')
  check(typeof sdp === 'string' && sdp.length <= 14336)
  const lines = sdp.split(/\r?\n/)
  if (lines.at(-1) === '') lines.pop()
  check(lines.length <= 256 && lines.every(line => /^[ -~]{1,1024}$/.test(line)))
  check(lines[0] === 'v=0' && /^o=- \d{1,20} \d{1,20} IN IP4 127\.0\.0\.1$/.test(lines[1]))
  check(lines[2] === 's=-' && lines[3] === 't=0 0')
  const sections = lines.reduce((out, line, i) => {
    if (line.startsWith('m=')) out.push(i)
    return out
  }, [])
  check(sections.length === 2)
  const session = lines.slice(4, sections[0])
  const group = one(session, 'a=group:BUNDLE ')
  check(session.every(line => line.startsWith('a=group:BUNDLE ') || sessionExtras.some(re => re.test(line))))
  const endpoints = [], defaults = []
  const [a, b] = sections.map((start, i) =>
    validateMedia(lines.slice(start, sections[i + 1]), type, endpoints, defaults))
  check(a.kind !== b.kind && a.mid !== b.mid && !a.bundled && group === a.mid + ' ' + b.mid)
  // ICE gathering may replace the placeholder m=/c= and RTCP defaults with a real candidate.
  check(endpoints.length > 0)
  for (const target of defaults) {
    check(/^(?:0|9) IN (?:IP4 0\.0\.0\.0|IP6 ::)$/.test(target) || endpoints.includes(target))
  }
}

function validate(value, now, encoding) {
  if (encoding) fields(value, ['description', 'name'], ['id', 'expires'])
  else fields(value, ['description', 'name', 'id', 'expires'])
  const { description, name } = value
  fields(description, ['type', 'sdp'])
  const { type, sdp } = description
  let { id, expires } = value
  if (encoding && !Object.hasOwn(value, 'id')) {
    const bytes = crypto.getRandomValues(new Uint8Array(16))
    id = Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('')
  }
  if (encoding && !Object.hasOwn(value, 'expires')) expires = now + 120000
  check(typeof id === 'string' && /^[0-9a-f]{32}$/.test(id))
  check(Number.isInteger(name) && name >= 1 && name <= 32)
  check(Number.isSafeInteger(now) && now >= 0 && Number.isSafeInteger(expires) && expires > 0)
  check(expires - now <= (encoding ? 120000 : 300000))
  validateSdp(type, sdp)
  if (expires <= now) throw expired
  return { description: { type, sdp }, id, name, expires }
}

// Feed small chunks so an oversized expansion can be cancelled before the entire input inflates.
async function transform(input, stream, limit) {
  let offset = 0
  const reader = new ReadableStream({
    pull(controller) {
      if (offset >= input.length) return controller.close()
      controller.enqueue(input.subarray(offset, offset + 256))
      offset += 256
    },
  }).pipeThrough(stream).getReader()
  const out = new Uint8Array(limit)
  let used = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return out.subarray(0, used)
    if (used + value.length > limit) {
      await reader.cancel()
      check(false)
    }
    out.set(value, used)
    used += value.length
  }
}

// Raw DEFLATE lacks a checksum. CRC covers the exact compressed bytes, including padding.
function crc32(bytes) {
  let crc = -1
  for (const byte of bytes) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  return ~crc >>> 0
}

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

export async function encodeInvite(value) {
  try {
    const data = validate(value, Date.now(), true)
    const input = new TextEncoder().encode(JSON.stringify(data))
    check(input.length <= BYTE_LIMIT)
    const packed = await transform(input, new CompressionStream('deflate-raw'), PACKED_LIMIT)
    const frame = new Uint8Array(4 + packed.length)
    new DataView(frame.buffer).setUint32(0, crc32(packed))
    frame.set(packed, 4)
    const text = PREFIX + base64url(frame)
    check(text.length <= TEXT_LIMIT)
    return text
  } catch (error) {
    throw new Error(error === expired ? EXPIRED : INVALID)
  }
}

export async function decodeInvite(text, now = Date.now()) {
  try {
    check(typeof text === 'string' && text.length <= TEXT_LIMIT && text.startsWith(PREFIX))
    const body = text.slice(PREFIX.length)
    check(/^[\w-]+$/.test(body))
    const raw = atob(body.replaceAll('-', '+').replaceAll('_', '/'))
    const frame = Uint8Array.from(raw, c => c.charCodeAt(0))
    check(frame.length > 4 && base64url(frame) === body)
    const packed = frame.subarray(4)
    check(new DataView(frame.buffer).getUint32(0) === crc32(packed))
    const bytes = await transform(packed, new DecompressionStream('deflate-raw'), BYTE_LIMIT)
    const json = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
    const data = validate(JSON.parse(json), now, false)
    check(json === JSON.stringify(data))
    return data
  } catch (error) {
    throw new Error(error === expired ? EXPIRED : INVALID)
  }
}
