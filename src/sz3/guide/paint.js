import {Vector4} from 'three'
import {view} from './camera.js'
import {bearing} from './targets.js'
import {markerFrame,placeMarker,projectMarker} from './layout.js'

const controls='.city-balance,.city-task-toggle,.city-bar,.city-tools,.szhud-minimap,.sz-order-badge,.city-screen-slot,.sz-drive-hint,.szhud-toast,.mod-status,.meet-beacon,.meet-beacon>span,.meet-trip-glass'
const vehicleLessons=new Set(['rules','gas','brake','exit'])
const avoid='.sz-touch-stick,.szhud-hints,.sz-quick-bar,.hand-actions'
function rects(selector) {
  return Array.from(document.querySelectorAll(selector),el=>el.getBoundingClientRect())
    .filter(r=>r.width && r.height)
}

// The notification baseline comes from both the HUD and live toasts.
// Measure after CSS has chosen it, including any wrapped vehicle name.
function fitBanner(banner,keys,width,height,safe) {
  if (!banner) return null
  const style=banner.style
  const reset=()=>{
    for (const name of ['--guide-center','--guide-width','--guide-drop']) style?.removeProperty?.(name)
  }
  reset()
  let box=banner.getBoundingClientRect()
  if (!style || !box.height) return box
  const start=box.top, gap=8
  // If several context keys block an entire row, try below that row.
  // Recheck the height after narrowing, since the text may wrap again.
  for (let i=0;i<4;i++) {
    const row=keys.filter(r=>r.top<box.bottom+gap && r.bottom+gap>box.top)
    if (!row.some(r=>r.left<box.right+gap && r.right+gap>box.left)) break
    let left=safe.left+gap, center, space=0
    const end=width-safe.right
    for (const key of row.sort((a,b)=>a.left-b.left).concat({left:end,right:end})) {
      const room=key.left-gap-left
      if (room>space) { space=room; center=left+room/2 }
      left=Math.max(left,key.right+gap)
    }
    if (space>=160) {
      style.setProperty('--guide-width',Math.min(space,424)+'px')
      style.setProperty('--guide-center',center+'px')
    } else {
      const below=Math.max(...row.map(r=>r.bottom))+gap
      if (below+box.height>height-safe.bottom) break
      reset()
      style.setProperty('--guide-drop',below-start+'px')
    }
    box=banner.getBoundingClientRect()
  }
  return box
}

// Short screens have very little sky above an approaching signal. Use the
// free part of the top row before adding any new rows near the horizon.
export function driveSlot(width,height,safe,occupied) {
  if(width<=height||height>610)return null
  const top=safe.top+10,edge=top+53
  let left=safe.left+10,best=null
  const right=width-safe.right-10
  const row=occupied.filter(box=>box.top<edge+6&&box.bottom>top-6)
    .sort((a,b)=>a.left-b.left)
  for(const box of [...row,{left:right+8,right}]){
    const end=Math.min(right,box.left-8)
    const span=end-left
    if(span>=185&&span>(best?.span??0))best={top,left:(left+end)/2,span}
    left=Math.max(left,box.right+8)
  }
  return best
}

function measure(layer,banner) {
  const width=layer.clientWidth, height=layer.clientHeight
  const css=getComputedStyle(layer)
  const safe={left:parseFloat(css.paddingLeft),right:parseFloat(css.paddingRight),
    top:parseFloat(css.paddingTop),bottom:parseFloat(css.paddingBottom)}
  const hud=rects(controls)
  const header=hud.filter(r=>r.top<height*.45 && r.height<height*.5)
  // Allow for the toast's entry translation while it slides into place.
  const top=Math.ceil(Math.max(safe.top+44,...header.map(r=>r.bottom)))+10
  const keys=rects('.sz-touch-actions button,.sz-paddle-status:not(:empty)')
  const occupied=hud.concat(keys,rects(avoid))
  layer.style.setProperty('--guide-top',top+'px')
  const slot=vehicleLessons.has(banner?.dataset?.id)&&driveSlot(width,height,safe,occupied)
  banner?.style?.removeProperty?.('--guide-road')
  let box
  if(slot){
    const style=banner.style
    style.removeProperty('--guide-drop')
    style.setProperty('--guide-road',slot.top+'px')
    style.setProperty('--guide-width',Math.min(424,slot.span)+'px')
    style.setProperty('--guide-center',slot.left+'px')
    box=banner.getBoundingClientRect()
  }else box=fitBanner(banner,keys,width,height,safe)
  return {width,height,top,frame:markerFrame(width,height,safe),occupied,
    banner:box?.height ? box : null}
}

export function painter(layer) {
  const badges=Array.from(layer.querySelectorAll('.sz-guide-marker'))
  const clip=new Vector4()
  let until=0, layout, lastToast, lastTip, lastBanner
  return function paint(now,toast,tip,points,pos,yaw) {
    const banner=tip && layer.querySelector?.('.sz-guide-tip')
    if (now>=until || toast!==lastToast || tip!==lastTip || banner!==lastBanner ||
        layer.clientWidth!==layout.width || layer.clientHeight!==layout.height) {
      layer.toggleAttribute('data-toast',!!toast)
      layout=measure(layer,banner)
      until=now+250
      lastToast=toast
      lastTip=tip
      lastBanner=banner
    }
    const {width,height,top,frame}=layout
    const occupied=layout.occupied.slice()
    if (tip) occupied.push(layout.banner ?? {left:width/2-218,right:width/2+218,top,bottom:top+54})
    const {camera}=view
    for (const el of badges) {
      const point=points.find(t=>t.kind===el.dataset.kind)
      if (!point) {
        if (!el.hidden) el.hidden=true
        continue
      }
      if (camera) {
        clip.set(point.x,point.y,point.z,1)
          .applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix)
      }
      const projection=projectMarker(camera ? clip : null,bearing(pos,yaw,point),width,height,frame)
      const p=placeMarker(projection,frame,occupied)
      if (!p) { el.hidden=true; continue }
      if (el.hidden) el.hidden=false
      const edge=p.angle!==null
      const text=point.action+(edge?' '+point.metres+'m':'')
      el.toggleAttribute('data-edge',edge)
      el.style.transform='translate3d('+Math.round(p.x)+'px,'+Math.round(p.y)+'px,0) translate(-50%,-50%)'
      if (edge) el.style.setProperty('--direction',Math.round(p.angle)+'deg')
      const label=el.lastElementChild
      if (label.textContent!==text) label.textContent=text
    }
  }
}
