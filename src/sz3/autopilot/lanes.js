import { ALL_ROADS } from '../streetData.js'
import { START, END, STOPS, laneAt, roadZ, SHELTERS } from '../avenue/axis.js'
import { junctions, roadSignals, medianZ, laneOffset, crossings } from '../geo/CoreStreets/layout.js'
import { signalArms } from '../avenue/trafficSignals.js'
import { stopLine } from '../avenue/signalTiming.js'
import { streetStops, crossingFraction } from '../roadRules/streetLights.js'

// t 是沿行进方向递增的有符号 x 或 z。横移量始终向右为正。
// 只接已核实的平面路口，避免把高架、隧道和相邻辅道的投影交点接成边。
function lane(name,h,d,lo,hi,limit,profile,outer=0,inner=0) {
  const at=(t,offset=0)=>{
    const u=d*t,v=profile(u)+(h?d:-d)*offset
    return h?{x:u,z:v}:{x:v,z:u}
  }
  return {name,h,d,limit,at,outer,inner,turns:[],gaps:[],lights:[],
    min:d>0?lo:-hi,max:d>0?hi:-lo,
    project:p=>d*(h?p.x:p.z),
    side:(p,t)=>d*(h?p.z-at(t).z:at(t).x-p.x)}
}

// 双幅道路取与行驶方向一致的实测折线，剔除横向连接线，不能跨缺口外推。
function surveyed(name,h,d,lo,hi,shift) {
  const segments=[]
  for(const road of ALL_ROADS) {
    if(road.name!==name)continue
    let previous
    for(const [x,z] of road.pts) {
      const [u,v]=h?[x,z]:[z,x]
      if(previous) {
        const [a,b]=previous
        if((u-a)*d>Math.abs(v-b) && Math.min(u,a)<=hi && Math.max(u,a)>=lo)
          segments.push({a,b,u,v})
      }
      previous=[u,v]
    }
  }
  return m=>{
    for(const {a,b,u,v} of segments) {
      if((m-a)*(m-u)<=0)return b+(v-b)*(m-a)/(u-a)+d*shift
    }
    return NaN
  }
}

function light(l,stop,main) {
  let t,arm
  if(l.h)t=l.d*stopLine(stop,l.d)
  else {
    arm=signalArms.find(a=>a.stop===stop && a.dir===l.d)
    if(!arm)return
    t=l.d*arm.z
    for(let i=0;i<3;i++) {
      const {x,z}=l.at(t)
      t+=arm.distance(x,z)/arm.ux
    }
  }
  l.lights.push({t,arm,signal:{main,stop,arm:!l.h}})
}

function gap(l,u,half) {
  l.gaps.push([u*l.d,half])
}

// 车道轴交点按两条曲线迭代求解。入口和出口各沿原车道回退一个转弯半径。
function bend(a,b,id,x,z) {
  const turn=a.h?a.d*b.d:-a.d*b.d
  const offset=turn>0?a.outer:a.inner
  let p={x,z}
  for(let i=0;i<4;i++)p=b.at(b.project(a.at(a.project(p),offset)))
  // 福华路西行转入中心五路须绕开转角立柱。
  const r=turn>0?1.65:a.name==='福华路' && b.name==='中心五路'?3.5:2.5
  const enter=a.project(p)-r, t=b.project(p)+r
  if(enter<a.min || t>b.max || !Number.isFinite(t+enter))return
  a.turns.push({id,turn,offset,enter,l:b,t,r})
}

function connect(horizontal,vertical,id,x,z) {
  for(const a of horizontal) {
    gap(a,x,5.8)
    for(const b of vertical) {
      bend(a,b,id,x,z)
      bend(b,a,id,x,z)
    }
  }
  for(const b of vertical)gap(b,z,6.2)
}

