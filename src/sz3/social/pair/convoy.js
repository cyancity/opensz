import {trafficPose,TYPES,QUEUE_GAP} from '../../avenue/trafficFlow.js'
import {trafficLanes} from '../../avenue/mobileCollision.js'
import {roadView} from '../../avenue/trafficView.js'
import {packVehicle,readConvoy,REACH,LIMIT,REPEAT} from './convoyWire.js'

const mix=(a,b,t)=>a+(b-a)*t
const distance2=(p,f)=>(p.x-f.x)**2+(p.z-f.z)**2
const pos={}
function nearby(lanes,frame){
  const items=[]
  for(let j=0;j<lanes.length&&j<16;j++){
    const {dir,lane,cars}=lanes[j]
    for(let i=0;i<cars.length&&i<256;i++){
      const car=cars[i],dx=car.x-frame.x
      if(Math.abs(dx)>REACH)continue
      trafficPose(car,dir,lane,pos)
      const d=distance2(pos,frame)
      if(d>REACH**2)continue
      const value=packVehicle(j*256+i,dx,car)
      if(value!==null)items.push({d,value})
    }
  }
  if(items.length>LIMIT){items.sort((a,b)=>a.d-b.d);items.length=LIMIT}
  return items.map(p=>p.value)
}

// 只在副驾拼接带内，按本帧的实际车身外廓裁掉重叠的本地车。
// 公交是最大包围盒。两车半对角线与排队余量决定需要精查的距离。
// 数据由解码后的车位计算，绝不参与网络包、行驶判定或碰撞。
const lateral=.05
const reach=2*Math.hypot(TYPES.bus.length,TYPES.bus.width)*.1+QUEUE_GAP+lateral
function edgeMask(){
  const spans=[]
  let count=0,inner=0,outer=0
  function reset(radius){
    count=outer=0
    if(radius===undefined){spans.length=0;return}
    inner=Math.max(0,radius-reach)**2
  }
  function include(car,p,d2){
    if(d2<inner)return
    const e=spans[count]??={}
    count++
    e.x=p.x;e.z=p.z
    e.sn=Math.sin(p.yaw);e.cs=Math.cos(p.yaw)
    e.h=car.half;e.w=TYPES[car.kind].width*car.scale*.1
    outer=Math.max(outer,d2)
  }
  function occupied(car,x,z,yaw){
    const sn=Math.sin(yaw),cs=Math.cos(yaw)
    const h=car.half,w=TYPES[car.kind].width*car.scale*.1
    for(let i=0;i<count;i++){
      const e=spans[i],dx=x-e.x,dz=z-e.z
      if(dx*dx+dz*dz>reach*reach)continue
      // 测量两车的四条分离轴。按方向区分车头安全距离与横向余量，
      // 可覆盖公交进站、借道绕行和弯道，不按整排隐藏相邻车道。
      const c=Math.abs(sn*e.sn+cs*e.cs),s=Math.abs(cs*e.sn-sn*e.cs)
      if(Math.abs(dx*e.cs-dz*e.sn)>=e.w+w*c+h*s+lateral ||
         Math.abs(dx*cs-dz*sn)>=w+e.w*c+e.h*s+lateral ||
         Math.abs(dx*e.sn+dz*e.cs)>=e.h+h*c+w*s+QUEUE_GAP ||
         Math.abs(dx*sn+dz*cs)>=h+e.h*c+e.w*s+QUEUE_GAP)continue
      return true
    }
    return false
  }
  return {reset,include,occupied,limit:()=>count?(Math.sqrt(outer)+reach)**2:0}
}

// One optional projection on top of the passenger's existing graphics buffers.
// Never write position, contacts, signal state or timings into the local flow.
// A remote value can only animate a car on its own existing lane.
export function createConvoy(lanes=trafficLanes,projection={current:null}){
  let last=0
  const samples=[]
  const positions=new Map()
  const edge=edgeMask()
  const display={positions,x:0,z:0,range2:0,time:0,edge2:0,occupied:edge.occupied}
  function clear(){
    projection.current=null
    samples.length=last=0
    positions.clear()
    edge.reset()
  }
  function capture(value,seconds){
    const rows=lanes()
    if(!rows||!Number.isFinite(seconds)||seconds<0)return null
    const [, ,id,born,nonce,seq,ms, ,x, ,z]=value
    const cars=nearby(rows,{x,z})
    // Empty streets must also clear local traffic and align the next crossing.
    const phase=Math.floor(seconds*1000)%REPEAT
    return {op:'convoy',value:[1,id,born,nonce,seq,ms,phase,...cars]}
  }
  function receive(message,f){
    const rows=lanes()
    if(!f||f.seq<=last||!rows)return false
    const projectionData=readConvoy(message,f)
    if(!projectionData)return false
    const {phase,cars}=projectionData
    let extent=0
    for(const [index,p] of cars){
      const row=rows[index>>8],body=row?.cars[index&255]
      if(!body)return false
      p.x=f.x+p.delta
      const road=body.road
      if(p.x<road.west-.01||p.x>road.east+.01)return false
      p.body=body;p.row=row
      p.kind=body.kind;p.road=road;p.pull=body.pull
      trafficPose(p,row.dir,row.lane,p)
      const d=distance2(p,f)
      if(d>(REACH+.05)**2)return false
      extent=Math.max(extent,d)
    }
    if(samples.length===5)samples.shift()
    samples.push({cars,phase,ms:f.ms,range:cars.size===LIMIT?Math.sqrt(extent):REACH})
    last=f.seq
    return true
  }

  function advance(frame){
    positions.clear()
    projection.current=null
    if(!samples.length||!frame)return edge.reset()
    while(samples.length>1&&samples[1].ms<=frame.ms)samples.shift()
    const [a,b]=samples,lag=frame.ms-a.ms
    if(lag< -100||lag>350)return edge.reset()
    const t=b&&b.ms>a.ms?Math.max(0,Math.min(1,lag/(b.ms-a.ms))):0
    const radius=Math.max(1,a.range-.65)
    edge.reset(radius)
    for(const [index,p] of a.cars){
      const q=b?.cars.get(index),row=p.row
      const shown=p.render??={}
      if(q&&Math.abs(q.x-p.x)<2.5){
        shown.x=mix(p.x,q.x,t)
        shown.z=mix(p.z,q.z,t)
        shown.yaw=mix(p.yaw,q.yaw,t)
        shown.brake=mix(p.brake,q.brake,t)
        shown.door=mix(p.door,q.door,t)
      }else{
        const dt=frame.stale?0:Math.max(0,Math.min(.09,lag/1000))
        trafficPose(p,row.dir,row.lane,shown,p.x+row.dir*p.v*dt)
        shown.brake=p.brake
        shown.door=p.door
      }
      shown.spin=(shown.x*row.dir*5/TYPES[p.kind].wheel)%(2*Math.PI)
      positions.set(p.body,shown)
      edge.include(p.body,shown,distance2(shown,frame))
    }
    display.x=frame.x
    display.z=frame.z
    display.range2=radius*radius
    display.edge2=edge.limit()
    display.time=((a.phase+lag+REPEAT)%REPEAT)/1000
    projection.current=display
  }
  return {capture,receive,advance,clear,read:()=>projection.current}
}
export const convoy=createConvoy(trafficLanes,roadView)
