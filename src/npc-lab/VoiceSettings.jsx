import React, { useId, useSyncExternalStore } from 'react'
import { getAudioSettings, setAudioSettings, subscribeAudioSettings } from '../audio/mixer.js'
import { npcSpeech } from './speech.js'
import './voice.css'

export function VoiceToggle({ speech = npcSpeech, describedBy }) {
  const enabled = useSyncExternalStore(speech.subscribe, speech.getEnabled, speech.getEnabled)
  const { muted } = useSyncExternalStore(subscribeAudioSettings, getAudioSettings, getAudioSettings)
  return <button type="button" className="sz-voice-toggle" role="switch"
    aria-label="街坊人声" aria-checked={enabled} aria-describedby={describedBy}
    disabled={muted} onClick={() => speech.setEnabled(!enabled)}>
    <span>街坊人声</span>
    <span aria-hidden="true">{muted ? '全局静音' : enabled ? '开' : '关'}</span>
  </button>
}

export default function VoiceSettings({ speech = npcSpeech }) {
  const hint = useId()
  const { voice } = useSyncExternalStore(subscribeAudioSettings, getAudioSettings, getAudioSettings)
  const percent = Math.round(voice * 100)
  return <section className="sz-voice-settings" aria-label="街坊语音设置">
    <VoiceToggle speech={speech} describedBy={hint} />
    <label>
      <span>人声音量</span>
      <input type="range" min="0" max="100" step="1" value={percent}
        aria-label="人声音量" aria-valuetext={percent + '%'}
        onChange={event => setAudioSettings({ voice: event.currentTarget.valueAsNumber / 100 })} />
      <span aria-hidden="true">{percent}%</span>
    </label>
    <p id={hint}>朗读只用游戏录音或本机中文语音，不上传对话，也不使用麦克风。无法播放时仍显示字幕。</p>
  </section>
}
