import { localReply, publicAnswers, publicIntents } from './identity.js'

const fixed = new Map()
for (const intent of publicIntents) {
  for (const text of publicAnswers(null, intent)) fixed.set(text, intent)
}
for (const hour of [0, 8, 12, 16, 20]) {
  fixed.set(localReply(null, '你好', { hour }), 'hello')
}
fixed.set(localReply(null, '你好', { relation: '好友' }), 'hello')

export function fixedIntent(text) {
  return fixed.get(text)
}

// The pack is bundled, never fetched. Reuse only a small number of audio elements.
export function createClipCache(host, pack = new Map(), allowed = fixed) {
  const clips = new Map()
  return function clipFor(text) {
    if (!allowed.has(text)) return null
    if (clips.has(text)) return clips.get(text)
    const data = pack.get(text)
    if (typeof data !== 'string' || data.length > 2_000_000 ||
        !/^data:audio\/(?:mpeg|mp3|ogg|wav|mp4);base64,[a-zA-Z0-9+/]+={0,2}$/.test(data)) return null
    const audio = new host.Audio(data)
    if (clips.size >= 8) clips.delete(clips.keys().next().value)
    clips.set(text, audio)
    return audio
  }
}
