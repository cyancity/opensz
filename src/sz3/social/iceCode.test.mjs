import test from 'node:test'
import assert from 'node:assert/strict'
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib'
import { decodeInvite, encodeInvite } from './iceCode.js'

const invalid = { name: 'Error', message: '邀请串无效，请重新复制。' }
const expired = { name: 'Error', message: '邀请已过期，请重新邀请。' }
const id = '0123456789abcdef0123456789abcdef'
const mdns = '11111111-2222-4333-8444-555555555555.local'
const host = 'a=candidate:123456789 1 udp 2122260223 ' + mdns +
  ' 50123 typ host generation 0 ufrag Ab9+ network-cost 999'
const reflexive = 'a=candidate:987654321 1 udp 1686052607 203.0.113.7 51234 typ srflx ' +
  'raddr 0.0.0.0 rport 0 generation 0 ufrag Ab9+ network-id 1 network-cost 10'

function invite(type = 'offer') {
  const transport = [
    'a=ice-ufrag:Ab9+',
    'a=ice-pwd:' + 'x'.repeat(24),
    'a=ice-options:trickle',
    'a=fingerprint:sha-256 ' + Array(32).fill('AB').join(':'),
    'a=setup:' + (type === 'offer' ? 'actpass' : 'active'),
  ]
  const sdp = [
    'v=0',
    'o=- 1234567890123456789 2 IN IP4 127.0.0.1',
    's=-',
    't=0 0',
    'a=group:BUNDLE 0 1',
    'a=extmap-allow-mixed',
    'a=msid-semantic: WMS 11111111-2222-4333-8444-555555555555',
    'm=audio 9 UDP/TLS/RTP/SAVPF 111 63 9 0 8 13 110 126',
    'c=IN IP4 0.0.0.0',
    'a=rtcp:9 IN IP4 0.0.0.0',
    host,
    ...transport,
    'a=mid:0',
    'a=extmap:1 urn:ietf:params:rtp-hdrext:ssrc-audio-level',
    'a=extmap:2 http://www.webrtc.org/experiments/rtp-hdrext/abs-send-time',
    'a=extmap:3 http://www.ietf.org/id/draft-holmer-rmcat-transport-wide-cc-extensions-01',
    'a=extmap:4 urn:ietf:params:rtp-hdrext:sdes:mid',
    'a=sendrecv',
    'a=msid:- 55555555-4444-4333-8222-111111111111',
    'a=rtcp-mux',
    'a=rtcp-rsize',
    'a=rtpmap:111 opus/48000/2',
    'a=rtcp-fb:111 transport-cc',
    'a=fmtp:111 minptime=10;useinbandfec=1',
    'a=rtpmap:63 red/48000/2',
    'a=fmtp:63 111/111',
    'a=rtpmap:9 G722/8000',
    'a=rtpmap:0 PCMU/8000',
    'a=rtpmap:8 PCMA/8000',
    'a=rtpmap:13 CN/8000',
    'a=rtpmap:110 telephone-event/48000',
    'a=rtpmap:126 telephone-event/8000',
    'a=ssrc:4177777777 cname:ABCD+FGHI/JKLM12',
    'a=ssrc:4177777777 msid:- 55555555-4444-4333-8222-111111111111',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'c=IN IP4 0.0.0.0',
    ...transport,
    'a=mid:1',
    'a=sctp-port:5000',
    'a=max-message-size:262144',
    '',
  ].join('\r\n')
  return { description: { type, sdp }, id, name: 32, expires: Date.now() + 120000 }
}

// Independent framing lets tests exercise decoding without relying on the encoder's guards.
function frame(packed) {
  const head = Buffer.alloc(4)
  head.writeUInt32BE(crc32(packed))
  return 'SZ1_' + Buffer.concat([head, packed]).toString('base64url')
}

function pack(value) {
  return frame(deflateRawSync(JSON.stringify(value)))
}

