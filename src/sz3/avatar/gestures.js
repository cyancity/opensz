// Frame state is local and transient. No store or save can grant access to
// arbitrary animation code. IDs here are the complete selectable vocabulary.
export const gestureList=Object.freeze([
  ['wave','挥手',2.65],['like','点赞',2.65],['heart','比心',3.1],['clap','鼓掌',3.2],
  ['selfie','自拍',4.8],['dance','跳舞',6.8],['call','打电话',4.4],['stretch','伸懒腰',3.4],
  ['crouch','蹲下',Infinity],['sit','坐下',Infinity],
].map(([id,label,duration])=>Object.freeze({id,label,duration})))
const clips=new Map(gestureList.map(clip=>[clip.id,clip]))
clips.set('browse',{id:'browse',duration:3.8})
const clamp=v=>Math.max(0,Math.min(1,Number.isFinite(v)?v:0))
export const gesturePose={
  id:null,weight:0,time:0,idle:0,auto:false,wheelOpen:false,eyeOffset:0,
  seat:null,face:null,slide:0,slideJump:0,lean:0,photo:false,restoreView:false,
  routeHold:null,streetCardOpen:false,
  // 交换名片过场播放中：镜头推近，交谈卡片暂时让出画面。
  cutscene:false,
}
export function setLocomotion(slide=0,slideJump=0,lean=0){
  gesturePose.slide=clamp(slide)
  gesturePose.slideJump=clamp(slideJump)
  gesturePose.lean=clamp(lean)-clamp(-lean)
}

export function startGesture(id,{seat=null,auto=false,photo=false,route=null}={},g=gesturePose){
  if(!clips.has(id)||(!auto&&id==='browse'))return false
  g.id=id;g.weight=g.time=g.idle=0
  g.auto=auto
  g.photo=photo
  g.face=null
  g.seat=id==='sit'?seat:null
  // A passing wave only pauses the current route. Never re-install a stale
  // route when the player takes over or starts a different trip.
  g.routeHold=id==='wave'&&!auto&&!photo?route:null
  return true
}
export function stopGesture(g=gesturePose){
  g.id=g.seat=g.face=g.routeHold=null
  g.auto=g.photo=false
  g.weight=g.time=g.idle=g.eyeOffset=0
}
export function itemInMotion(hands,now){
  return !!(hands.item&&!hands.hidden&&(hands.item==='phone'||now<hands.start+hands.duration))
}
export function tickGesture(dt,context,g=gesturePose,random=Math.random){
  dt=Math.max(0,Math.min(.1,dt))
  if(context.blocked||context.moving||g.slide>0||g.slideJump>0||
    (g.id&&g.photo&&!context.photo)||(g.routeHold&&context.photo)||context.handBusy||
    (g.auto&&(context.occupied||Math.abs(g.lean)>.03))){
    stopGesture(g)
    return
  }
  if(g.wheelOpen)return
  if(!g.id){
    if(context.photo||context.occupied||context.noIdle||Math.abs(g.lean)>.03){g.idle=0;return}
    g.idle+=dt
    if(g.idle<8-1e-7)return
    startGesture(random()<.5?'stretch':'browse',{auto:true},g)
  }
  g.time+=dt
  const clip=clips.get(g.id)
  const end=g.photo?Infinity:clip.duration
  if(g.time>=end){stopGesture(g);return}
  const t=clamp(Math.min(g.time/.32,(end-g.time)/.34))
  g.weight=t*t*(3-2*t)
}
