// 同一条路在 OSM 中常有两根分向中心线。先合并同名、同向的路口，
// 再由两条道路的路缘求角点。位置数据同时供灯体渲染和街道碰撞使用。
import { walkable } from '../../maps/streetGrid.js'
import { groundJunction, incomingBar, indexWays, measuredArms } from './streetApproaches.js'
import { surfacedSite, turningLinks, throughBar } from './sideLinks.js'
import { INTERSECTIONS, S } from '../streetData.js'
import { sampledFurniture } from '../collision/furnitureSamples.js'
import { pedestrianGround } from './walkSafety.js'
import { onAvenue, turnAt } from './axis.js'
import { outsideFuhua } from '../geo/CoreStreets/layout.js'

// 米制转场景单位后，立杆高 6.9 米，车灯中心 6.2 米，行人灯中心 2.55 米。
export const SIGNAL = {
  radius:.03, height:1.38, width:.32, depth:.08, boxH:.125, motor:1.24,
  walk:.51, walkW:.11, walkH:.184, walkD:.066,
}

function normals(s) {
  const ax=-Math.cos(s.yawA), az=Math.sin(s.yawA)
  const bx=-Math.cos(s.yawB), bz=Math.sin(s.yawB)
  return {ax,az,bx,bz,det:ax*bz-az*bx}
}

// 同时满足到两条斜交道路的有符号距离。直接相加两个法向会把杆落在斜路中间。
function corner(s,a,b) {
  const {ax,az,bx,bz,det}=normals(s)
  return {x:s.x+(a*bz-b*az)/det, z:s.z+(b*ax-a*bx)/det}
}

function pair(a,b) {
  if(!a.nameA || !a.nameB || Math.hypot(a.x-b.x,a.z-b.z)>8) return null
  if(a.nameA===b.nameB && a.nameB===b.nameA) {
    b={...b,nameA:b.nameB,nameB:b.nameA,yawA:b.yawB,yawB:b.yawA,wA:b.wB,wB:b.wA}
  }
  if(a.nameA!==b.nameA || a.nameB!==b.nameB ||
     Math.abs(Math.sin(a.yawA-b.yawA))>.25 || Math.abs(Math.sin(a.yawB-b.yawB))>.25)return null
  return b
}

export function joinCrossings(rows) {
  const out=[], used=new Set()
  for(const s of rows) {
    if(used.has(s)) continue
    const {ax,az,bx,bz}=normals(s)
    let a0=-s.wA/2,a1=s.wA/2,b0=-s.wB/2,b1=s.wB/2
    for(const next of rows) {
      if(next===s||used.has(next)) continue
      const t=pair(s,next)
      if(!t) continue
      const dx=t.x-s.x,dz=t.z-s.z
      const a=ax*dx+az*dz,b=bx*dx+bz*dz
      a0=Math.min(a0,a-t.wA/2);a1=Math.max(a1,a+t.wA/2)
      b0=Math.min(b0,b-t.wB/2);b1=Math.max(b1,b+t.wB/2)
      used.add(next)
    }
    used.add(s)
    const center=corner(s,(a0+a1)/2,(b0+b1)/2)
    out.push({...s,...center,wA:a1-a0,wB:b1-b0})
  }
  return out
}

export const streetCrossings=joinCrossings(INTERSECTIONS)

// 一些辅路交点在大道范围外，但从交点推出的灯和标线仍会落在已精修的路口上。
const reserved=(x,z)=>onAvenue(x,z,2.2)||turnAt(x,z,.5)||!outsideFuhua({x,z})

function makeLegs(index,s,ground,links) {
  const result=[]
  const sin=Math.abs(Math.sin(s.yawA-s.yawB))
  for (const axis of ['A','B']) {
    const yaw=s['yaw'+axis], w=s['w'+axis], half=(axis==='A'?s.wB:s.wA)/2
    const dx=Math.sin(yaw),dz=Math.cos(yaw),span=w-.48
    const count=Math.max(4,Math.ceil(span/.36))
    for (const sign of [-1,1]) {
      const gap=(half/sin+1.4)*sign
      const x=s.x+dx*gap,z=s.z+dz*gap
      let keep=true
      for (let k=0;k<count;k++) {
        const t=span*(k/(count-1)-.5)
        if (reserved(x-dz*t,z+dx*t)||reserved(x+dx*sign*.87-dz*t,z+dz*sign*.87+dx*t)) {
          keep=false
          break
        }
      }
      if (!keep) continue
      const leg={x,z,dx,dz,sign,w,yaw,span,count,index,axis,stop:null}
      if (ground.shared) {
        const bar=incomingBar(leg,ground[axis],links?.length ? .06 : 0)
        leg.stop=throughBar(bar,ground[axis],links)
      }
      result.push(leg)
    }
  }
  return result
}

