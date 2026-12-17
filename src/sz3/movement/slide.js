// 5 m per scene unit. Preserve the actual run-in speed and physical friction,
// independent of how often the browser calls the movement controller.
const minLaunch=8.6/5, brake=5.2/5, maxTime=1.05, endSpeed=3.2/5, cooldown=.45
export function newMoves(){
  return {slide:0,lean:0,jump:0,queued:0,time:0,cool:0,speed:0,dirX:0,dirZ:0,
    jumpFromSlide:false,dx:0,dz:0,runIn:0,runX:0,runZ:0,bufferX:0,bufferZ:0}
}
export function clearMoves(m){
  Object.assign(m,newMoves())
}
function finish(m){
  if(m.speed>0)m.cool=cooldown
  m.speed=m.time=0
}
export function beginSlide(m,vx,vz,sprinting,blocked){
  const speed=Math.hypot(vx,vz)
  if(blocked||m.cool>0||m.speed>0||!(speed>.01)||!sprinting||!Number.isFinite(speed))return false
  m.dirX=vx/speed;m.dirZ=vz/speed
  m.speed=Math.max(minLaunch,speed)
  m.time=m.runIn=0
  return true
}
// A landing buffer helps mobile taps; a press in mid-air cannot double jump.
export function queueLift(m,vx,vz){
  m.queued=.12
  m.bufferX=vx;m.bufferZ=vz
}
export function tryLift(m,grounded,launch){
  if(!grounded||m.queued<=0)return false
  const sliding=m.speed>0
  const speed=m.speed
  m.queued=0
  launch(sliding?speed*m.dirX:m.bufferX,sliding?speed*m.dirZ:m.bufferZ)
  m.jumpFromSlide=sliding
  finish(m)
  return true
}
const smooth=(a,b,t)=>Math.abs(a-b)<.001?b:a+(b-a)*(1-Math.exp(-t))

export function updateMoves(m,dt,dx,dz,lean,grounded,halt,run=false){
  dt=Math.min(.1,Math.max(0,dt))
  m.cool=Math.max(0,m.cool-dt)
  m.queued=Math.max(0,m.queued-dt)
  m.dx=dx;m.dz=dz
  if(halt){
    m.queued=m.runIn=0
    m.jumpFromSlide=false
    finish(m)
  }
  if(!grounded&&m.speed>0)finish(m)
  if(grounded)m.jumpFromSlide=false
  if(run&&grounded&&!halt&&!m.speed&&dt>0&&Math.hypot(dx,dz)>.001){
    m.runIn=.12
    m.runX=dx/dt;m.runZ=dz/dt
  }else m.runIn=Math.max(0,m.runIn-dt)
  if(m.speed>0){
    const t=Math.min(dt, Math.max(0,maxTime-m.time), Math.max(0,(m.speed-endSpeed)/brake))
    const stride=(m.speed-.5*brake*t)*t
    m.dx=m.dirX*stride;m.dz=m.dirZ*stride
    m.time+=t;m.speed-=t*brake
    if(t<dt||m.time>maxTime-1e-7||m.speed<endSpeed+1e-7)finish(m)
  }
  m.slide=smooth(m.slide,m.speed?1:0,dt*(m.speed?18:12))
  m.jump=smooth(m.jump,m.jumpFromSlide?1:0,dt*14)
  m.lean=smooth(m.lean,halt||m.speed||!grounded?0:Math.min(1,Math.max(-1,lean)),dt*15)
}
export function contactSlide(m,dx,dz){
  if(!m.speed||dx*m.dirX+dz*m.dirZ>=.24*Math.hypot(m.dx,m.dz))return
  finish(m)
}
export const PEEK=.38/5
export function visibleLean(g,x,z,yaw,height,cast){
  if(!g.lean)return 0
  const reach=PEEK*g.lean
  const fraction=cast(x,z,x+Math.cos(yaw)*reach,z-Math.sin(yaw)*reach,.04,height,height)
  return g.lean*(fraction<1?Math.max(0,fraction-.08):1)
}
