import {repairSeconds} from '../carCondition.js'
import {isRestricted} from '../order/law.js'
import {itemInMotion} from '../avatar/gestures.js'
import {bikeNearby,liftReason,onBike} from './riding.js'

export const help={id:'help',label:'查看功能',key:'Tab',event:'sz-help'}

export function streetMode(drive){
  if(onBike(drive))return 'bicycle'
  if(drive.mode==='walk'&&!drive.vehicle)return 'walk'
  if(drive.mode==='drive'&&drive.vehicle)return drive.vehicle.kind==='car'?'car':'moto'
  return null
}

export function available(s,drive,script){
  return !!streetMode(drive)&&!drive.photoActive&&!s.panel&&!s.ride&&!s.job&&!s.portrait&&
    !s.task?.until&&s.camMode!=='overlook'&&!script.open&&!script.report
}

export function shortcuts(mode,restricted=false,nearBike=false){
  if(mode==='bicycle')return [['C','按住翘头'],['V','视角'],['F','下车']]
  const walk=mode==='walk'
  return [
    ...(mode==='car'?[['C','视角'],['V','驾驶席']]:[['V','视角']]),
    ...(walk?[['Y','动作'],['E','交谈'],['K','好友']]:[]),
    ...(walk&&restricted&&!nearBike?[]:[['F',walk?(nearBike?'骑车':'上车'):'下车']]),
    ...(walk||restricted?[['B','拍照']]:[]),
    ...(restricted?[['M','地图'],['O','设置']]:[])
  ]
}

// Re-evaluate on activation. A car may finish repairs or the player may
// change mode while the pointer is over a sector.
export function actions(s,drive,sz,motion,pose,hands,now=performance.now(),rider=null){
  const mode=streetMode(drive),walk=mode==='walk'
  if(!mode)return []
  const restricted=isRestricted(s)
  const busy=motion.stun||motion.respawn?'稍后再试':motion.air?'落地后可用':''
  const map={id:'map',label:'地图',key:'M',panel:'map'}
  const settings={id:'settings',label:'设置',panel:'display'}
  if(mode==='bicycle')return [
    help,{id:'lift',label:'抬轮',key:'C',reason:busy||liftReason(rider)},map,settings,
    {id:'exit',label:'下车',key:'F',reason:rider?.stopping?'停车中':''},
    {id:'view',label:'切换视角',key:'V',reason:busy}
  ]
  const driveReason=restricted?'暂停驾驶':busy
  const exitReason=restricted?'':busy
  const car=sz.nearVehicleState
  const boarding=!car?'靠近车辆':car.condition===0?'检修 '+Math.max(1,repairSeconds(car,now))+'s':''
  const gesture=busy||(pose.slide||pose.slideJump||itemInMotion(hands,now)?'动作进行中':'')
  const camera=mode==='car'?'C':'V'
  return [
    help,
    ...(walk?[
      {id:'gesture',label:'动作',key:'Y',event:'sz-gestures',reason:gesture},
      {id:'phone',label:'手机',panel:'phone'},
      {id:'talk',label:'交谈',key:'E',event:'sz-npc-talk',reason:gesture}
    ]:restricted?[{id:'phone',label:'手机',panel:'phone'}]:
      [{id:'horn',label:'喇叭',key:'H',reason:busy}]),
    map,settings,
    ...(!walk?[
      {id:'radio',label:'收音机',event:'sz-radio-toggle'},
      {id:'song',label:'下一首',event:'sz-radio-next'}
    ]:[]),
    ...(walk?[{id:'trial',label:'试驾跑车',key:'H',reason:driveReason}]:[]),
    // A distinct id prevents a stale cycling sector from boarding a car
    // if the nearest vehicle changes between pointing and releasing.
    walk&&bikeNearby(sz)?{id:'cycle',label:'骑车',key:'F',reason:busy}:
      {id:walk?'board':'exit',label:walk?'上车':'下车',key:'F',reason:walk?driveReason||boarding:exitReason},
    {id:'view',label:mode==='car'?'车视角':'切换视角',key:camera,reason:busy}
  ]
}

export function activate(item,{emit,panel,tap}){
  if(!item||item.reason)return
  if(item.event)emit(item.event)
  else if(item.panel)panel(item.panel)
  else tap('Key'+item.key)
}
