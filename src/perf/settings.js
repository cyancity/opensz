// 仅存储设备偏好，所有本机角色共用；切换画质不影响碰撞、经济或任务时间。
export const settingKey='opensz-display-v1'
export const names=['极低','低','中','高']
export const distanceUnits=[105,172,278,450] // 1 u = 5 m
const defaults={preset:'auto',scale:1,distance:3,traffic:3,effects:3,shadows:2,
  aa:'auto',weather:'clear',curve:'natural',rebound:.38,horizontal:.68,vertical:.82,sensitivity:1,touchSensitivity:1,fov:72,stats:false,target:0}
const clamp=(value,a,b,fallback)=>Number.isFinite(value)?Math.max(a,Math.min(b,value)):fallback
export function sanitize(options={}){
  const out={...defaults}
  if(!options || typeof options!=='object')return out
  for(const k of ['distance','traffic','effects','shadows']) out[k]=Math.round(clamp(options[k],0,3,out[k]))
  if(['auto','custom','0','1','2','3'].includes(options.preset))out.preset=options.preset
  if(['auto','off','msaa'].includes(options.aa))out.aa=options.aa
  if([0,60,100,144,200,400].includes(options.target))out.target=options.target
  out.scale=clamp(options.scale,.5,1.25,1)
  out.sensitivity=clamp(options.sensitivity,.25,3,1)
  out.touchSensitivity=clamp(options.touchSensitivity,.25,3,out.sensitivity)
  out.rebound=clamp(options.rebound,0,1,.38)
  out.horizontal=clamp(options.horizontal,.1,2,defaults.horizontal)
  out.vertical=clamp(options.vertical,.35,1.5,.82)
  if(['natural','soft','linear'].includes(options.curve))out.curve=options.curve
  out.fov=Math.round(clamp(options.fov,54,96,72))
  if(['clear','after','rain'].includes(options.weather))out.weather=options.weather
  out.stats=options.stats===true
  return out
}
function read(){
  try{return sanitize(JSON.parse(localStorage.getItem(settingKey)))}catch{return {...defaults}}
}
const hw=globalThis.navigator
const portable=!!(hw?.maxTouchPoints>0||globalThis.matchMedia?.('(pointer:coarse)').matches)
const initialTier=portable?1:(hw?.hardwareConcurrency<=4||hw?.deviceMemory<=2)?1:
  (hw?.hardwareConcurrency<=8||hw?.deviceMemory<=4)?2:3
const subs=new Set()
let options=read()
export const prefs=()=>options
export const subscribeQuality=fn=>{subs.add(fn);return ()=>subs.delete(fn)}
export const quality={}
export const deviceDpr=()=>Math.min(3,globalThis.devicePixelRatio||1)
const nativePixels=()=>Math.max(1,(globalThis.innerWidth||1920)*(globalThis.innerHeight||1080)*deviceDpr()**2)
export const wantsAA=o=>o.aa==='msaa'||(o.aa==='auto'&&nativePixels()<4_100_000&&
  (o.preset==='auto'?initialTier>=2:o.preset==='custom'||Number(o.preset)>=2))
export const initialAA=wantsAA(options)
export const renderDpr=()=>Math.min(deviceDpr()*quality.scale,Math.sqrt(16_777_216/nativePixels())*deviceDpr())
export const targetRate=(pixels=nativePixels())=>options.target||(pixels<2_400_000?400:pixels<4_400_000?200:100)
export function syncQuality(tier=initialTier,scale=1){
  const auto=options.preset==='auto'
  Object.assign(quality,options)
  if(auto){
    quality.traffic=quality.distance=quality.effects=tier
    quality.shadows=Math.max(0,tier-1)
    quality.scale=portable?Math.min(scale,Math.sqrt(2_100_000/nativePixels())):scale
  }
  quality.tier=auto?tier:options.distance
}
syncQuality()
export function editQuality(patch){
  const tier=quality.tier,scale=quality.scale
  if(patch.preset==='custom'&&options.preset!=='custom'){
    options={...options,distance:quality.distance,traffic:quality.traffic,shadows:quality.shadows,
      effects:quality.effects,scale:quality.scale}
  }
  if(['0','1','2','3'].includes(patch.preset)){
    const n=Number(patch.preset)
    options={...options,distance:n,traffic:n,effects:n,shadows:n,scale:1,aa:'auto'}
  }
  options=sanitize({...options,...patch})
  if(patch.preset==='auto')syncQuality()
  else syncQuality(tier,scale)
  try{localStorage.setItem(settingKey,JSON.stringify(options))}catch{ /* 仅本次使用 */ }
  subs.forEach(fn=>fn())
}
export const resetQuality=()=>editQuality(defaults)

// 要连续多个采样窗口超过耗时预算才降档，持续有余量才回升，防止在边界反复抖动。
export function makeGovernor(){
  let slow=0,fast=0
  return function adapt({p90,gpu,frame,goal}){
    if(options.preset!=='auto'){slow=fast=0;return}
    // 普通浏览器受显示器刷新节奏约束，不能把同步等待误判为 GPU 过载。
    const budget=1000/goal, overloaded=gpu>budget*1.08 || p90>Math.max(20,frame*1.7) || frame>20.5
    const headroom=gpu>0?gpu<budget*.73&&p90<19:p90<16.95
    slow=overloaded?slow+1:0
    fast=!overloaded&&headroom?fast+1:0
    let {tier,scale}=quality
    if(slow>=3){
      if(tier>1)tier--
      else if(scale>.7)scale=Math.max(.7,scale-.1)
      else tier=0
    }else if(fast>=9){
      if(scale<1)scale=Math.min(1,scale+.1)
      else if(tier<3)tier++
    }else return
    slow=fast=0
    syncQuality(tier,Math.round(scale*100)/100)
  }
}
