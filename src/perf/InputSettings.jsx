import {lazy,Suspense,useEffect,useRef,useState,useSyncExternalStore} from 'react'
import {useRangeInput} from './rangeInput.js'
import {subscribeTouchMode,wantsTouch} from '../sz3/touch/input.js'
import {layouts} from '../sz3/touch/custom/storage.js'
import {getTouchSettings,setTouchSettings,resetTouchSettings,subscribeTouchSettings,hasHaptics,vibrateTouch} from '../sz3/touch/preferences.js'
import {radio} from '../audio/radio/index.js'
import {RadioControls} from '../audio/radio/Radio.jsx'
import VoiceSettings from '../npc-lab/VoiceSettings.jsx'
import {npcSpeech} from '../npc-lab/speech.js'
import {allowMotion,hasMotion} from '../sz3/touch/motion.js'
import {getAudioSettings,setAudioSettings,subscribeAudioSettings,resetAudioSettings} from '../audio/mixer.js'

const pct=value=>Math.round(value*100)+'%'
const LayoutEditor=lazy(()=>import('../sz3/touch/custom/LayoutEditor.jsx'))

function Slider({title,prop,settings,update,min=.6,max=1.3,step=.05}){
  const range=useRangeInput(value=>update({[prop]:value}))
  return <div className="ds-row"><b>{title}</b>
    <label>
      <input type="range" aria-label={title} min={min} max={max} step={step}
        value={settings[prop]} aria-valuetext={pct(settings[prop])} {...range}/>
      <output>{pct(settings[prop])}</output>
    </label>
  </div>
}
function Toggle({title,checked,change}){
  return <label className="ds-row ds-toggle">
    <b>{title}</b>
    <input type="checkbox" role="switch" aria-label={title} checked={checked} onChange={e=>change(e.target.checked)}/>
  </label>
}
function Choice({title,prop,options,settings,change=setTouchSettings}){
  return <div className="ds-row ds-choice"><b>{title}</b>
    <div className="ds-segments" role="group" aria-label={title}>
      {options.map(([key,text])=><button type="button" key={key} aria-pressed={settings[prop]===key}
        onClick={()=>change({[prop]:key})}>{text}</button>)}
    </div>
  </div>
}

export function ControlSettings({roof}){
  const settings=useSyncExternalStore(subscribeTouchSettings,getTouchSettings)
  const touch=useSyncExternalStore(subscribeTouchMode,wantsTouch)
  const [editing,edit]=useState(false)
  const inputs={settings,update:setTouchSettings}
  const [message,tell]=useState('')
  const serial=useRef(0)
  useEffect(()=>()=>{serial.current++},[])
  async function steering({steer}){
    const id=++serial.current
    tell('')
    if(steer==='tilt'){
      const before=getTouchSettings()
      const granted=await allowMotion()
      if(id!==serial.current||before!==getTouchSettings())return
      if(!granted){
        setTouchSettings({steer:'stick'})
        tell('未获得运动传感器权限，已恢复摇杆。请在浏览器里允许访问后重试。')
        return
      }
      tell('上车时请保持手机平稳。转动手机即可转向，点「回正」重新校准。')
    }
    setTouchSettings({steer})
  }
  return <>
    <Toggle title="新手引导" checked={settings.onboarding} change={onboarding=>setTouchSettings({onboarding})}/>
    <Toggle title="情境提示" checked={settings.contextTips} change={contextTips=>setTouchSettings({contextTips})}/>
    <Choice title="摇杆模式" prop="stick" settings={settings} options={[[ 'floating','悬浮'],['fixed','固定']]}/>
    <Slider title="摇杆大小" prop="stickSize" {...inputs}/>
    <Slider title="按键大小" prop="buttonSize" {...inputs}/>
    {!roof&&touch&&<div className="ds-row">
      <div><b>按键布局</b><small>按模式和横竖屏保存在本机</small></div>
      <button type="button" onClick={()=>edit(true)}>调整位置</button>
    </div>}
    {!roof&&editing&&<Suspense fallback={<p role="status">正在打开按键布局…</p>}>
      <LayoutEditor settings={settings} onExit={()=>edit(false)}/>
    </Suspense>}
    <Slider title="按键不透明度" prop="opacity" {...inputs}/>
    <Toggle title="左手镜像布局" checked={settings.mirror} change={mirror=>setTouchSettings({mirror})}/>
    <p>按住{settings.mirror?'右侧':'左侧'}摇杆移动，推到外圈奔跑。点「锁跑」持续前进，再点或碰摇杆即停。轻点「动作」打开轮盘，长按切换滑铲和左右歪头。</p>
    <Choice title="竖屏驾驶" prop="portrait" settings={settings} options={[['thumbs','双拇指'],['assist','单手辅助']]}/>
    {settings.portrait==='assist'&&<p>竖屏点方向起步，按住转向，松手回正。手动刹停后再点方向继续。等灯、等车或礼让后会自动续行。倒车请切双拇指，横屏沿用转向设置。</p>}
    <Choice title="转向方式" prop="steer" settings={settings} change={steering}
      options={[['stick','摇杆'],['buttons','方向键'],['tilt','重力感应']]}/>
    {message?<p role="status">{message}</p>:!hasMotion()?<p>当前环境没有可用的运动传感器。可使用摇杆或方向键。</p>:null}
    <Slider title="转向灵敏度" prop="sensitivity" min={.5} max={2} {...inputs}/>
    {hasHaptics()&&<Toggle title="震动反馈" checked={settings.vibration} change={vibration=>{
      setTouchSettings({vibration})
      if(vibration)vibrateTouch(35)
    }}/>}
  </>
}

const buses=[['master','总音量'],['engine','引擎'],['ambient','环境'],['music','音乐']]

export function AudioSettings(){
  const settings=useSyncExternalStore(subscribeAudioSettings,getAudioSettings)
  return <>
    <Toggle title="静音" checked={settings.muted} change={muted=>setAudioSettings({muted})}/>
    {buses.map(([prop,title])=><Slider key={prop} title={title} prop={prop}
      settings={settings} update={setAudioSettings} min={0} max={1} step={.01}/>)}
    <RadioControls/>
    <VoiceSettings/>
    <p>{settings.muted?'已静音，取消静音后按当前音量播放。':'音量会即时生效。'}</p>
  </>
}
export const resetInput={
  controls:(street=true)=>{
    if(street&&!layouts.reset())return false
    resetTouchSettings()
    return true
  },
  audio:()=>{resetAudioSettings();radio.setEnabled(false);npcSpeech.setEnabled(true)}
}
