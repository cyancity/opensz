import {wgs84ToScene} from './scale.js'

// © OpenStreetMap contributors, ODbL. https://www.openstreetmap.org/node/2700730347
// D 口在中心五路东侧。节点表示出入口，亭子几何的中心须退到人行道内。
// 道路切线来自同一段中心五路折线，z 向南为正。
export const dEntrance=Object.freeze(wgs84ToScene(22.5365178,114.0560654))
export const streetAngle=Math.atan2(.48,35.96)
const front=streetAngle-Math.PI/2
export const expoGate=Object.freeze({
  x:dEntrance.x-1.1*Math.sin(front),z:dEntrance.z-1.1*Math.cos(front),
  // 立牌设在北端，避开中心五路天桥东端的桥墩。
  yaw:front,ground:.0674,boardSide:-1,name:'会展中心',exit:'D',en:'Convention & Exhibition Center',
})
// 站口前方的通行带。抵达后略偏向东南，保留看清站牌的距离。
export const expoArrival=Object.freeze({
  pos:Object.freeze([dEntrance.x+.25,dEntrance.z+.12]),yaw:front+.18,
})