function replace(before, after, type) {
  const value = invite(type)
  const sdp = value.description.sdp.replace(before, after)
  assert.notEqual(sdp, value.description.sdp)
  value.description.sdp = sdp
  return value
}

async function rejectBoth(value) {
  await assert.rejects(encodeInvite(value), invalid)
  await assert.rejects(decodeInvite(pack(value)), invalid)
}

async function roundTrip(value) {
  const text = await encodeInvite(value)
  assert.match(text, /^SZ1_[a-zA-Z0-9_-]+$/)
  assert.ok(text.length <= 6144)
  assert.deepEqual(await decodeInvite(text), value)
  return text
}

test('Chromium 风格音频和数据 offer / answer，独立验证线格式', async () => {
  for (const type of ['offer', 'answer']) {
    const value = invite(type)
    const text = await roundTrip(value)
    const bytes = Buffer.from(text.slice(4), 'base64url')
    assert.equal(bytes.readUInt32BE(), crc32(bytes.subarray(4)))
    assert.deepEqual(JSON.parse(inflateRawSync(bytes.subarray(4))), value)
  }
  await roundTrip(replace(/\r\n/g, '\n'))
  const dataFirst = replace('BUNDLE 0 1', 'BUNDLE 1 0')
  dataFirst.description.sdp = dataFirst.description.sdp.replace(/(m=audio[\s\S]+)(m=application[\s\S]+)/, '$2$1')
  await roundTrip(dataFirst)
  await roundTrip(replace(/a=setup:active/g, 'a=setup:passive', 'answer'))
  await roundTrip(replace('m=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'm=application 0 UDP/DTLS/SCTP webrtc-datachannel\r\na=bundle-only'))
})

test('仅音频段接收 Chromium 的固定 RTCP XR 属性，拒绝附带值和跨段使用', async () => {
  const xr = 'a=rtcp-xr:rcvr-rtt=all'
  for (const type of ['offer', 'answer']) {
    await roundTrip(replace('a=rtcp-rsize', xr, type))
    for (const suffix of [' ', ':1000', ' extra', '\r\na=other:value']) {
      await rejectBoth(replace('a=rtcp-rsize', xr + suffix, type))
    }
    await rejectBoth(replace('a=max-message-size:262144', xr, type))
    await rejectBoth(replace('a=extmap-allow-mixed', xr, type))
  }
})

test('省略 id 和 expires 时生成随机 16 字节与两分钟期限，不更改输入', async () => {
  const input = Object.freeze({ description: Object.freeze(invite().description), name: 1 })
  const before = Date.now()
  const a = await decodeInvite(await encodeInvite(input))
  const b = await decodeInvite(await encodeInvite(input))
  assert.match(a.id, /^[0-9a-f]{32}$/)
  assert.notEqual(a.id, b.id)
  assert.equal(a.name, 1)
  assert.ok(a.expires >= before + 120000 && a.expires <= Date.now() + 120000)
})

test('时间按毫秒严格检查，接收上限五分钟，到期瞬间失效', async () => {
  const value = invite()
  const text = await encodeInvite(value)
  const end = value.expires
  for (const delta of [1, 300000]) assert.deepEqual(await decodeInvite(text, end - delta), value)
  for (const now of [end, end + 1]) await assert.rejects(decodeInvite(text, now), expired)
  for (const now of [end - 300001, NaN, -1, 1.5, null, '0']) await assert.rejects(decodeInvite(text, now), invalid)
  await assert.rejects(encodeInvite({ ...value, expires: Date.now() }), expired)
  await assert.rejects(encodeInvite({ ...value, expires: Date.now() + 180000 }), invalid)
})

test('字段类型、额外字段、重复键和非数据属性均拒绝', async () => {
  const value = invite()
  for (const name of [0, 33, '1', 1.5, null, true]) await rejectBoth({ ...value, name })
  for (const id of ['a'.repeat(31), 'A'.repeat(32), 'z'.repeat(32), 5, null]) await rejectBoth({ ...value, id })
  for (const expires of [0, -1, 1.5, '123', null]) await rejectBoth({ ...value, expires })
  for (const description of [null, [], { ...value.description, extra: true },
    { ...value.description, type: 'pranswer' }, { type: 'offer', sdp: {} }]) {
    await rejectBoth({ ...value, description })
  }
  await rejectBoth({ ...value, extra: 1 })
  await assert.rejects(encodeInvite({ ...value, [Symbol()]: 1 }), invalid)
  await assert.rejects(encodeInvite({ ...value, get name() { throw new Error('内部异常') } }), invalid)
  await assert.rejects(decodeInvite(pack({ description: value.description, name: 1 })), invalid)
  const json = JSON.stringify(value).replace('"name":32', '"name":1,"name":32')
  await assert.rejects(decodeInvite(frame(deflateRawSync(json))), invalid)
})

test('仅接受规范短串，拒绝链接、空白、截断、误码、错误压缩及异常 UTF-8', async () => {
  const code = await encodeInvite(invite())
  const change = code[20] === 'A' ? 'B' : 'A'
  for (const bad of [null, 1, {}, '', 'SZ1_', 'A'.repeat(6145), 'SZ1_' + 'A'.repeat(6141),
    'https://example.invalid/' + code, '#' + code, ' ' + code, code + '\n', code + '=', code + '/',
    code.slice(0, -1), code.slice(0, 20) + change + code.slice(21), frame(Buffer.of(255)),
    frame(deflateRawSync(Buffer.of(255))), frame(deflateRawSync('[]')), frame(deflateRawSync('{'))]) {
    await assert.rejects(decodeInvite(bad), invalid)
  }
})

test('限制解压与编码体积', async () => {
  const bomb = frame(deflateRawSync('x'.repeat(256 * 1024)))
  assert.ok(bomb.length < 6144)
  await assert.rejects(decodeInvite(bomb), invalid)
  await assert.rejects(encodeInvite(replace(host, host.repeat(120))), invalid)
  const random = Array.from({ length: 16 }, () =>
    'a=fmtp:111 ' + Buffer.from(crypto.getRandomValues(new Uint8Array(384))).toString('base64url'))
  await assert.rejects(encodeInvite(replace(host, [host, ...random].join('\r\n'))), invalid)
})

test('允许 mDNS、内网、公网、IPv6、主动 TCP 和地址隐藏的 srflx', async () => {
  for (const addr of ['device-1.local', '192.168.1.10', '10.1.0.1', '172.16.0.5', '100.64.0.10',
    '203.0.113.1', '2001:db8::a', 'fd12:3456:789a::1', '240e:1:2:3:4:5:6:7']) {
    await roundTrip(replace(mdns, addr))
  }
  const tcp = 'a=candidate:12 1 tcp 1518280447 10.0.0.5 9 typ host tcptype active generation 0 network-id 1'
  for (const line of [tcp, reflexive, reflexive.replace('0.0.0.0 rport 0', '10.0.0.5 rport 50123'),
    reflexive.replace('203.0.113.7', '2001:db8::a').replace('0.0.0.0', '::')]) {
    await roundTrip(replace(host, host + '\r\n' + line))
  }
  const answer = replace(host, reflexive, 'answer')
  answer.description.sdp = answer.description.sdp.replace('audio 9', 'audio 51234')
    .replace('c=IN IP4 0.0.0.0', 'c=IN IP4 203.0.113.7')
  await roundTrip(answer)
})

test('拒绝异常、非单播、回环、链路本地、混淆地址与普通域名', async () => {
  for (const addr of ['localhost', 'x.local.invalid', 'a.b.local', 'a.local.', '-a.local', '0.0.0.0',
    '0.1.1.1', '127.0.0.1', '127.1', '2130706433', '0x7f000001', '0177.0.0.1', '169.254.169.254',
    '224.0.0.1', '255.255.255.255', '192.168.1.255', '192.168.1.256', '001.2.3.4', '::', '::1', '::ffff:7f00:1',
    '::ffff:127.0.0.1', 'ff02::1', 'fe80::1', 'fd00::1%lo', '2001::1::1', 'fd00:::1',
    'fd00:0:1', '2400:0:0:0:0:0:0:0:0', '2002:7f00:1::1', '[fd00::1]', '10.0.0.1:80']) {
    await rejectBoth(replace(mdns, addr))
  }
})

test('拒绝非法端口、协议、扩展、相关地址和候选注入', async () => {
  for (const line of [
    ...['0', '9', '443', '65536', '-1', '1e4', '04567'].map(p => host.replace('50123', p)),
    host.replace(' udp ', ' tcp '), host.replace(' udp ', ' sctp '), host.replace(' 1 udp', ' 2 udp'),
    host.replace('2122260223', '0'), host.replace('host', 'relay'), host.replace('host', 'srflx'),
    host + ' raddr 10.0.0.1 rport 5000', host + ' ufrag Ab9+', host + ' url bad', host + ' tcptype active',
    reflexive.replace('0.0.0.0', 'bad.invalid'), reflexive.replace('rport 0', 'rport 443'),
    reflexive.replace('0.0.0.0 rport 0', '127.0.0.1 rport 5000'), host.replace(' ', '\t'),
    'A=CANDIDATE:12 1 udp 100 127.0.0.1 8000 typ host', ' ' + host,
  ]) await rejectBoth(replace(host, host + '\r\n' + line))
  await rejectBoth(replace(host, Array(33).fill(host).join('\r\n')))
})

test('只接受音频和数据两段 WebRTC，校验连接地址、指纹、ICE 和 DTLS', async () => {
  for (const [before, after] of [
    ['v=0', 'v=1'], ['s=-', 's=-\0'], ['s=-', 's=-\rm=video 9'], ['t=0 0', 't=0 0\r\na=candidate:bad'],
    ['BUNDLE 0 1', 'BUNDLE 1 0'], ['m=audio', 'm=video'], ['m=application', 'm=audio'],
    ['red/48000/2', 'VP8/90000'], ['opus/48000/2', 'H264/90000'], ['a=rtpmap:9 G722/8000\r\n', ''],
    ['a=rtpmap:63', 'a=rtpmap:111'], ['a=rtpmap:0 PCMU/8000', 'a=rtpmap:0 PCMU/90000'],
    ['m=application', 'm=video 9 UDP/TLS/RTP/SAVPF 96\r\nm=application'],
    [/m=application[\s\S]+/, ''], ['UDP/TLS/RTP/SAVPF', 'RTP/AVP'], ['webrtc-datachannel', 'data'],
    ['a=sctp-port:5000', 'a=sctp-port:0'], ['a=mid:1', 'a=mid:0'], ['a=rtcp-mux\r\n', ''],
    ['a=setup:actpass', 'a=setup:active'], ['sha-256', 'sha-1'], ['ice-ufrag:Ab9+', 'ice-ufrag:x'],
    ['ice-pwd:' + 'x'.repeat(24), 'ice-pwd:x'], [host + '\r\n', ''], ['a=mid:0', 'a=mid:0\r\na=mid:0'],
    ['c=IN IP4 0.0.0.0', 'c=IN IP4 127.0.0.1'], ['a=rtcp:9 IN IP4 0.0.0.0', 'a=rtcp:8000 IN IP4 10.0.0.1'],
    ['a=sendrecv', 'a=remote-candidates:1 127.0.0.1 1234'], ['a=sendrecv', 'a=sendrecv\r\nu=https://example.invalid'],
  ]) await rejectBoth(replace(before, after))
})
