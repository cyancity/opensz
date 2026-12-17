import { PAVED_WALKS, SIDEWALK_W, offsetPolyline } from '../streetData.js'
import { crossingLegs, streetCrossings } from '../avenue/signalLayout.js'
import { onAvenue, turnAt } from '../avenue/axis.js'
import { outsideFuhua } from './CoreStreets/layout.js'
import { surfaceIndex, roadFootprint, interval, unionRanges } from './roadFootprint.js'

export const BAR_WIDTH=.16, BAR_LENGTH=.86
export function box(x,z,dx,dz,width,depth){
  const point=(s,t)=>[x+dx*t-dz*s,z+dz*t+dx*s]
  return [point(-width,-depth),point(width,-depth),point(width,depth),point(-width,depth)]
}
export const boundsOf=r=>box(r.x,r.z,r.dx,r.dz,(r.span+BAR_WIDTH)/2,BAR_LENGTH/2)

// Y 形岔路的两条匝道常在同一进口各给一排半宽横道。按进口聚合，
// 在共同切线方向上重新取一次完整横截面，不能拼两组不同相位的条纹。
function approaches(legs){
  const groups=[]
  for(const l of legs){
    const peer=groups.find(([p])=>{
      if(p.index!==l.index||p.axis===l.axis||p.stop&&l.stop)return false
      const dot=(p.dx*l.dx+p.dz*l.dz)*p.sign*l.sign
      return dot>.55&&Math.hypot(p.x-l.x,p.z-l.z)<(p.w+l.w)/2+.2
    })
    if(peer)peer.push(l)
    else groups.push([l])
  }
  return groups.map(group=>{
    const l=group.find(p=>p.stop)??group[0]
    if(group.length===1||l.stop)return l
    const b=group[1],sign=l.sign*b.sign
    const yaw=Math.atan2(l.dx+sign*b.dx,l.dz+sign*b.dz)
    return {...l,merged:true,x:(l.x+b.x)/2,z:(l.z+b.z)/2,dx:Math.sin(yaw),dz:Math.cos(yaw),yaw}
  })
}

// 信号控制路口的抬高岛承载路灯及信号悬臂，即使沥青在下面也要收边。
let raised
function islands(){
  if(!raised){
    raised=surfaceIndex()
    for(const {pts} of PAVED_WALKS)
      raised.band(offsetPolyline(pts,SIDEWALK_W/2),offsetPolyline(pts,-SIDEWALK_W/2))
  }
  return raised
}

function fit(l,respectIslands=true){
  const {x,z,dx,dz}=l
  const point=(s,t)=>[x-dz*s+dx*t,z+dx*s+dz*t]
  const roads=roadFootprint()
  // 取整条白条两端及中间三个断面的公共区间，碰到真实的分隔岛即收口。
  const radius=l.merged?Math.max(12,l.w):l.w/2
  let ranges=[[-radius,radius]]
  for(const t of [-.5,-.25,0,.25,.5]){
    const a=point(-radius,t*BAR_LENGTH),b=point(radius,t*BAR_LENGTH),hits=[]
    for(const p of roads.nearby(a,b)){
      const hit=interval(a,b,p)
      if(hit)hits.push(hit.map(u=>(2*u-1)*radius))
    }
    if(respectIslands&&crossingLegs().some(p=>p.index===l.index&&p.stop)){
      for(const p of islands().nearby(a,b)){
        const hit=interval(a,b,p)
        if(!hit)continue
        const [lo,hi]=hit.map(u=>(2*u-1)*radius)
        ranges=ranges.flatMap(([u,v])=>[[u,Math.min(lo,v)],[Math.max(u,hi),v]].filter(([a,b])=>b-a>=1.08))
      }
    }
    const spans=unionRanges(hits)
    ranges=ranges.flatMap(([a,b])=>spans.map(([u,v])=>[Math.max(a,u),Math.min(b,v)])
      .filter(([u,v])=>v-u>=1.08))
  }
  // 道路两边的步道全部横穿同一进口时，没有实际的岛间断面，
  // 给过街通道开口，避免整条横道被旧铺面吞掉。
  if(!ranges.length&&respectIslands)return fit(l,false)
  return ranges.flatMap(([left,right])=>{
    const span=right-left-.48
    const [u,v]=point((left+right)/2,0)
    const row={...l,x:u,z:v,open:!respectIslands,span,count:Math.round(span/.36)+1}
    if(boundsOf(row).some(([x,z])=>onAvenue(x,z,2.2)||turnAt(x,z,.5)||!outsideFuhua({x,z})))return []
    return [row]
  })
}

let rows
export function paintedCrossings(legs=crossingLegs()){
  if(legs===crossingLegs()&&rows)return rows
  const result=[]
  // 先放有停车线的进口。不同 OSM 交点若投影到同一过街区，只画一排。
  for(const l of approaches(legs).sort((a,b)=>Number(!!b.stop)-Number(!!a.stop))){
    for(const r of fit(l)){
      // 邻近投影有时只在条带端头相交，沿原有节距收回这端即可。
      const step=r.span/(r.count-1)
      for(const p of result){
        if(Math.hypot(p.x-r.x,p.z-r.z)>(p.span+r.span)/2+1)continue
        const b=boundsOf(p)
        while(r.count>=3){
          const bounds=boundsOf(r)
          if(!bounds.some((a,i)=>interval(a,bounds[(i+1)%4],b))&&!interval(b[0],b[0],bounds))break
          const d=Math.sign((p.z-r.z)*r.dx-(p.x-r.x)*r.dz)*step/2
          r.x+=r.dz*d;r.z-=r.dx*d
          r.span-=step;r.count--
        }
      }
      if(r.count>=3)result.push(r)
    }
  }
  if(legs===crossingLegs())rows=result
  return result
}

// 横道和停车线的留白也给离线分片与加载失败时的道路使用。
export function paintExclusions(){
  const masks=paintedCrossings().map(boundsOf)
  for(const {stop} of crossingLegs())if(stop)
    masks.push(box(stop.x,stop.z,stop.fx,stop.fz,stop.length/2,.05))
  for(const i of new Set(crossingLegs().map(l=>l.index))){
    const s=streetCrossings[i],sn=Math.abs(Math.sin(s.yawA-s.yawB))
    masks.push(box(s.x,s.z,Math.sin(s.yawA),Math.cos(s.yawA),s.wA/2+.6,s.wB/(2*sn)+.8))
  }
  return masks
}
