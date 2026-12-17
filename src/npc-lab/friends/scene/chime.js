import {getAudioCtx,runningAudioCtx} from '../../../audio/engine/sharedCtx.js'
import {audioBus,getAudioSettings} from '../../../audio/mixer.js'

// 扫码成功的「嘀」。WebAudio 现场合成，不加载任何外部音频。
// 走环境音总线，跟随主音量、环境音量和静音设置。

// 在按下「模拟扫码」的手势里唤醒共享音频设备，真正的嘀声在一秒多后才响。
export function primeChime(){
  try{getAudioCtx()}catch{/* Unsupported or blocked. The scene stays silent. */}
}

export function scanChime(ctx=runningAudioCtx(),settings=getAudioSettings()){
  if(!ctx||settings.muted||!(settings.master>0)||!(settings.ambient>0))return false
  const nodes=[]
  const track=node=>{nodes.push(node);return node}
  try{
    const t=ctx.currentTime+.006
    const out=track(ctx.createGain())
    out.gain.setValueAtTime(.0001,t)
    out.gain.exponentialRampToValueAtTime(.075,t+.007)
    out.gain.setValueAtTime(.075,t+.082)
    out.gain.exponentialRampToValueAtTime(.0001,t+.15)
    out.connect(audioBus(ctx,'ambient'))
    // 收银台扫码枪的短促方波感：主音 2.1 kHz，加一点倍频让它更「脆」。
    const partials=[[2093,1,'sine'],[4186,.16,'sine'],[2093,.06,'square']]
    let left=partials.length
    for(const [hz,level,type] of partials){
      const osc=track(ctx.createOscillator()),gain=track(ctx.createGain())
      osc.type=type
      osc.frequency.setValueAtTime(hz,t)
      gain.gain.value=level
      osc.connect(gain);gain.connect(out)
      osc.onended=()=>{
        osc.onended=null
        if(--left===0)for(const node of nodes)node.disconnect()
      }
      osc.start(t);osc.stop(t+.16)
    }
    return true
  }catch{
    for(const node of nodes){try{node.disconnect()}catch{/* Already detached. */}}
    return false
  }
}
