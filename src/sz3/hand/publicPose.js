import {LEFT,RIGHT,MEAL,gripMask} from './handMask.js'
import {maxBags} from './state.js'

// Optional coarse animation signal. No networking or persistence here.
// Never forward a hand, gesture, receipt or player record as a whole.
const gestures=new Set(['wave','like','heart','clap','selfie','dance','call','stretch','crouch','sit'])
const drinks=new Set(['tea','lemon','coffee'])
const actions=new Set(['receive','lift','sip','shake','eat','phone','photo'])

export function cleanPose(value){
  const gesture=gestures.has(value?.gesture)?value.gesture:null
  const seated=gesture==='sit'
  let action=actions.has(value?.action)?value.action:null
  let bags=Number.isInteger(value?.bags)&&value.bags>0&&value.bags<=maxBags?value.bags:0
  let right=value?.right==='phone'||drinks.has(value?.right)?value.right:null
  if(gesture&&gesture!=='wave'&&gesture!=='like'&&gesture!=='crouch'&&!seated){
    return {gesture,bags:0,right:null,action:null}
  }
  if(gesture&&!seated)action=null
  if(action==='eat')return {gesture,bags:0,right:null,action}
  if(seated&&action!=='lift'||gesture==='crouch')bags=0
  if((gesture==='wave'||gesture==='like')&&bags)right=null
  if(action==='lift'&&!bags||action==='receive'&&!bags&&!right||
    (action==='phone'||action==='photo')&&right!=='phone'||
    (action==='shake'||action==='sip')&&!drinks.has(right))action=null
  return {gesture,bags,right,action}
}

export function publicPose(hands,g,now=performance.now(),onFoot=true){
  if(!onFoot)return cleanPose(null)
  const gesture=g?.auto?null:g?.id
  const mask=gripMask(hands,g,now)
  if(!mask)return cleanPose({gesture})
  const action=now>=hands.start&&now<hands.start+hands.duration?hands.action:null
  const bags=mask&LEFT&&!(mask&MEAL)?hands.left?.pack?.length??1:0
  const prop=hands.right||hands
  const right=mask&RIGHT&&!(mask&MEAL)?prop.variant||prop.item:null
  return cleanPose({gesture,bags,right,action})
}
