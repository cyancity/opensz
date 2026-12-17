import {createFlow,QUEUE_GAP} from './trafficFlow.js'
import {fuhuaRoad} from './fuhuaRoad.js'
import {quality} from '../../perf/settings.js'

// 对齐 fleetRenderer 的裁剪档位。普通接缝另留 10m，涵盖单帧最大位移和绕行。
// 近区在身后也不可回收。135m 覆盖同车数据范围 90m、两种镜臂与车头余量。
const trafficRange=[27,39,58,80],distanceRange=[32,46,65,80]
const near=27, remote=85, approach=2.4
const close=(x,z,p,r)=>(x-p.x)**2+(z-p.z)**2<=r*r
function visible(camera,p,view) {
  const x=p.x-camera.position.x,z=p.z-camera.position.z,d=x*x+z*z
  if(d<=near*near)return true
  if(d>view*view)return false
  const m=camera.matrixWorld?.elements
  if(!m)return true
  const y=.3-camera.position.y
  const lens=camera.projectionMatrix?.elements
  // 同向副驾可用更宽的屏幕。实际视锥对角线以外仍保留至少约 75° 半角。
  const cosine=lens?Math.min(.25,1/Math.hypot(1,1/lens[0],1/lens[5])):0
  const forward=-(x*m[8]+y*m[9]+z*m[10])
  return forward+4>=cosine*Math.sqrt(d+y*y)
}

// 单向可用的后备入流点。仍在同一条物理车道，避开路口、横道与靠边过程。
// 入口可见而出口看不见时，车队可以在远处先循环，不必两端一起排满。
function returnSites(road,dir,entry,exit){
  const sites=[]
  for(let x=entry.x+dir*22;(exit.x-x)*dir>=135;x+=dir*10){
    if(road.stops.some(s=>Math.abs(x-s.x)<s.half+16))continue
    const site=road.laneAt(x,dir,0)
    site.after=0
    sites.push(site)
  }
  return sites
}

function observe(camera,time) {
  camera.updateMatrixWorld?.()
  const view=Math.min(trafficRange[quality.traffic],distanceRange[quality.distance])+2
  const {x,z}=camera.position
  for(const row of this.lanes) {
    const g=row.gate
    if(g.observed<0)g.next=time+1
    g.observed=time
    if(visible(camera,g.entry,view))g.entryAfter=time+1
    if(visible(camera,g.exit,view))g.exitAfter=time+1
    protectReturn(g,x,z,time)
  }
}

// 只在原位置和落脚处都连续离开最高画质半径时才借用短循环。
// 这里不依赖朝向，立即回头、切镜头或升档也看不到近处跳车。
function protectReturn(g,x,z,time) {
  if(close(x,z,g.exit,remote+approach))g.next=Math.max(g.next,time+1)
  for(const site of g.sites)if(close(x,z,site,remote))site.after=time+1
}

// 第一次显示前只做一次整体相位选择，优先保留原分布。避免恢复存档时车厢
// 直接包住玩家、乘客或停放车辆。进入模拟后从不按相机重排车辆。
function initialGap(row,road) {
  const {cars,walks,used,blocks}=row
  if(!used && !walks.length)return
  const span=road.east-road.west
  let best=-Infinity,move=0
  for(let i=0;i<24 && best<2.8;i++) {
    const shift=Math.ceil(i/2)*(i%2?1:-1)
    let gap=Infinity
    for(const c of cars) {
      const x=road.west+(c.x+shift-road.west+span)%span
      for(let j=0;j<used;j++) gap=Math.min(gap,Math.abs(blocks[j].x-x)-blocks[j].radius-c.half)
      for(const u of walks) gap=Math.min(gap,Math.abs(u-x)-c.half-.72)
    }
    if(gap>best){best=gap;move=shift}
  }
  if(!move)return
  for(const c of cars)c.frameX=c.x=road.west+(c.x+move-road.west+span)%span
}

function available(row,site) {
  for(let j=0;j<row.used;j++){
    const b=row.blocks[j]
    if(Math.abs(site.x-b.x)<b.radius+14)return false
  }
  for(const x of row.walks)if(Math.abs(site.x-x)<14)return false
  return true
}

function release(row,time) {
  const {gate:g,dir,cars}=row
  if(g.observed!==time || time<g.next)return
  // 只考虑驶到末端的第一台车。复用原对象和索引，对端插在全列最后一台之后。
  let first=-1,left=approach
  for(let i=0;i<cars.length;i++) {
    const d=(g.exit.x-cars[i].x)*dir
    if(d<left){first=i;left=d}
  }
  if(first<0)return
  const c=cars[first],tail=cars[(first+1)%cars.length]
  if(c.shift || c.turn || c.noticed || c.shock || c.holdUntil>time)return
  for(const site of g.sites) {
    if(time<site.after)continue
    const gap=(tail.x-site.x)*dir-tail.half-c.half-QUEUE_GAP
    if(gap<4 || !available(row,site))continue
    c.x=c.frameX=site.x
    // 保持车速、外观与方向，后续仍按正常跟车、信号和碰撞求解。
    g.next=time+Math.max(2.8,(g.exit.x-site.x)*dir/cars.length/c.cruise)
    return
  }
}

function protect(flow,time,position,vehicle) {
  const x=vehicle?vehicle.x*.2:position?.[0],z=vehicle?vehicle.z*.2:position?.[1]
  for(const row of flow.lanes) {
    const gate=row.gate
    if(!gate.ready) {
      initialGap(row,flow.road)
      gate.ready=true
    }
    const {entry,exit}=gate
    if(vehicle||position){
      if(close(x,z,entry,near))gate.entryAfter=time+1
      if(close(x,z,exit,near))gate.exitAfter=time+1
      protectReturn(gate,x,z,time)
    }
    for(let j=0;j<row.used;j++) {
      const b=row.blocks[j]
      if(Math.abs(entry.x-b.x)<=b.radius+1.8)gate.entryAfter=time+1
    }
    if(time>=gate.exitAfter){
      if(time>=gate.entryAfter)continue
      release(row,time)
    }
    // 可见的出口仍靠外排队。另一方向无安全入流空间时同样等待。
    const block=row.blocks[row.used]??(row.blocks[row.used]={})
    block.x=exit.x
    block.radius=.18
    block.across=0
    block.width=1
    block.kerb=block.driven=block.dynamic=false
    block.shift=0
    block.owner=null
    row.used++
  }
}

export function createFuhuaFlow() {
  const road=fuhuaRoad
  if(!road)return null
  const flow=createFlow(road.stops,road.color,road)
  for(const row of flow.lanes) {
    const d=row.dir,at=x=>road.laneAt(x,d,0)
    const entry=at(d>0?road.west:road.east),exit=at(d>0?road.east:road.west)
    row.gate={ready:false,entry,exit,entryAfter:0,exitAfter:0,observed:-1,next:0,
      sites:returnSites(road,d,entry,exit)}
  }
  flow.observe=observe
  flow.prepareTraffic=protect
  return flow
}
