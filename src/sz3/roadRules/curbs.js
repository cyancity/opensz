import {
  AXES, START, END, STOPS, EDGE, CURB_RETURN, hasArm, roadZ, slopeAt, SHELTERS,
  turnAt, TURN_LINKS, junctionAt,
} from '../avenue/axis.js'
import { platformHalf, canopy } from '../avenue/boulevardDetails.js'
import { avenueBeds } from '../collision/avenueLayout.js'
import {
  mainPoint, HALF, westBlocks, footBlocks, arms, armPoint, depth, crossings, crossingDepth,
} from '../geo/CoreStreets/layout.js'
import { PAVED_WALKS, curbOffsets, offsetPolyline, S } from '../streetData.js'
import { indexSegments, detailed, streetAt, dropAt } from './network.js'

const scene=([x,z])=>[x/5,z/5]
const signs=[-1,1]
const edges=indexSegments()
const lowEdges=new Set(['avenue','hedge','turn','core','level','paving'])
// side * (tz,-tx) 指向车道。仅记录向外越线，返回车道时不触发。
function edge(a,b,side,kind,dir=0) {
  edges.add(a,b,{side,kind,dir})
}

function avenue(d) {
  const at=(x,r=EDGE)=>[x,roadZ(x,d)+d*r]
  const knots=new Set([START,END])
  for (const [x] of AXES[d<0?0:1]) if (x>START && x<END) knots.add(x)
  for (const s of STOPS) if (hasArm(s,d)) {
    for (const side of signs) {
      const x=s.x+side*(s.half-CURB_RETURN)
      knots.add(x)
      // 路口向两侧转入的短边，不能只检测与主轴平行的长边。
      edge(at(x),at(x,EDGE+2),-side*d,'avenue')
    }
  }
  const hedges=[]
  for (const bed of avenueBeds(d)) if (bed.hedge) {
    const a=bed.x-.72,b=Math.min(END,bed.x+.72)
    if (a>=b) continue
    knots.add(a); knots.add(b)
    hedges.push([a,b])
  }
  const xs=[...knots].sort((a,b)=>a-b)
  let h=0
  for (let i=1;i<xs.length;i++) {
    const a=xs[i-1], b=xs[i], mid=(a+b)/2
    const s=junctionAt(mid,-CURB_RETURN)
    if (s && hasArm(s,d)) continue
    while (h<hedges.length && hedges[h][1]<mid) h++
    // 矮花境的颠簸和减速由车辆物理处理，后沿才算进入步道。
    const r=EDGE+(h<hedges.length && hedges[h][0]<=mid ? .36 : 0)
    edge(at(a,r),at(b,r),d,r>EDGE?'hedge':'avenue')
  }
  // 站台也可能从停车带纵向驶入。四条边与候车亭同向，已在里面仍可驶出。
  for (const [sx] of SHELTERS) {
    const x=sx+d*2,z=roadZ(x,d)+d*3.08
    const angle=Math.atan(slopeAt(x,d)), c=Math.cos(angle), s=Math.sin(angle)
    const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>{
      const u=i*platformHalf,v=j*canopy.depth/2
      return [x+c*u-s*v,z+s*u+c*v]
    })
    for (let i=0;i<4;i++) edge(corners[i],corners[(i+1)%4],1,'platform')
  }
}

function core(d) {
  // 与 CoreStreets 一样，斑马线尽端齐平，跨入步道只报事实。
  function run(at,a,b,side,gaps) {
    const count=Math.ceil((b-a)/3)
    const knots=Array.from({length:count+1},(_,i)=>a+(b-a)*i/count)
    for (const [x,w] of gaps) {
      if (x-w>a && x-w<b) knots.push(x-w)
      if (x+w>a && x+w<b) knots.push(x+w)
    }
    knots.sort((p,q)=>p-q)
    for (let i=1;i<knots.length;i++) {
      const p=knots[i-1],q=knots[i]
      const level=gaps.some(([x,w])=>Math.abs((p+q)/2-x)<w)
      edge(scene(at(p)),scene(at(q)),side,level?'level':'core')
    }
  }
  const main=x=>mainPoint(x,d*HALF)
  for (const {a,b} of westBlocks(d)) run(main,a,b,d,[])
  for (const {a,b} of footBlocks(d)) {
    const gaps=crossings.map(c=>c.atOffset(d*HALF)).filter(x=>x>a+3 && x<b-3)
    run(main,a,b,d,gaps.map(x=>[x,2.53]))
  }
  for (const j of arms(d)) for (const side of signs) {
    const t=crossingDepth(j,d)
    run(u=>armPoint(j,d,u,side*j.half),0,depth(j,d)-.6,-side*d,[[t,Math.min(1.64,t-.16)]])
  }
}

let ready=false
export function prepareCurbs() {
  if (ready) return
  for (const d of signs) { avenue(d); core(d) }
  for (const {median,d,quads} of TURN_LINKS) {
    if (median) continue
    for (const {q} of quads) {
      edge(q[0],q[1],1,'turn',d)
      edge(q[2],q[3],1,'turn',d)
    }
  }
  for (const {pts,side} of PAVED_WALKS) {
    const front=offsetPolyline(pts,curbOffsets(side)[0])
    for (let i=1;i<front.length;i++) edge(front[i-1],front[i],side,'paving')
  }
  ready=true
}