export function createLanes() {
  const directions=[-1,1]
  // 深南采用第三车道巡航，福华三路采用第二车道；路口按箭头提前换至内/外侧。
  const avenue=directions.map(d=>lane('深南大道',true,d,START,END,60,
    x=>laneAt(x,d,2).z,.72,-1.44))
  const fuhua=directions.map(d=>lane('福华三路',true,d,-148,110,40,
    x=>(medianZ(x*5)+d*laneOffset(1))/5,.71,-.71))
  const pair=(name,h,lo,hi,shift=0)=>directions.map(d=>
    lane(name,h,d,lo,hi,30,surveyed(name,h,d,lo,hi,shift)))
  const hua=pair('福华路',true,-148,108,.59)
  const first=pair('福华一路',true,-148,73)
  const yitian=pair('益田路',false,-216,-33)
  const jintian=pair('金田路',false,-215,-34)
  const mintianRoad=pair('民田路',false,-139,-35,.33)
  const lanes=[...avenue,...fuhua,...hua,...first,...yitian,...jintian,...mintianRoad]

  for(const a of avenue) {
    for(const [x] of SHELTERS)gap(a,x+a.d*2,4)
    for(const s of STOPS) {
      light(a,s,'avenue')
      gap(a,s.x,s.half+1.8)
      // 只在有中央开口的路口调头。内侧车道间的半圆完全落在路口内。
      const b=avenue.find(other=>other!==a)
      const enter=a.d*s.x-1
      const r=Math.abs(a.at(enter,a.inner).z-b.at(-enter,b.inner).z)/2
      if(r>=1.2 && r<s.half-.6)
        a.turns.push({id:s,turn:-1,enter,offset:a.inner,l:b,t:-enter,r,reverse:true})
    }
  }
  for(const a of fuhua) {
    for(const c of crossings)gap(a,c.atOffset(0)/5,1.5)
    for(const j of junctions)gap(a,j.x/5,2.6)
    for(const s of roadSignals) {
      light(a,s,'fuhua')
      gap(a,s.x,s.half+1.5)
    }
  }

  for(const [pair,x] of [[yitian,-71],[jintian,68],[mintianRoad,-142]]) {
    const s=STOPS.find(s=>s.name===pair[0].name)
    if(s) {
      connect(avenue,pair,s,s.x,(roadZ(s.x,1)+roadZ(s.x,-1))/2)
      for(const b of pair) {
        light(b,s,'avenue')
        gap(b,b.d*b.lights[0].t,2)
      }
    }
    connect(fuhua,pair,'三'+x,x,medianZ(x*5)/5)
    connect(hua,pair,'华'+x,x,-88)
    connect(first,pair,'一'+x,x,-133)
  }

  for(const j of junctions.filter(j=>j.through)) {
    const d=j.direction
    const b=lane(j.name,false,d,-92,-29,30,z=>j.xAt(z*5)/5-d*.87,0,-1.74)
    const s=roadSignals.find(s=>s.name===j.name)
    light(b,s,'fuhua')
    gap(b,b.d*b.lights[0].t,2)
    connect(fuhua,[b],s,j.x/5,medianZ(j.x)/5)
    connect(hua,[b],j.name,j.x/5,-88)
    lanes.push(b)
  }
  // 中心三、六路只接北半幅。三路南行北端有固定设施，六路仅开放北行。
  for(const j of junctions.filter(j=>!j.through)) {
    for(const d of j.direction?[j.direction]:directions) {
      const offset=j.direction?-.366:-d*.392
      const b=lane(j.name,false,d,d>0?-84:-90,-41,30,z=>j.xAt(z*5)/5+offset)
      const x=j.x/5,z=medianZ(j.x)/5
      const west=fuhua[0]
      if(d<0) {
        bend(west,b,j,x,z)
        connect(hua,[b],j.name,x,-87)
      } else bend(b,west,j,x,z)
      gap(b,z,5)
      lanes.push(b)
    }
  }
  // Some ordinary stop lines lie outside the generic junction gap.
  // Keep a pull-over target off both the marked bar and its zebra.
  for(const l of lanes)for(const stop of streetStops) {
    const t=l.project(stop)
    if(t<l.min || t>l.max || l.d*(l.h?stop.fx:stop.fz)<.75)continue
    const a=l.at(t-2),b=l.at(t+2)
    const f=crossingFraction(stop,a.x,a.z,b.x,b.z)
    if(f!==null)l.gaps.push([t-2+4*f,1.8])
  }
  return lanes
}
