// Ephemeral, render-only. Consumers must never use this for steps, NPC
// interactions, collision, traffic offences, rewards, saving or network sends.
export function createScenery() {
  const listeners=new Set()
  const pose={x:0,y:0,z:0,yaw:0,ms:0,speed:0,stale:false}
  let active=false
  function update(frame){
    const visible=!!frame
    if(visible){
      const elapsed=frame.ms-pose.ms
      const meters=Math.hypot(frame.x-pose.x,frame.z-pose.z)*5
      if(!active||frame.stale||pose.stale||elapsed<0||elapsed>350){
        pose.speed=0
      }else if(elapsed>0){
        const speed=meters*1000/elapsed
        if(speed<=105)pose.speed+=(speed-pose.speed)*(1-Math.exp(-elapsed/155))
        else pose.speed=0
      }
      pose.x=frame.x;pose.y=frame.y;pose.z=frame.z;pose.yaw=frame.yaw
      pose.ms=frame.ms;pose.stale=frame.stale
    }else if(active){
      pose.x=pose.y=pose.z=pose.yaw=pose.ms=pose.speed=0
      pose.stale=false
    }
    if(active===visible)return
    active=visible
    for(const fn of listeners)fn()
  }
  return {read:()=>active?pose:null,live:()=>active,update,
    subscribe:fn=>{listeners.add(fn);return ()=>listeners.delete(fn)}}
}
export const scenicView=createScenery()