function opening(kind,dir,x,z,nx,nz) {
  if (kind==='platform') return false
  if (kind==='core' || kind==='level') return dropAt(x,z)
  if (kind==='avenue' || kind==='hedge') return turnAt(x,z)
  if (kind==='turn') {
    const r=dir*(z-roadZ(x,dir)), s=junctionAt(x,-CURB_RETURN)
    return r<EDGE || r>EDGE+2 || (s && hasArm(s,dir)) || turnAt(x-nx*.002,z-nz*.002)
  }
  // 旧铺砖可能横跨支路。沥青、精修路口及其中央带优先于旧数据。
  if (detailed(x,z) || turnAt(x,z,.2)) return true
  const road=streetAt(x,z)
  return !!road && road!=='foot'
}

// 候车区仍按轮轴保护。轴距、车宽按米给出，轮迹比车身每侧内收 10 cm。
const profiles=new WeakMap()
function wheelProfile({kind,spec,yaw}) {
  if (kind!=='car' || !spec || !Number.isFinite(yaw)) return null
  const saved=profiles.get(spec)
  if (saved) return saved
  const {wheelbase,rearShare,width}=spec
  if (!(wheelbase>0 && rearShare>0 && rearShare<1 && width>.2)) return null
  const front=wheelbase*rearShare*S, rear=front-wheelbase*S
  const half=(width/2-.1)*S, reach=Math.hypot(half,Math.max(front,-rear))
  if (!Number.isFinite(reach)) return null
  const p={half,reach,front,rear}
  profiles.set(spec,p)
  return p
}

// 只在实有边段上查开口，不把端点沿切线扩宽。车心和各轮须各自过线。
function closedAt(s,x,z,nx,nz) {
  const along=(x-s.x)*s.tx+(z-s.z)*s.tz
  return along>=-1e-7 && along<=s.len+1e-7 && !opening(s.data.kind,s.data.dir,x,z,nx,nz)
}

export function crossCurb(state) {
  const {x,z,prevX,prevZ,yaw}=state
  const dx=x-prevX,dz=z-prevZ
  if (!dx && !dz) return null
  const p=wheelProfile(state),r=p?.reach??0
  const prevYaw=Number.isFinite(state.prevYaw)?state.prevYaw:yaw
  const c=p?Math.cos(yaw):0,s=p?Math.sin(yaw):0
  const c0=p?Math.cos(prevYaw):0,s0=p?Math.sin(prevYaw):0
  const slide=dx*dx+dz*dz<.09
  const motor=state.kind==='car' || state.kind==='moto'
  let first=Infinity, hit=null, crossing=Infinity
  // 仍只遍历一次原分桶。扩查询框覆盖前轴先进入的相邻格，不膨胀路缘。
  edges.sweep(Math.min(prevX,x)-r,Math.min(prevZ,z)-r,Math.max(prevX,x)+r,Math.max(prevZ,z)+r,e=>{
    const {side,kind}=e.data
    const nx=side*e.tz,nz=-side*e.tx
    const close=-(dx*nx+dz*nz)
    if (close<=1e-9) return
    const start=(prevX-e.x)*nx+(prevZ-e.z)*nz
    if (start< -1e-8 || start>close+r) return
    if (p && kind==='platform') {
      const f=nx*s+nz*c<0?p.front:p.rear
      for (let k=-1;k<=1;k+=2) {
        const w=k*p.half
        const ax=f*s0+w*c0,az=f*c0-w*s0,bx=f*s+w*c,bz=f*c-w*s
        const gap=start+ax*nx+az*nz,over=close-start-bx*nx-bz*nz
        if (gap< -1e-8 || over<0 || gap+over<=1e-9) continue
        const t=Math.max(0,gap/(gap+over))
        if (t>=first || !closedAt(e,prevX+ax+t*(dx+bx-ax),prevZ+az+t*(dz+bz-az),nx,nz)) continue
        first=t
        // 法线最多抵消本帧内移，微小余隙避免持续接触时数值穿透。
        // 仅转向本身已足以把轮子转进站台时才保留原朝向，倒离不锁舵。
        const correction=Math.min(close,over+.0002)
        const barrier={x:slide?x+nx*correction:prevX+t*dx,z:slide?z+nz*correction:prevZ+t*dz,nx,nz}
        if (over>close+1e-9) barrier.yaw=prevYaw
        hit={t,barrier}
      }
    }
    // 低边只按车心越线报告一次，避免慢行时轮胎和车心分别触发。
    if (start>close) return
    const t=Math.max(0,start/close)
    if (t>=first) return
    const u=prevX+t*dx,v=prevZ+t*dz
    if (!closedAt(e,u,v,nx,nz)) return
    // 让同帧稍后遇到的站台仍能拦车。单车、步行和无车型探路保留原保护。
    if (motor && lowEdges.has(kind)) {
      crossing=Math.min(crossing,t)
      return
    }
    first=t
    const back=Math.min(Math.max(0,start),.188+(kind==='hedge'?.36:0))
    const correction=close-start+back
    hit={t,barrier:kind==='level'?null:{x:slide?x+nx*correction:u+nx*back,
      z:slide?z+nz*correction:v+nz*back,nx,nz}}
  })
  return hit ?? (crossing<Infinity ? {t:crossing,barrier:null} : null)
}
