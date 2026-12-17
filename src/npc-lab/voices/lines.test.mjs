import test from 'node:test'
import assert from 'node:assert/strict'
import { citizen, localReply, publicAnswers } from '../identity.js'
import { createClipCache } from '../speechPack.js'
import { createNpcSpeech } from '../speech.js'
import { hasRecording, voicedReplies } from './lines.js'

const engineer = citizen(1)
const actor = citizen(2)

test('only the engineer answers standalone small talk with his own recorded subtitles', () => {
  for (const [prompt, subtitle] of [
    ['再见！','再见！'], ['回头聊','好。'], ['对不起','没关系。'], ['祝你顺利','谢谢！'],
  ]) {
    assert.equal(localReply(engineer, prompt), subtitle)
    assert.ok(hasRecording(engineer.id, subtitle))
    assert.ok(!hasRecording(actor.id, subtitle))
    assert.ok(!hasRecording(engineer.id, subtitle + '好久不见'))
    assert.ok(!hasRecording(engineer.id, localReply(actor, prompt)))
  }
  assert.equal(voicedReplies.length, 4)
  for (const prompt of ['对不起，我有点难过', '再见，我的号码 13800138000', '祝你顺利，晚点见', '回头聊？我不想活了']) {
    assert.ok(!hasRecording(engineer.id, localReply(engineer, prompt)))
  }
  assert.ok(publicAnswers(engineer, 'bye').every(text => !hasRecording(engineer.id, text)))
})

test('the pack is lazy and scoped, stops on blur and cannot be selected by a different actor', () => {
  const host = new EventTarget()
  const audios = []
  host.Audio = class {
    constructor(src) { this.src = src; audios.push(this) }
    play() { this.playing = true }
    pause() { this.playing = false }
  }
  const clip = createClipCache(host, new Map([['好。', 'data:audio/mpeg;base64,YQ==']]), new Set(voicedReplies))
  const speech = createNpcSpeech({ host })
  assert.equal(audios.length, 0)
  assert.equal(speech.begin(actor, clip)('好。'), false)
  assert.equal(audios.length, 0)
  assert.ok(speech.begin(engineer, clip)('好。'))
  assert.ok(audios[0].playing)
  host.dispatchEvent(new Event('blur'))
  assert.equal(audios[0].playing, false)
  assert.ok(speech.begin(engineer, clip)('好。'))
  assert.equal(audios.length, 1)
  assert.equal(speech.begin(engineer, clip)('好。晚安'), false)
  assert.equal(audios[0].playing, false)
  speech.stop()
})
