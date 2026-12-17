import {cleanPose} from '../../hand/publicPose.js'
import {gestureNames,hasCycleTag,rightNames} from '../pose.js'

const durations=Object.freeze({receive:780,sip:1740,shake:960,lift:1020,eat:2300,phone:520,photo:480})
const colors={phone:'#284456',tea:'#db7194',lemon:'#e8b452',coffee:'#956040'}
const paper=['#cc9d63','#2d9286','#b96f84','#d09c56','#4c6477']
const packs=Array.from({length:6},(_,size)=>paper.slice(0,size).map(color=>({variant:'bag',color})))

// Only the animation shape goes through. No wallet, product identifiers,
// shop, text, order, custom palette or timestamps from the remote player.
export function propPose(s,pose,now){
  if(hasCycleTag(s))return {gesture:null,hands:null}
  const code=gestureNames[s.gesture]
  const action=Object.hasOwn(durations,code)?code:null
  const gesture=pose==='sit'||pose==='crouch'?pose:action?null:code
  const h=cleanPose({gesture,action,bags:s.left,right:rightNames[s.right]})
  if(pose==='stun'||pose==='slide'||pose==='jump')h.gesture=null
  const left=h.bags?{item:'bag',side:'left',variant:'bag',color:paper[0],pack:packs[h.bags]}:null
  const right=h.right?{item:h.right==='lemon'?'tea':h.right,variant:h.right,color:colors[h.right],side:'right'}:null
  const meal=h.action==='eat'
  const active=meal?{item:'bag',side:'left',variant:'meal'}:h.action==='lift'?left:right||left
  if(!active)return {gesture:h.gesture,hands:null}
  Object.assign(active,{action:h.action,start:now,duration:durations[h.action]||0})
  return {gesture:h.gesture,hands:{...active,left,right}}
}
