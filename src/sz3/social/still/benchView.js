// This transient bridge only exists between the street HUD and its camera.
// No changes to user yaw, pitch, FOV, controls, lens state or stored settings.
export const benchView={shot:null,manual:false}
const signed=a=>Math.atan2(Math.sin(a),Math.cos(a))

export function pairDistance(aspect,fov,span){
  const vertical=2*Math.tan(Math.max(30,Math.min(100,fov))*Math.PI/360)
  // Reserve room for the outer arms, taller heads, lifted drinks and shoes.
  return Math.max(.49,.66/vertical,(span+.232)/(.73*Math.max(.28,aspect)*vertical))
}

export function benchFrame(framing,seat,dt,aspect,fov,yaw,pitch,x,z,view=benchView){
  const shot=view.shot
  const wants=shot&&shot.seat===seat&&!view.manual
  let f=framing.bench
  if(!wants&&!f)return null
  if(f&&Math.hypot(f.x-x,f.z-z)>1.1)f=framing.bench=null
  if(!wants&&!f)return null
  if(!f)f=framing.bench={progress:0,weight:0}
  if(wants){
    f.x=shot.x+.035*shot.sn
    f.z=shot.z+.035*shot.cs
    f.y=seat.floor+.149
    f.arm=pairDistance(aspect,fov,shot.span)
    f.yaw=signed(seat.yaw+(shot.angle||0)-yaw)
    f.pitch=(shot.angle?-.29:-.19)-pitch
  }
  // On standing, blend from the last framing, not from a now missing seat.
  // During a drag the player's deltas pass through at full speed every frame.
  const seconds=framing.reduce?.matches ? .15 : wants ? .46 : view.manual ? .19 : .39
  const delta=Math.min(.1,Math.max(0,dt))/seconds
  f.progress=Math.max(0,Math.min(1,f.progress+(wants?delta:-delta)))
  f.weight=f.progress*f.progress*(3-2*f.progress)
  if(!f.progress){framing.bench=null;return null}
  return f
}

// Observe input without capturing it. Native pointer lock may only emit
// mousemove, and cancelled touches must not hold the composition forever.
export function watchBenchInput(win,view=benchView){
  const controller=new AbortController(),pointers=new Set()
  const on=(type,fn)=>win.addEventListener(type,fn,{capture:true,signal:controller.signal})
  let timer
  function resume(delay){
    win.clearTimeout(timer)
    if(!pointers.size)timer=win.setTimeout(()=>{view.manual=false},delay)
  }
  function release(e){
    if(pointers.delete(e.pointerId))resume(310)
  }
  function down(e){
    if(e.target?.tagName!=='CANVAS'&&win.document.pointerLockElement!==e.target)return
    pointers.add(e.pointerId)
    win.clearTimeout(timer)
    view.manual=true
  }
  on('pointerdown',down)
  on('mousedown',e=>{if(win.document.pointerLockElement&&!pointers.size)down(e)})
  on('mouseup',release)
  on('pointerup',release)
  on('pointercancel',release)
  on('lostpointercapture',release)
  on('mousemove',e=>{
    if(!win.document.pointerLockElement||!(e.movementX||e.movementY))return
    view.manual=true
    resume(420)
  })
  function reset(){pointers.clear();resume(300)}
  on('blur',reset)
  on('sz-controls-release',reset)
  return ()=>{
    controller.abort()
    win.clearTimeout(timer)
    view.manual=false
  }
}
