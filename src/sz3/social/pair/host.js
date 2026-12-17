import {pairCarCode, pairPosition, pairSuspended} from './wire.js'

function atRest(v) {
  return Math.abs(v.speed)<=.5&&Math.hypot(v.vx,v.vz)<=.5&&Math.abs(v.yawRate)<.12
}
function ready(p) {
  return p?.scene==='street'&&pairPosition(p.x,p.y,p.z)&&
    !p.car&&!p.pose&&p.gesture!==30&&p.gesture!==31
}

// The peer can only request a view. The street remains the sole authority for
// position, the current vehicle, user input, panels, restrictions and progress.
export function streetHost({read,drive,walking,safe,blocked,choosing=()=>false,pausedByMenu=()=>false,enter,leave,stalled}) {
  let origin=null, pending=null, stoppedAt=0, waiting=false
  const clearStop=()=>{pending=null;stoppedAt=0}
  function eligible(role,phase,peer,now) {
    const s=read()
    const guest=role==='guest',onboard=guest&&phase==='ride'
    if(!peer||s.ride||s.portrait||s.job||s.task?.until||s.delivery||s.route||
       (onboard?s.panel!=='scenic':s.panel)||drive.photoActive||drive.bicycle||
       !(s.hp>0)||blocked(s)) {
      clearStop()
      return null
    }
    const v=drive.vehicle
    if(guest) {
      clearStop()
      if(choosing()||drive.mode!=='walk'||v)return null
      const self=walking(now)
      if(!ready(self)||self.gesture||peer.pose!==7||!peer.car)return null
      if(onboard) {
        if(!origin||self.x!==origin.x||self.y!==origin.y||self.z!==origin.z)return null
      }else if(!safe(self))return null
      return {self,peer,car:peer.car}
    }
    const car=pairCarCode(v)
    const held=v?.paused&&pausedByMenu(v)?v:null
    if(drive.mode!=='drive'||!car||!(v.condition>0)||pairSuspended(v,held)||
        !['near','far'].includes(drive.carView)) {
      clearStop()
      return null
    }
    if(phase==='invite') {
      if(!atRest(v)||!ready(peer)||peer.gesture||!safe(peer)) {
        clearStop()
        return null
      }
      if(v!==pending||now<stoppedAt){pending=v;stoppedAt=now}
      if(now-stoppedAt<500)return null
    } else clearStop()
    const self=walking(now)
    if(self.pose!==7||self.car!==car||!pairPosition(self.x,self.y,self.z))return null
    if(phase==='invite'&&(Math.hypot(self.x-peer.x,self.z-peer.z)>1.6||
      Math.abs(self.y-peer.y)>.32))return null
    return {self,peer,car,vehicle:v,held}
  }
  function reset() {
    clearStop()
    if(waiting){waiting=false;stalled(false)}
    if(origin){origin=null;leave()}
  }
  function transition(card) {
    if(!card){reset();return}
    if(card.phase==='riding'&&!origin) {
      origin=walking()
      enter()
    }
  }
  function lag(value) {
    if(origin&&waiting!==value){waiting=value;stalled(value)}
  }
  return {eligible,transition,reset,lag,choosing}
}
