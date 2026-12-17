import city from './publicModels.js'
import sports from './models/gpt.js'
import bikes from './models/moto.js'
import dimensions from './studio/dimensions.json' with { type:'json' }
import { getState, hasCafePass, buyCafeCoffee } from '../sz3/store.js'
import { revEngine } from '../audio/engine/sharedCtx.js'
import { getEngineProfile } from '../audio/engine/profiles.js'

const models={
  'gpt-964-rs':['964','Carrera RS','金属银 / Cup 17″ · 风冷水平对置六缸'],
  'gpt-992-gt3':['911 GT3','992.1','粉笔灰 / 鹅颈尾翼 · Arrow 钛短筒'],
  'gpt-aventador-svj':['AVENTADOR','SVJ','Verde Mantis / ALA 碳纤维尾翼 · 高位双出'],
  'gpt-revuelto':['REVUELTO','V12','橙色 / 20″ 前轮 · 21″ 后轮 · 六边形排气'],
  'gpt-emira':['EMIRA','V6','深蓝 / 黑色车顶 · 中置机械增压 V6'],
  'gpt-evija':['EVIJA','纯电','竞速黄 / 文丘里风道 · 电子后视镜'],
  'gpt-m4-f82':['M4','F82','雅斯码头蓝 / 碳纤维车顶 · 四出排气'],
  'gpt-r1m':['YZF-R1M','R1M','赛车蓝 / 铝合金摇臂 · Akrapovič 全段'],
  'gpt-r6':['YZF-R6','2017+','赛车蓝 / 180 后胎 · Akrapovič 全段'],
  'gpt-s1000rr':['S 1000 RR','M Motorsport','白蓝红拉花 / 定风翼 · Akrapovič 全段']
}
const sources=[...city,...sports,...bikes]
export const collection=Object.keys(dimensions).map(id=>{
  const car=sources.find(d=>d.id===id)
  const [title,variant,parts]=models[id]||[car.title,car.variant,car.parts]
  const url=car.procedural?null:(import.meta.env?.BASE_URL||'./')+'cars/glb/'+id+'.glb'
  return {...car,title,variant,parts,dims:dimensions[id],bike:bikes.includes(car),url}
})

// ---- 引擎试听（R 键轰油门）----
// 共享 AudioContext（sharedCtx 已在首个用户手势时自动 resume，这里仍防御性 resume）。
// 每台展车一个常驻 EngineSound 实例，轰油门走 requestAnimationFrame 转速曲线：
// 快速踩到红线 → 保持 → 收油回怠速（触发回火放炮）→ 补一脚小油门 → 熄火。
const revving=new Map() // snd -> raf id（正在轰油门的实例）

export function rev(soundProfileId){
  try {
    if(!soundProfileId)return
    const profile=getEngineProfile(soundProfileId)
    if(!profile)return
    const snd=revEngine('showroom-'+soundProfileId,soundProfileId)
    if(!snd)return
    snd.ctx?.resume?.().catch?.(()=>{})
    snd.setPosition(0,1,0)
    if(revving.has(snd))return // 正在轰，忽略连按
    const {idle,redline}=profile.rpm
    const span=redline-idle
    const ease=t=>t*t*(3-2*t)
    // 转速曲线（秒 → 0..1）：0.35s 冲上红线，保持 0.5s，0.55s 落回怠速，再补一脚小油门
    const curve=t=>{
      if(t<.35)return ease(t/.35)
      if(t<.85)return 1
      if(t<1.4)return 1-ease((t-.85)/.55)
      if(t<1.75)return ease((t-1.4)/.35)*.45
      if(t<2.2)return (1-ease((t-1.75)/.45))*.45
      return 0
    }
    const t0=performance.now()
    const frame=now=>{
      const t=(now-t0)/1000
      if(t>=2.35){
        revving.delete(snd)
        try{snd.stop()}catch{/* 已熄火 */}
        return
      }
      const k=curve(t)
      snd.update({rpm:idle+k*span,throttle:Math.min(1,k*1.15),speed:0,gear:1})
      revving.set(snd,requestAnimationFrame(frame))
    }
    revving.set(snd,requestAnimationFrame(frame))
  } catch { /* 音频不可用静默降级 */ }
}

// ---- 咖啡通行证（接 sz3 真实钱包，localStorage 同一份存档）----
export function visitor(){
  const state=getState()
  return {owner:false,key:'sz3-wallet',day:state.day,paid:hasCafePass(),state,player:state}
}

export async function purchase(person){ // eslint-disable-line no-unused-vars -- 入参仅为兼容旧调用
  return buyCafeCoffee()
    ?{ok:true,message:'咖啡已出杯 · −¥38 · 心情 +25'}
    :{ok:false,message:'余额不足，先去打工吧'}
}

export {cafeTables as seats, cafeAccess as access} from './terrace.js'
