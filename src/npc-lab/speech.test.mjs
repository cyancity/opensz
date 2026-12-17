import test, { afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { getAudioSettings, resetAudioSettings, setAudioSettings } from '../audio/mixer.js'
import { citizen, localReply, publicAnswers } from './identity.js'
import { createNpcSpeech } from './speech.js'
import { mouthAt, voicePose } from '../sz3/avatar/ambience/voicePose.js'

const rider = citizen(7)
const editor = citizen(6)
const hello = publicAnswers(rider, 'hello')[0]
const directions = publicAnswers(rider, 'directions')[0]
const clip = 'data:audio/mpeg;base64,AAAA'
const chinese = { localService: true, lang: 'zh-CN' }
const controllers = []

function fixture(pack) {
  const host = new EventTarget()
  host.document = new EventTarget()
  host.navigator = { userActivation: { isActive: true } }
  const state = { time: 0, voices: [chinese], spoken: [], audio: [], cancelled: 0 }
  host.speechSynthesis = {
    getVoices: () => state.voices,
    speak: line => state.spoken.push(line),
    cancel: () => state.cancelled++,
  }
  host.SpeechSynthesisUtterance = class {
    constructor(text) { this.text = text }
  }
  host.Audio = class {
    constructor(data) { this.data = data; state.audio.push(this) }
    play() { this.paused = false; return state.playResult }
    pause() { this.paused = true }
  }
  const speech = createNpcSpeech({ host, pack, now: () => state.time })
  controllers.push(speech)
  return { host, speech, state, say: text => speech.begin(rider)(text) }
}

afterEach(() => {
  for (const speech of controllers.splice(0)) speech.stop()
  resetAudioSettings()
})

test('remote, implicit and non-Chinese voices are skipped even when default', () => {
  const { state, say } = fixture()
  state.voices = [
    { localService: false, lang: 'zh-CN', default: true },
    { lang: 'zh' }, { localService: 1, lang: 'zh' },
    { localService: true, lang: 'en-US' }, { localService: true, lang: 'zhang' },
  ]
  assert.equal(say(hello), false)
  assert.equal(state.spoken.length, 0)
  const local = { localService: true, lang: 'zh-Hans-CN' }
  state.voices.push(local)
  assert.equal(say(hello), true)
  assert.equal(state.spoken[0].voice, local)
  assert.equal(state.spoken[0].lang, local.lang)
})

test('unavailable, restricted and unselectable speech never falls back to another voice', () => {
  const { host, state, say } = fixture()
  host.SpeechSynthesisUtterance = class { set voice(value) {} }
  assert.equal(say(hello), false)
  host.SpeechSynthesisUtterance = class {}
  host.speechSynthesis.speak = () => { throw new Error('blocked') }
  assert.equal(say(hello), false)
  delete host.speechSynthesis
  assert.equal(say(hello), false)
  Object.defineProperty(host, 'speechSynthesis', { get() { throw new Error('blocked') } })
  assert.equal(say(hello), false)
  assert.equal(state.spoken.length, 0)
})

test('role and greeting change timing and pitch without modifying subtitle text', () => {
  const { speech, state, say } = fixture()
  say(directions)
  say(hello)
  speech.begin(editor)(hello)
  const [plain, warm, calm] = state.spoken
  assert.equal(warm.text, hello)
  assert.ok(warm.pitch > plain.pitch && warm.rate < plain.rate)
  assert.ok(calm.rate < warm.rate && calm.pitch < warm.pitch)
})

test('dynamic lines are short, plain, one per three seconds across people and turns', () => {
  const { speech, state, say } = fixture()
  for (const text of [null, '', '  ', '<speak>你好</speak>', '啊'.repeat(57)]) {
    assert.equal(say(text), false)
  }
  assert.equal(say('去桥下吹吹风吧。'), true)
  state.time = 2999
  assert.equal(speech.begin(editor)('可以呀。'), false)
  assert.equal(say(hello), true)
  assert.equal(say(localReply(rider, '你好', { hour: 12 })), true)
  state.time = 3000
  assert.equal(say('可以呀。'), true)
  assert.equal(state.spoken.length, 4)
})

test('mute dominates the local preference and the existing mixer supplies both gains', () => {
  setAudioSettings({ muted: true, master: .5, voice: .4 })
  const { speech, state, say } = fixture()
  assert.equal(speech.getEnabled(), false)
  assert.equal(say(hello), false)
  let notifications = 0
  const off = speech.subscribe(() => notifications++)
  setAudioSettings({ muted: false })
  assert.equal(say(hello), true)
  assert.equal(state.spoken[0].volume, .2)
  setAudioSettings({ music: .3 })
  assert.equal(state.cancelled, 0)
  setAudioSettings({ voice: .2 })
  assert.equal(state.cancelled, 1)
  speech.setEnabled(false)
  assert.equal(notifications, 4)
  off()
  assert.equal(getAudioSettings().voice, .2)
  assert.equal(say(hello), false)
  speech.setEnabled(true)
  assert.equal(say(hello), true)
  setAudioSettings({ muted: true })
  assert.equal(state.cancelled, 2)
  setAudioSettings({ muted: false, master: 0 })
  assert.equal(say(hello), false)
  assert.equal(notifications, 4)
})

test('only the switch persists, and storage denial leaves session controls usable', () => {
  const { host, speech, say } = fixture()
  const values = new Map()
  host.localStorage = { getItem: key => values.get(key), setItem: (k, v) => values.set(k, v) }
  say('你好，朋友。')
  speech.setEnabled(false)
  assert.deepEqual([...values.values()], ['off'])
  assert.equal(createNpcSpeech({ host }).getEnabled(), false)
  Object.defineProperty(host, 'localStorage', { get() { throw new Error('denied') } })
  speech.setEnabled(true)
  assert.equal(say(hello), true)
  speech.setEnabled(false)
  assert.equal(say(hello), false)
})

test('gesture opens one turn only, and superseded or closed turns stay silent', () => {
  const { host, state, speech } = fixture()
  host.navigator.userActivation.isActive = false
  assert.equal(speech.begin(editor)(hello), false)
  host.navigator.userActivation.isActive = true
  const stale = speech.begin(editor)
  const latest = speech.begin(rider)
  host.navigator.userActivation.isActive = false
  assert.equal(stale(hello), false)
  assert.equal(latest(hello), true)
  assert.equal(latest(hello), false)
  const staleEnd = state.spoken[0].onend
  host.navigator.userActivation.isActive = true
  const closed = speech.begin(editor)
  speech.stop()
  assert.equal(closed(hello), false)
  speech.begin(rider)(hello)
  staleEnd()
  speech.stop()
  speech.stop()
  assert.equal(state.cancelled, 2)
})

test('blur, pagehide, visibility, mute and voice off invalidate pending replies', () => {
  const { host, state, speech, say } = fixture()
  for (const event of ['blur', 'pagehide']) {
    say(hello)
    host.dispatchEvent(new Event(event))
    const pending = speech.begin(editor)
    host.dispatchEvent(new Event(event))
    assert.equal(pending(hello), false)
  }
  say(hello)
  host.document.hidden = true
  host.document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(say(hello), false)
  host.document.hidden = false
  const pending = speech.begin(rider)
  setAudioSettings({ muted: true })
  resetAudioSettings()
  assert.equal(pending(hello), false)
  const other = speech.begin(editor)
  speech.setEnabled(false)
  speech.setEnabled(true)
  assert.equal(other(hello), false)
  assert.equal(state.cancelled, 3)
  assert.equal(state.spoken.length, 3)
})

test('bundled exact clips play without TTS and reuse a rewound element at mixer gain', () => {
  const { host, state, say, speech } = fixture(new Map([[hello, clip]]))
  delete host.speechSynthesis
  assert.equal(say(hello), true)
  const audio = state.audio[0]
  assert.equal(audio.data, clip)
  audio.currentTime = 3
  audio.onended()
  assert.equal(say(hello), true)
  assert.equal(audio.currentTime, 0)
  assert.equal(state.audio.length, 1)
  setAudioSettings({ master: .5, voice: .2 })
  assert.equal(audio.volume, .1)
  speech.stop()
  assert.equal(audio.paused, true)
})

test('no URL loading or clip for dynamic text, including near matches', () => {
  const extra = hello + '！'
  const pack = new Map([[extra, clip]])
  const { state, say } = fixture(pack)
  for (const value of ['https://example.invalid/a.mp3', '//invalid', '../a.mp3', 'data:text/html;base64,AAAA']) {
    pack.set(hello, value)
    assert.equal(say(hello), true)
  }
  assert.equal(say(extra), true)
  assert.equal(state.audio.length, 0)
  assert.equal(state.spoken.at(-1).text, extra)
})

test('recording failure falls back once, never after stop or from an earlier play', async () => {
  const { state, say, speech } = fixture(new Map([[hello, clip]]))
  state.playResult = Promise.reject(new Error('blocked'))
  say(hello)
  const late = state.audio[0].onerror
  await Promise.resolve()
  late()
  assert.equal(state.spoken.length, 1)
  state.playResult = Promise.reject(new Error('blocked'))
  say(hello)
  speech.stop()
  await Promise.resolve()
  assert.equal(state.spoken.length, 1)
})

test('settings expose a labelled switch, mixer percentage and offline notice', async () => {
  const { registerHooks } = await import('node:module')
  const { readFileSync } = await import('node:fs')
  const { transformSync } = await import('rolldown/experimental')
  const { createElement } = await import('react')
  const { renderToStaticMarkup } = await import('react-dom/server')
  const hooks = registerHooks({ load(url, context, next) {
    if (url.endsWith('/voice.css')) return { format: 'module', shortCircuit: true, source: '' }
    if (url.endsWith('/VoiceSettings.jsx')) {
      const source = transformSync(url, readFileSync(new URL(url), 'utf8'), { sourceType: 'module' }).code
      return { format: 'module', shortCircuit: true, source }
    }
    return next(url, context)
  } })
  try {
    const { default: VoiceSettings, VoiceToggle } = await import('./VoiceSettings.jsx')
    const { speech } = fixture()
    setAudioSettings({ voice: .35 })
    const render = component => renderToStaticMarkup(createElement(component, { speech }))
    const html = render(VoiceSettings)
    assert.match(html, /role="switch"/)
    assert.match(html, /aria-checked="true"/)
    assert.match(html, /aria-label="人声音量"/)
    assert.match(html, /aria-valuetext="35%"/)
    assert.match(html, /不上传对话/)
    assert.match(html, /字幕/)
    speech.setEnabled(false)
    assert.match(render(VoiceToggle), /aria-checked="false"/)
    setAudioSettings({ muted: true })
    assert.match(render(VoiceToggle), /disabled=/)
    assert.match(render(VoiceToggle), /全局静音/)
  } finally { hooks.deregister() }
})

test('只给当前街坊开口。实际播放前、暂停、取消、换人、角色槽复用或本机无语音时保持安静',()=>{
  const {state,speech,host}=fixture()
  const make=(id,generation)=>speech.begin(rider,undefined,voicePose(id,generation,()=>state.time))
  const speak=make('7',2)
  assert.equal(speak(hello),true)
  const line=state.spoken.at(-1)
  const late=line.onstart
  assert.equal(mouthAt('7',2,120),0)
  line.onstart()
  assert.ok(mouthAt(7,2,120)>.4)
  assert.equal(mouthAt(8,2,120),0)
  assert.equal(mouthAt(7,3,120),0)
  const before=mouthAt(7,2,480)
  state.time=480
  line.onboundary()
  assert.ok(mouthAt(7,2,480)>before)
  line.onpause()
  assert.equal(mouthAt(7,2,560),0)
  line.onresume()
  assert.ok(mouthAt(7,2,560)>0)
  make(8,3)(directions)
  assert.equal(line.onstart,null)
  assert.equal(mouthAt(7,2,600),0)
  state.spoken.at(-1).onstart()
  late()
  assert.equal(mouthAt(7,2,600),0)
  assert.ok(mouthAt(8,3,600)>0)
  host.dispatchEvent(new Event('blur'))
  assert.equal(mouthAt(8,3,600),0)
  state.voices=[]
  assert.equal(make(7,2)(hello),false)
  assert.equal(mouthAt(7,2,610),0)
})

test('录音等待缓冲时闭嘴，切换到本地朗读后过期的音频事件不得打断下一句',()=>{
  const {speech,state}=fixture(new Map([[hello,clip]]))
  const animate=voicePose('4',8,()=>state.time)
  assert.equal(speech.begin(rider,undefined,animate)(hello),true)
  const sound=state.audio.at(-1)
  assert.equal(mouthAt(4,8,80),0)
  sound.onplaying()
  assert.ok(mouthAt(4,8,80)>0)
  const old=sound.onpause
  sound.onwaiting()
  assert.equal(mouthAt(4,8,80),0)
  sound.onplaying()
  sound.onerror()
  assert.equal(mouthAt(4,8,80),0)
  const line=state.spoken.at(-1)
  line.onstart()
  old()
  assert.ok(mouthAt(4,8,80)>0)
  assert.equal(mouthAt(4,8,30100),0)
  setAudioSettings({muted:true})
  assert.equal(mouthAt(4,8,80),0)
})
