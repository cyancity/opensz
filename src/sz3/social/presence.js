import {blendPose,hasCycleTag} from './pose.js'
import {validState} from './roomRules.js'
import {bearing} from './bearing.js'

export const names=Object.freeze([
  '', '荔枝','白鹭','海盐','木棉','橘子','香樟','青柠','夏至',
  '星河','云朵','榕树','西柚','纸鸢','椰青','贝壳','小满',
  '海风','冬青','彩虹','傍晚','晨曦','沙鸥','桂圆','琥珀',
  '水杉','薄荷','红豆','微雨','风铃','玉兰','远帆','小麦',
])
export const phrases=Object.freeze([
  '嗨，见到你啦','我在这里','一起走走？','来张合照吧',
  '等我一下','去喝杯茶？','跟我来','我在拍照',
  '走，去天台','出发吧','在车旁等你','慢慢来',
  '谢谢你','这里风景真好','今天辛苦了','下次见',
])
export const label=p=>names[p?.name]?names[p.name]+' · '+p.id:'同行者'
export const pingOk=n=>Number.isInteger(n)&&n>=0&&n<phrases.length

// Buffer one packet so an uneven 12 Hz stream still moves smoothly. Stationary
// peers don't send heartbeats. Only the transport can declare them offline.
export function createPresence(now,hidden=()=>false){
  const tracks=new Map()
  function update(id,state,at=now()){
    const t=tracks.get(id)
    if(!t||!validState(state))return false
    const before=t.frames.at(-1)
    if(before&&at<before.time)return false
    if(hidden(id)||!before||before.scene!==state.scene||before.car!==state.car||at-before.time>750){
      t.frames.length=0
      t.ping=''
    }
    if(t.frames.length>=5)t.frames.shift()
    t.frames.push({...state,time:at})
    return true
  }
  function roster(people,self){
    const live=new Set()
    for(const p of people){
      if(p.id===self||!p.online)continue
      live.add(p.id)
      const t=tracks.get(p.id)
      if(!t)tracks.set(p.id,{id:p.id,name:names[p.name],frames:[],ping:'',until:0})
      if(p.state)update(p.id,p.state)
      else if(t){t.frames.length=0;t.ping=''}
    }
    for(const id of tracks.keys())if(!live.has(id))tracks.delete(id)
  }
  function silence(id){
    const t=tracks.get(id)
    if(!t)return
    t.ping=''
    t.until=0
    // Stationary players don't send a heartbeat. Keep only their latest
    // position for a possible restore, never a playback of hidden movement.
    if(t.frames.length>1)t.frames.splice(0,t.frames.length-1)
  }
  function ping(id,value){
    const t=tracks.get(id)
    if(!t||hidden(id)||!pingOk(value))return false
    t.ping=phrases[value]
    t.until=now()+3600
    return true
  }
  function list(zone,at=now()){
    const result=[],time=at-104
    for(const {id,name,frames,ping,until} of tracks.values()){
      if(hidden(id)||!frames.length||frames.at(-1).scene!==zone)continue
      while(frames.length>2&&frames[1].time<=time)frames.shift()
      const [a,b]=frames
      const state=b?blendPose(a,b,Math.max(0,Math.min(1,(time-a.time)/Math.max(1,b.time-a.time)))):blendPose(null,a,1)
      const item={id,name,state,ping:until>at?ping:''}
      // Local monotonic receive time. Rendering/interpolating the same pose
      // again must not renew another player's permission for a photograph.
      if(zone==='roof')item.receivedAt=frames.at(-1).time
      result.push(item)
    }
    return result
  }
  // Outside the render loop we show coarse relative distance, never GPS data.
  function relative(id,here,view){
    const peer=tracks.get(id)?.frames.at(-1)
    if(hidden(id)||!peer||!here||peer.scene==='away')return {scene:'away'}
    if(peer.scene!==here.scene)return {scene:peer.scene}
    return bearing(here,peer,view)
  }
  function point(id){
    const s=tracks.get(id)?.frames.at(-1)
    return !hidden(id)&&s?.scene==='street'?[s.x,s.z]:null
  }
  function nearOnFoot(id,here){
    const peer=tracks.get(id)?.frames.at(-1)
    return !hidden(id)&&[here,peer].every(s=>s?.scene==='street'&&s.car===0&&s.pose<7&&!hasCycleTag(s))&&
      Math.abs(here.y-peer.y)<=.32&&Math.hypot(here.x-peer.x,here.z-peer.z)<=2.4
  }
  const latest=id=>hidden(id)?null:tracks.get(id)?.frames.at(-1)??null
  return {roster,update,ping,list,relative,point,latest,nearOnFoot,silence,clear:()=>tracks.clear()}
}
