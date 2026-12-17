import {bindVisitRoom} from '../../npc-lab/friends/visit.js'

// One invitation per mounted crowd. Distances are street units (5 m each).
const leaveRange=12, speed=.28
const unsuitable='这里不适合见面，换到宽敞的人行道再试'
const distance2=(n,x,z)=>(n.x-x)**2+(n.z-z)**2

function idleSlot(walkers,count,x,z){
  // Prefer a slot that survives traffic quality changes. Never evict a
  // neighbour, someone in conversation, or a recovering pedestrian.
  let best=4**2,index=-1
  for(let i=0;i<Math.min(50,count);i++){
    const n=walkers[i]
    if(n.residentId!=null)continue
    if(!n.placed)return i
    if(n.down||n.chat||n.answer||n.friendId!=null)continue
    const d=distance2(n,x,z)
    if(d>best){index=i;best=d}
  }
  return index
}

function occupied(walkers,count,except,x,z,r){
  for(let i=0;i<count;i++){
    const n=walkers[i]
    if(n!==except&&n.placed&&distance2(n,x,z)<r*r)return true
  }
  return false
}

// A short, fixed walk toward the invitation point. Validate the whole
// corridor, including the gap to the player, before borrowing a crowd slot.
function approach(state,scene,count,px,pz,clearance){
  const yaw=scene.yaw()
  if(!scene.ground(state,px,pz))return null
  for(const offset of [0,1,-1,2,-2,3,-3,4,-4,5,-5,6]){
    const angle=yaw+offset*Math.PI/6,sn=Math.sin(angle),cs=Math.cos(angle)
    const x=px+sn*1.08,z=pz+cs*1.08
    const endX=px+sn*.48,endZ=pz+cs*.48
    if(distance2(scene.origin,x,z)<=clearance**2||
      occupied(state.walkers,count,null,x,z,.33)||
      occupied(state.walkers,count,null,endX,endZ,.22)||
      !state.canTalk(px,pz,{x,z}))continue
    let y=0
    for(let i=1;i<=27;i++){
      y=scene.ground(state,px+sn*i*.04,pz+cs*i*.04)
      if(!y)break
    }
    if(y)return {x,z,y,yaw:angle+Math.PI,endX,endZ}
  }
  return null
}

