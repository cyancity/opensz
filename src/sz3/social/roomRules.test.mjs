import test from 'node:test'
import assert from 'node:assert/strict'
import { readPacket, validCommand, validState } from './roomRules.js'

const state = {
  scene: 'street', x: -91.55, y: 0.075, z: -195.51, yaw: 0, pitch: 0,
  look: 0, height: 178, pose: 0, car: 0, gesture: 0, left: 0, right: 0,
}
const read = (packet, relay = false) => readPacket(JSON.stringify(packet), relay)
const person = { id: 1, name: 32, online: true, state: null }

test('all 13 native fields are required, with scene-dependent inclusive bounds', () => {
  const common = { yaw: [-Math.PI, Math.PI], pitch: [-1.6, 1.6], look: [0, 29],
    height: [140, 205], pose: [0, 8], car: [0, 32], gesture: [0, 31], left: [0, 5], right: [0, 12] }
  for (const scene of ['street', 'away', 'roof']) {
    const base = { ...state, scene, x: 0, z: 0 }
    const coords = scene === 'roof' ? { x: [-22, 22], y: [-1, 20], z: [-16, 16] }
      : { x: [-3000, 3000], y: [-30, 300], z: [-3000, 3000] }
    for (const [key, [lo, hi]] of Object.entries({ ...coords, ...common })) {
      for (const value of [lo, hi]) assert.equal(validState({ ...base, [key]: value }), true)
      for (const value of [lo - .01, hi + .01, NaN, Infinity, null, true, String(lo)]) {
        assert.equal(validState({ ...base, [key]: value }), false)
      }
      if (key in common && !['pitch', 'yaw'].includes(key)) {
        assert.equal(validState({ ...base, [key]: lo + .5 }), false)
      }
    }
  }
  for (const key of Object.keys(state)) {
    const copy = { ...state }
    delete copy[key]
    assert.equal(validState(copy), false)
  }
  for (const x of [null, [], 1, Object.create(state), { ...state, scene: 'other' },
    { ...state, color: 0 }, { ...state, [Symbol()]: 1 }, { ...state, get x() { throw Error() } }]) {
    assert.equal(validState(x), false)
  }
})

test('server packet vocabulary, duplicate keys, JSON types and size limits', () => {
  for (const raw of [null, 'null', '[]', '{}', '{', new Uint8Array(), '{"op":"offline"}',
    '{"op":"ended","code":"denied","co\\u0064e":"closed"}',
    '{"op":"waiting","id":1,"__proto__":{}}', '{"op":"waiting","id":1}' + ' '.repeat(500),
    '{"op":"waiting","id":1}' + ' '.repeat(16384)]) assert.equal(readPacket(raw), null)
  for (const packet of [
    { op: 'ended', code: 'order' }, { op: 'error', code: 'kicked' }, { op: 'ping', from: 1, value: 16 },
    { op: 'pending', name: 0, id: 2 }, { op: 'invite', invite: '+'.repeat(32) },
    { op: 'state', id: 2, state: { ...state, car: '1' } }, { op: 'cancelled', id: 1.2 },
    { op: 'waiting', id: Number.MAX_SAFE_INTEGER + 1 }, { op: 'call', from: 1, value: 'hangup' },
  ]) assert.equal(read(packet), null)
  const packet = { op: 'state', id: 1, state }
  assert.deepEqual(read(packet), packet)
  assert.equal(readPacket(JSON.stringify(packet) + ' '.repeat(700)), null)
  assert.equal(readPacket(JSON.stringify(packet).replace('"x":', '"x":0,"x":')), null)
})

test('rosters require unique ids, online flags, valid states and an existing host', () => {
  const packet = { op: 'roster', host: 1, people: [person] }
  for (const people of [[], [person, person], [{ ...person, id: 2 }], [{ ...person, online: 1 }],
    [{ ...person, state, online: false }], [{ ...person, ticket: 'x' }],
    Array.from({ length: 9 }, (_, i) => ({ ...person, id: i + 1 }))]) {
    assert.equal(read({ ...packet, people }), null)
  }
  const full = { ...packet, people: Array.from({ length: 8 }, (_, i) => ({ ...person, id: i + 1, state })) }
  assert.deepEqual(read(full), full)
  const welcome = { ...packet, op: 'welcome', id: 1, ticket: 't'.repeat(32) }
  assert.equal(read(welcome), null)
  assert.equal(read({ ...welcome, invite: welcome.ticket }), null)
  assert.equal(read({ ...welcome, id: 2, people: [person, { ...person, id: 2 }], invite: 'i'.repeat(32) }), null)
})

test('candidates permit only listed fields and enforce relay address masking', () => {
  const host = 'candidate:1 1 udp 210 192.0.2.1 55000 typ host generation 0'
  const relay = 'candidate:2 1 udp 210 192.0.2.2 55000 typ relay raddr 0.0.0.0 rport 0'
  const signal = { type: 'candidate', candidate: host, sdpMid: '0', sdpMLineIndex: 0 }
  const packet = { op: 'signal', from: 2, signal }
  const check = (override, secure) => read({ ...packet, signal: { ...signal, ...override } }, secure)
  assert.deepEqual(read(packet), packet)
  assert.equal(read(packet, true), null)
  for (let n = 1; n < 8; n++) {
    assert.equal(check({ candidate: host.split(' ').slice(0, n).join(' ') }), null)
  }
  assert.ok(check({ candidate: relay, usernameFragment: 'abcd' }, true))
  assert.ok(check({ candidate: '', sdpMid: null, usernameFragment: null }))
  for (const bad of [{ candidate: relay.replace('0.0.0.0', '192.0.2.3') }, { candidate: relay + ' x 1' },
    { candidate: relay.replace('rport 0', 'rport 123') }]) assert.equal(check(bad, true), null)
  for (const bad of [{ sdpMid: 'a' }, { sdpMLineIndex: 8 }, { usernameFragment: '' },
    { candidate: host.replace('host', 'srflx') }, { candidate: host + '\n' },
    { candidate: 'x'.repeat(769) }, { candidate: 'invalid' }, { text: 'extra' }]) {
    assert.equal(check(bad), null)
  }
})

test('audio and data SDP require ICE, fingerprint, setup and bounded recognized lines', () => {
  const lines = ['v=0', 'o=- 1 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0 1',
    'a=ice-ufrag:abcd', 'a=ice-pwd:' + 'a'.repeat(22), 'a=setup:actpass',
    'a=fingerprint:sha-256 ' + Array(32).fill('AF').join(':'),
    'm=audio 9 UDP/TLS/RTP/SAVPF 111', 'c=IN IP4 0.0.0.0', 'a=mid:0', 'a=rtpmap:111 opus/48000/2',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'a=mid:1', 'a=sctp-port:5000']
  const sdp = lines.join('\r\n') + '\r\n'
  const cmd = body => ({ op: 'signal', to: 5, signal: { type: 'offer', sdp: body } })
  assert.ok(validCommand(cmd(sdp), true))
  for (const body of [sdp.replace('audio', 'video'), sdp.replace('sha-256', 'sha-1'),
    sdp + 'a=x:unknown', sdp + lines[9], sdp + 'a=inactive\n'.repeat(155),
    sdp.replace('0.0.0.0', '192.0.2.1'), sdp + 'a=rtcp:9 IN IP4 192.0.2.1',
    sdp + 'a=fmtp:111 ' + 'a'.repeat(1024),
    sdp + 'a=candidate:1 1 udp 210 192.0.2.1 55000 typ host',
    sdp + ' '.repeat(12289), 'v=0\r\n']) assert.equal(validCommand(cmd(body), true), false)
})
