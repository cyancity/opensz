// A few brief replies from the reserved software engineer in the phone book.
// Do not route longer messages, notes or user identities through this table.
const phrases = [
  [/^(?:回头聊|回头再聊|有空再聊|下次再聊|早点休息)$/, '好。'],
  [/^(?:没回你消息真抱歉|对不起|不好意思|抱歉|让你久等了)$/, '没关系。'],
  [/^(?:祝你顺利|祝你好运|祝你工作顺利|你也辛苦了|你辛苦啦)$/, '谢谢！'],
  [/^(?:再见|回见|下次见|再见啦|拜拜)$/, '再见！'],
]

export const voicedReplies = Object.freeze(phrases.map(([, reply]) => reply))

export function briefReply(id, message) {
  if (id !== '1' || typeof message !== 'string' || message.length > 20) return
  const exact = message.replace(/[。.!！~～]+$/u, '')
  return phrases.find(([pattern]) => pattern.test(exact))?.[1]
}

export function hasRecording(id, text) {
  return id === '1' && voicedReplies.includes(text)
}