// Find a support ahead of an approaching driver, outside the actual
// carriageways, the reserved main corridors and existing street furniture.
function sightCost(stop,x,z,nearby) {
  const dx=x-stop.x,dz=z-stop.z
  let cost=0
  for (const d of [0,1.68,4.68,7.68]) {
    const u=dx+stop.fx*d,v=dz+stop.fz*d,range=u*u+v*v
    for (const p of nearby) {
      const a=x-p.x,b=z-p.z,t=a*u+b*v
      if (t>0 && t<range && (a*v-b*u)**2<.095**2*range) {
        cost+=d<=1.68?1:.35
        break
      }
    }
  }
  return cost
}

function support(s,leg,free,corners,nearby) {
  const {fx,fz}=leg.stop
  const across=leg.axis==='A'?s.wB:s.wA
  const depth=across/2/Math.abs(Math.sin(s.yawA-s.yawB))
  let best=null, score=Infinity
  function choose(x,z,cost) {
    const ahead=-leg.stop.distance(x,z)
    const side=(z-leg.stop.z)*fx-(x-leg.stop.x)*fz
    if (ahead < 3) return
    // Prefer a far-side face on the driver's right that stays in the
    // narrow phone camera. Keep a shallow setback where equally legible.
    const value=cost+Math.max(0,Math.abs(side)/(ahead+1.68)-.29)*22
    if (value>=score || !free(x,z)) return
    const penalty=value+sightCost(leg.stop,x,z,nearby)
    if (penalty>=score) return
    best={x,z}
    score=penalty
  }
  for (const p of corners) choose(p.x,p.z,-.25)
  for (const side of [1,-1]) {
    for (const arm of [1.6,2.1,1.25,2.6,.85,3.2,.55]) {
      const off=(leg.w/2+arm)*side
      for (const extra of [1.6,2.1,2.6,1.25,3.5,4.5,5.5,6.5,.8]) {
        const d=depth+extra
        const cost=(side>0 ? 0 : .8)+Math.abs(arm-1.6)*.4+Math.abs(extra-1.6)*.18
        choose(s.x+fx*d-fz*off,s.z+fz*d+fx*off,cost)
      }
    }
  }
  return best
}

// Two closely spaced dual carriageways can yield a second projected node
// when their bends exceed the angle tolerance in joinCrossings.
function duplicate(a,b) {
  if (!a.nameA || !a.nameB || Math.hypot(a.x-b.x,a.z-b.z)>4) return false
  return (a.nameA===b.nameA && a.nameB===b.nameB) || (a.nameA===b.nameB && a.nameB===b.nameA)
}

// A pair of existing diagonal corner poles in the central streets can
// each carry a second, lower box for the perpendicular approach. Never
// show the opposite direction a face at the near edge of the junction.
function compactPair(corners,bars) {
  if (bars.length!==4) return null
  let best=null, score=Infinity
  for (const a of corners) {
    const b=corners.find(p=>p.a===-a.a && p.b===-a.b)
    if (!b) continue
    const pair=[a,b].map((p,i)=>{
      const far=bars.map(l=>l.stop).filter(t=>t.distance(p.x,p.z)<-3)
      const stop=far.find(t=>t.primary===!i)
      const secondary=far.find(t=>t.primary===!!i)
      if (stop && secondary) return {...p,stop,secondary,green:stop.primary,
        yaw:Math.atan2(-stop.fx,-stop.fz)}
    })
    if (!pair.every(Boolean)) continue
    const cost=Math.max(...pair.flatMap(p=>[p.stop,p.secondary].map(s=>
      Math.abs((p.z-s.z)*s.fx-(p.x-s.x)*s.fz)/(1.68-s.distance(p.x,p.z)))))
    // Two far corners may be too wide for the portrait approach. A pair
    // with a shallow view angle would hide the perpendicular head until
    // well after the stop. Let each approach choose its own shoulder there.
    if (cost<.5 && cost<score) {best=pair;score=cost}
  }
  return best
}

// 竖屏实车视线校核。保留原 OSM 路口、停线、相位和杆数，仅调整既有单面杆。
// 单位米，前两项为原杆位，后两项为避开树冠及行人路径的路外空地。
// 若路网更新导致原杆位变化或候选不再安全，沿用常规选点。
const sightSites=[
  [-401.42,-1339.24, -396.42,-1343.24], // 益田路北行
  [-338.28,-1301.15, -345.53,-1292.15], // 益田路南行
  [841.28,857.06, 841.78,873.56], // 福强路 · 福民路
  [-5056.08,-1682.60, -5049.33,-1683.60], // 侨香路
  [-5584.55,-1504.63, -5614.41,-1496.25], // 西段支路，两向分置对面路角
  [-5603.35,-1467.69, -5587.56,-1499.23],
  [-4674.13,-2104.83, -4683.13,-2094.83], // 侨香路 · 农园路
  [-407.95,-1568.55, -412.95,-1562.55], // 福中路 · 益田路
  [1378.69,-1917.72, 1390.69,-1916.72], // 红荔路 · 皇岗路
]

