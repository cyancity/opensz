import {cycleTags} from '../pose.js'
import {radius,front,rear} from '../../cycling/art/layout.js'

// Same metres and gear ratio as the local shared-bike dynamics. The receiver
// only has an interpolated position and heading, never throttle or brake data.
const tyre=radius/100,base=(front-rear)/100,gear=2.35
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n))

export function makeCadence(){
  const f={wheel:0,pedal:0,speed:0,lean:0,turn:0,lift:0}
  let x,z,yaw
  function reset(){
    x=undefined
    f.wheel=f.pedal=f.turn=f.lean=f.lift=f.speed=0
  }
  function advance(s,dt){
    const first=x===undefined
    const dx=first?0:(s.x-x)*5,dz=first?0:(s.z-z)*5
    const delta=first?0:s.yaw-yaw
    x=s.x
    z=s.z
    yaw=s.yaw
    const lifted=s.gesture===cycleTags.lift
    // Teleports, re-entry after culling and network gaps must not spin the
    // cranks through several metres in one frame.
    if(first||Math.hypot(dx,dz)>1.8){
      f.speed=s.pose===2?6:s.pose===1?3:0
      f.lean=f.turn=0
      f.lift=lifted?.18:0
      return f
    }
    const change=Math.atan2(Math.sin(delta),Math.cos(delta))
    const heading=yaw-change/2
    const distance=dx*Math.sin(heading)+dz*Math.cos(heading)
    const spin=distance/tyre
    f.wheel+=spin
    // A backward push rotates the tyres, not the freewheel.
    if(spin>0&&s.pose!==0)f.pedal+=spin/gear
    if(dt>0){
      const speed=clamp(distance/dt,-1.3,33/3.6)
      f.speed+=(speed-f.speed)*(1-Math.exp(-16*dt))
      if(Math.abs(f.speed)<.02)f.speed=0
      const moving=Math.abs(distance)>.0001
      const limit=Math.atan(.64/(1+f.speed*f.speed/9))
      const turn=moving?clamp(Math.atan(-base*change/distance),-limit,limit):0
      const lean=moving?clamp(Math.atan(-f.speed*change/dt/9.81),-.26,.26):0
      f.turn+=(turn-f.turn)*(1-Math.exp(-12*dt))
      f.lean+=(lean-f.lean)*(1-Math.exp(-9*dt))
      f.lift=clamp(f.lift+(lifted?1:-1.6)*dt,0,.22)
    }
    return f
  }
  return {advance,reset}
}
