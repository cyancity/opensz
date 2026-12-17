import {takeMouse} from './touch/device.js'
import {tiltPitch} from '../perf/look.js'
import {isHudDrawerOpen} from './touch/input.js'

// 镜头特写与步行共用一台相机，单独保存环绕角度，退回时沿用进来前的朝向。
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n))
export const newPortrait=()=>({level:0,zoom:0,azimuth:0,pitch:.07})
export function adjustPortrait(p,amount,facing){
  if(!Number.isFinite(amount)||!amount)return p.level>0
  if(p.level<=0&&amount>0){
    p.azimuth=facing+.12;p.pitch=.07
    p.zoom=.05
  }
  p.level=clamp(p.level+amount,0,1)
  if(p.level<.002)p.level=0
  return p.level>0
}
export function turnPortrait(p,dx,dy){
  p.azimuth-=dx
  p.pitch=tiltPitch(p.pitch,dy,-.28,.37)
}
export function framePortrait(p,dt,aspect=1){
  p.zoom+=(p.level-p.zoom)*(-Math.expm1(-dt*20))
  if(Math.abs(p.level-p.zoom)<.001)p.zoom=p.level
  return Math.max(.168,.092/Math.max(.32,aspect))+.53*(1-p.zoom)**2
}
export const wheelDelta=(value,mode)=>clamp(-value*(mode===1?32:mode===2?110:1)*.0028,-.4,.4)
export function attachPortrait(canvas,{zoom,allowed}){
  const win=canvas.ownerDocument?.defaultView||window
  const points=new Map()
  let size=0,held=false
  function span(){
    const [a,b]=points.values()
    return Math.hypot(a[0]-b[0],a[1]-b[1])
  }
  function down(e){
    if(e.pointerType!=='touch'||!allowed()||points.size>=2)return
    points.set(e.pointerId,[e.clientX,e.clientY])
    if(points.size===2){
      held=true;size=span()
      try{canvas.setPointerCapture(e.pointerId)}catch{ /* 合成事件 */ }
    }
  }
  function move(e){
    const p=points.get(e.pointerId)
    if(!p)return
    p[0]=e.clientX;p[1]=e.clientY
    if(points.size===2){
      const next=span()
      if(size>10&&next>10&&allowed())zoom(Math.log(next/size)*1.12)
      size=next
    }
  }
  function release(e){
    points.delete(e.pointerId)
    if(!points.size)held=false
  }
  function reset(){points.clear();held=false}
  function wheel(e){
    if(points.size||isHudDrawerOpen()||e.ctrlKey||e.metaKey||e.altKey||!e.deltaY||
      e.defaultPrevented||!allowed()||!takeMouse(e))return
    if(e.cancelable)e.preventDefault()
    zoom(wheelDelta(e.deltaY,e.deltaMode))
  }
  function overlayWheel(e){
    if(e.target?.closest?.('.sz-touch-zone'))wheel(e)
  }
  win.addEventListener('wheel',overlayWheel,{passive:false})
  canvas.addEventListener('wheel',wheel,{passive:false})
  canvas.addEventListener('pointerdown',down)
  canvas.addEventListener('pointermove',move)
  canvas.addEventListener('pointerup',release)
  canvas.addEventListener('pointercancel',release)
  canvas.addEventListener('lostpointercapture',release)
  win.addEventListener('blur',reset)
  return {
    pinching:()=>held,
    dispose(){
      win.removeEventListener('wheel',overlayWheel)
      canvas.removeEventListener('wheel',wheel)
      canvas.removeEventListener('pointerdown',down)
      canvas.removeEventListener('pointermove',move)
      canvas.removeEventListener('pointerup',release)
      canvas.removeEventListener('pointercancel',release)
      canvas.removeEventListener('lostpointercapture',release)
      win.removeEventListener('blur',reset)
    }
  }
}