function alignCorners(poles,free){
  for(const [ax,az,bx,bz] of sightSites){
    const p=poles.find(q=>!q.secondary && (q.x-ax*S)**2+(q.z-az*S)**2<(.02*S)**2)
    const x=bx*S,z=bz*S
    if(!p || p.stop.distance(x,z)>-3 || !free(x,z)) continue
    p.x=x
    p.z=z
    p.cornerOnly=true // 只复位原有灯箱，不在新角点自动生成悬臂
  }
}

function layout() {
  const ways=indexWays(), poles=[], legs=[], sites=[]
  const {trees,lamps}=sampledFurniture()
  const fixed=trees.concat(lamps)
  let nearby
  function free(x,z) {
    // The broad terrain cell at Fuhua / Yitian overlaps Ping An's podium.
    // Keep the whole head outside the actual 30 × 26 footprint (architecture.js).
    if(Math.abs(x+91)<15.18 && Math.abs(z+70)<13.18) return false
    return walkable(x,z) && pedestrianGround(x,z) && !reserved(x,z) &&
      !poles.some(p=>(p.x-x)**2+(p.z-z)**2 < 1) &&
      !nearby.some(p=>(p.x-x)**2+(p.z-z)**2 < .35**2)
  }
  const offsets=[1.6,2.1,2.6,1.25]
  const choices=offsets.flatMap(a=>offsets.map(b=>[a,b]))
    .sort(([a,b],[x,z])=>Math.abs(a-1.6)+Math.abs(b-1.6)-Math.abs(x-1.6)-Math.abs(z-1.6))
  for (const [index,s] of streetCrossings.entries()) {
    const ground=groundJunction(ways,s)
    if (ground.elevated || sites.some(p=>duplicate(p,s))) continue
    // 保留福华路三处；只在已校正街面与实测中心重合的路口补全分幅。
    const fuhua=[s.nameA,s.nameB].includes('福华路') &&
      ['金田路','益田路','彩田路'].some(name=>s.nameA===name||s.nameB===name)
    const measured=(fuhua || surfacedSite(s)) && measuredArms(s,ground)
    let links
    if(measured){
      const {a,b,wA,wB}=measured
      const center=corner(s,a,b)
      if(fuhua || surfacedSite(s,center,.004)){
        Object.assign(s,center,{wA,wB})
        if(!fuhua) links=turningLinks(s)
      }
    }
    const rows=makeLegs(index,s,ground,links)
    legs.push(...rows)
    const bars=rows.filter(l=>l.stop)
    for (const {stop} of bars) stop.name=[s.nameA,s.nameB].filter(Boolean).join(' · ') || '支路'
    const both=()=>bars.some(l=>l.stop?.primary) && bars.some(l=>l.stop?.primary===false)
    if (!both()) {
      for(const leg of bars)leg.stop=null
      continue
    }
    // Keep the full corner search and sight lines local to this junction.
    const radius=Math.max(24,(s.wA+s.wB+12)/(2*Math.abs(Math.sin(s.yawA-s.yawB))))
    nearby=fixed.filter(p=>Math.abs(p.x-s.x)<radius && Math.abs(p.z-s.z)<radius)
    const corners=[]
    for (const [a,b] of [[1,1],[-1,-1],[1,-1],[-1,1]]) {
      for (const [u,v] of choices) {
        const {x,z}=corner(s,a*(s.wA/2+u),b*(s.wB/2+v))
        if (!free(x,z)) continue
        corners.push({x,z,a,b,index})
        break
      }
    }
    if (!corners.length) {
      for(const leg of bars)leg.stop=null
      continue
    }
    const inCore=s.x>-150 && s.x<120 && s.z>-150 && s.z< -44
    const pair=inCore && compactPair(corners,bars)
    if (pair) {
      poles.push(...pair)
      sites.push(s)
      continue
    }
    const start=poles.length
    for (const leg of bars) {
      const stop=leg.stop, pos=support(s,leg,free,corners,nearby)
      if (pos) {
        const yaw=Math.atan2(-stop.fx,-stop.fz)
        poles.push({...pos,yaw,index,stop,green:stop.primary})
      } else leg.stop=null
    }
    if (!both()) {
      poles.length=start
      for(const leg of bars)leg.stop=null
      continue
    }
    sites.push(s)
  }
  // 所有常规选点完成后再复核，避免一个路口的修正改变相邻路口的搜索。
  nearby=fixed
  alignCorners(poles,free)
  return {poles,legs}
}
const ordinary=layout()
export const streetSignals=ordinary.poles
export function crossingLegs() {return ordinary.legs}