export function bindArrival(state,target,scene,clearance){
  const advance=state.advance
  let request=null,actor=null,slot=-1,generation,waiting,blocked,recheck
  function leave(){
    if(actor){
      delete actor.friendId
      if(actor.generation===generation)actor.placed=false
    }
    actor=request=null
    if(state.advance===step)state.advance=advance
  }
  function clear(message){
    room.clear()
    if(message)scene.notify(message)
  }
  // Phone panels pause movement. They must not bypass the real walkable
  // corridor, valid player state and crowd capacity checks before billing.
  function local(id){
    const pos=scene.position?.()
    for(let i=0;i<state.active;i++){
      const n=state.walkers[i]
      if(!n.placed||n.residentId!==id)continue
      if(n.down||!pos||!Number.isFinite(pos[0]+pos[1]+n.x+n.z)||scene.unavailable()||!state.canTalk(pos[0],pos[1],n)){
        return {hint:'好友已在这片街区，走到能看见对方的地方再打招呼。'}
      }
      const dx=n.x-pos[0],dz=n.z-pos[1],range=Math.hypot(dx,dz)
      if(range<=1.6)return {talk:true,hint:'就在身边，可以直接打招呼。'}
      const turn=scene.yaw()-Math.atan2(dx,dz)
      const index=(Math.round(turn*4/Math.PI)%8+8)%8
      const direction=['↑ 前方','↗ 右前方','→ 右边','↘ 右后方','↓ 身后','↙ 左后方','← 左边','↖ 左前方'][index]
      return {hint:direction+'约 '+Math.round(range*5)+' 米，走近后点本人打招呼。'}
    }
    return null
  }
  function preflight(){
    const pos=scene.position?.()
    const count=state.active
    if(!pos||!Number.isFinite(pos[0]+pos[1])||scene.unavailable()||
      !(count>0)||count>state.walkers.length)return false
    const [px,pz]=pos
    return idleSlot(state.walkers,count,px,pz)>=0&&!!approach(state,scene,count,px,pz,clearance)
  }
  function enter(person){
    request=person
    state.advance=step
  }
  const room=bindVisitRoom(target,{now:()=>scene.now(),preflight,enter,leave,local,notify:scene.notify})
  function start(walkers,count,px,pz){
    slot=idleSlot(walkers,count,px,pz)
    const path=slot>=0&&approach(state,scene,count,px,pz,clearance)
    if(!path)return false
    generation=(walkers[slot].generation??0)+1
    actor=walkers[slot]={...path,generation,placed:true,friendId:request.id,
      style:scene.style(request),speed,keep:22,fallback:false,face:path.yaw,
      down:0,answer:0,chat:0,fall:0,wave:0,touching:false,paused:false}
    waiting=false
    blocked=0
    recheck=0
    return true
  }
  function move(walkers,count,dt,px,pz,grace){
    const n=actor,dx=n.endX-n.x,dz=n.endZ-n.z,left=Math.hypot(dx,dz)
    const k=Math.min(1,speed*dt/left)
    const x=n.x+dx*k,z=n.z+dz*k
    const y=scene.ground(state,x,z)
    if(!y||occupied(walkers,count,n,x,z,.15)){
      blocked+=dt
      if(blocked>=3)clear(unsuitable)
      return false
    }
    blocked=0
    const close=(x-px)**2+(z-pz)**2<=Math.max(.36,grace?clearance:0)**2
    if(!close){n.x=x;n.z=z;n.y=y}
    if(close||k===1){
      waiting=true
      if(distance2(n,px,pz)<=1.6**2&&state.canTalk(px,pz,n))scene.notify(request.name+'到了，可以走近交谈')
      else scene.notify(request.name+'已到约见地点')
      return false
    }
    n.face=Math.atan2(dx,dz)
    return true
  }
  function update(walkers,count,dt,px,pz,grace,driving){
    room.sweep()
    if(!request)return false
    if(!Number.isFinite(px+pz)||
      (actor&&(slot>=count||walkers[slot]!==actor||actor.generation!==generation||
        !actor.placed||actor.down||distance2(actor,px,pz)>leaveRange**2))){
      return clear()
    }
    if(driving||scene.unavailable())return clear(actor?null:unsuitable)
    if(!(dt>0)||scene.paused())return false
    if(!actor){
      const nearby=local(request.id)
      if(nearby)return clear(nearby.hint)
      if(!start(walkers,count,px,pz))return clear(unsuitable)
    }
    // A car or fixture may appear after we have stopped. Recheck only the
    // occupied spot twice per second, without scanning the crowd again.
    recheck-=dt
    if(recheck<=0){
      recheck=.5
      if(!state.free(actor.x,actor.z,0))return clear(unsuitable)
    }
    if(!waiting&&!actor.chat&&!actor.answer&&move(walkers,count,Math.min(dt,.1),px,pz,grace))return true
    if(actor&&distance2(actor,px,pz)<=1.6**2)actor.face=Math.atan2(px-actor.x,pz-actor.z)
    return false
  }
  function step(walkers,count,dt,px,pz,grace,driving){
    const moving=update(walkers,count,dt,px,pz,grace,driving)
    const n=actor
    if(!n)return advance(walkers,count,dt,px,pz,grace,driving)
    // Use steering's stationary branch so neighbours still avoid this actor.
    // Preserve real speaker leases and never expose the temporary hold to HUD.
    const chat=n.chat
    n.chat=dt+1
    try{
      advance(walkers,count,dt,px,pz,grace,driving)
    }finally{
      n.chat=Math.max(0,chat-dt)
      n.paused=!moving
    }
  }
  return room.dispose
}
