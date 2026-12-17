import { STOPS, CURB_RETURN, EDGE, hasArm, roadZ, signalAt } from './axis.js'
import {
  roadSignals, fuhuaSignal, signalPoles, armPoint, junctions, branchStopDepth, HALF, medianZ,
} from '../geo/CoreStreets/layout.js'
import { SHENNAN_PERIOD, FUHUA_PERIOD, phaseSeconds, walkColor, armColor, stopLine } from './signalTiming.js'

export const avenue={stops:STOPS,color:signalAt,period:SHENNAN_PERIOD}
export const fuhua={stops:roadSignals,color:fuhuaSignal,period:FUHUA_PERIOD}
const nearest=(stops,x)=>stops.reduce((a,b)=>Math.abs(x-a.x)<Math.abs(x-b.x)?a:b)

// 横道内不因变灯要求行人停在车道上。只在起步路缘检查通行权。
export function crossingCue(road,walk,x,z,time) {
  if(road.crossingCue) return road.crossingCue(walk,x,z,time)
  const core=road.id==='fuhua'
  const {stops,period}=core?fuhua:avenue
  const stop=nearest(stops,core?walk.atOffset(0)/5:walk)
  const north=core?(medianZ(5*x)-HALF)/5:roadZ(x,-1)-EDGE
  const south=core?north+2*HALF/5:roadZ(x,1)+EDGE
  const side=z<=north?-1:z>=south?1:0
  return {side,north,south,green:walkColor(phaseSeconds(stop,time,period),period)==='green'}
}

// 支路停止线、灯箱及越线检测共用同一段线。dir 为来车行进的 z 方向。
function approach(stop,period,dir,a,b) {
  const [x,z]=a, dx=b[0]-x,dz=b[1]-z
  const length=Math.hypot(dx,dz)
  const ux=dx/length,uz=dz/length
  return {stop,period,dir,x,z,ux,uz,length,
    distance:(u,v)=>dir*((u-x)*uz-(v-z)*ux),
    contains(u,v) {
      const along=(u-x)*ux+(v-z)*uz
      return along>=0 && along<=length
    },
    color:t=>armColor(phaseSeconds(stop,t,period),period)}
}

export const avenuePoles=[], corePoles=[], signalArms=[]
// 高度相对场景原点，横梁中心偏移从主灯沿路肩方向量起。渲染与碰撞共用。
export const avenueMount={bottom:.09,top:1.92,beamY:1.876,offset:.73,width:.066,height:.079,span:2.18}
for(const stop of STOPS) for(const dir of [-1,1]) {
  // 与 collision/fixtures.js 既有碰撞柱、横臂共址。
  const x=stop.x+dir*(stop.half-.94), z=roadZ(x,dir)+dir*1.77
  const pole={x,z,dir,stop,period:SHENNAN_PERIOD}
  avenuePoles.push(pole)
  if(!hasArm(stop,-dir)) continue
  const edge=stop.x-dir*(stop.half-CURB_RETURN-.12)
  const at=u=>[u,roadZ(u,-dir)-dir*3.26]
  const a=at(Math.min(stop.x,edge)), b=at(Math.max(stop.x,edge))
  pole.arm=approach(stop,pole.period,dir,a,b)
  signalArms.push(pole.arm)
}
for(const {x,z,dir,stop} of signalPoles) {
  const j=junctions.find(j=>j.name===stop.name)
  const pole={x:x/5,z:z/5,dir,stop,period:FUHUA_PERIOD}
  corePoles.push(pole)
  if(j.direction!==dir) continue
  const at=u=>armPoint(j,-dir,branchStopDepth(j,-dir),u).map(v=>v/5)
  pole.arm=approach(stop,pole.period,dir,at(.3-j.half),at(j.half-.3))
  signalArms.push(pole.arm)
}

// DEV 按入口检查车头，返回纯数据，不向控制台暴露可变车辆或时钟。
export function signalSnapshot({road,lights,lanes,time,signalAt}) {
  const {period}=road.id==='fuhua'?fuhua:avenue
  const rows=[]
  for(const {stop} of lights) for(const dir of [-1,1]) {
    const line=stopLine(stop,dir), phase=phaseSeconds(stop,time,period)
    const arm=signalArms.find(a=>a.stop===stop && a.dir===dir)
    let nearest=Infinity, speed=0, waiting=0
    for(const row of lanes) {
      if(row.dir!==dir) continue
      for(const car of row.cars) {
        const gap=(line-car.x)*dir-car.half
        if(gap<0) continue
        if(gap<12 && car.v<.01) waiting++
        if(gap<nearest) {nearest=gap;speed=car.v}
      }
    }
    rows.push({road:road.id,stop:stop.name,dir,phase:+phase.toFixed(2),motor:signalAt(stop,time),
      walk:walkColor(phase,period),arm:arm?.color(time),waiting,
      gapM:+(nearest*5).toFixed(2),kmh:+(speed*18).toFixed(1),lineX:line})
  }
  return rows
}
