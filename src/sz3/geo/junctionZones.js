import {U_PER_METER as S} from './scale.js'
import osm from '../../sz/futian-osm.json' with {type:'json'}

// 由本地地面路带共享结点的截面投影得到。这里不引用信号模块，避免
// 路面 → 街具 → 信号 → 路面的初始化环。测试用相同 OSM 重新计算校验。
// 只裁半径 90 m 内，路宽为底图每一幅的米数，不添加缺失的道路。
function area(x,z,a,b,widthsA,widthsB){
  return {x:x*S,z:z*S,roads:{[a]:widthsA,[b]:widthsB}}
}
export const junctionZones=[
  area(506.45,845.15,'金田路','福民路',[28],[20]),
  area(-336.10,859.052,'福民路','益田路',[20],[28]),
  area(-2275.148,807.397,'沙嘴路','福强路',[20,14],[28]),
  area(-1534.1,-1783.38,'红荔路','景田路',[28],[20]),
  area(326.262,-1551.15,'福中路','金田路',[20],[28]),
  area(1349.4,-1946.85,'红荔路','皇岗路',[28,14],[10.5]),
]
// 这六个地面路口已有双幅截面，只修正地面，不参与信号重定位或改宽。
export const passiveZones=[
  area(-2088.35,-1630,'红荔路','香梅路',[28],[28]),
  area(-4938.962,-1763.97,'侨香路','农林路',[28],[20]),
  area(-3859.382,-1183.421,'农园路','红荔西路',[20],[20]),
  area(-374.699,-1540.019,'福中路','益田路',[20],[28]),
  area(815.1,-1990.2,'红荔路','彩田路',[28],[28]),
  area(822.2,-1559.55,'彩田路','福中路',[28],[20]),
]
export const surfaceZones=[...junctionZones,...passiveZones]
export const junctionRadius=90*S
// 8 m 宽的步道按中心线裁剪，最外端不超过 90 m。内侧 82 m 内
// 任何侧向的步道点都能被完全裁出，外圈只作过渡，不移走外部设施。
export const junctionClearance=82*S
const byName=new Map()
for(const zone of surfaceZones)for(const name of Object.keys(zone.roads)){
  if(!byName.has(name))byName.set(name,[])
  byName.get(name).push(zone)
}

const empty=[]
// 弧线必须在同一路口两条已核准的路带上各有一个精确的地面端点。
// 排除另一处相邻支路、同侧接返、立交投影与过长的未命名道路。
const cornerSites=[junctionZones[2],junctionZones[4],...passiveZones]
const pointKey=(p,scale)=>p[0]*scale+','+p[1]*scale
let groundEnds
function indexEnds(){
  const nodes=new Map()
  for(const r of osm.roads){
    if(!byName.has(r.n)||r.bridge||r.tunnel||r.layer)continue
    for(const zone of byName.get(r.n)){
      if(!zone.roads[r.n].includes(r.w))continue
      for(const p of r.p){
        if(Math.hypot(p[0]*S-zone.x,p[1]*S-zone.z)>115*S)continue
        const id=pointKey(p,S)
        if(!nodes.has(id))nodes.set(id,new Set())
        nodes.get(id).add(r.n)
      }
    }
  }
  return nodes
}

function turnZones(pts,scale){
  if(!pts||pts.length<2)return empty
  groundEnds??=indexEnds()
  const a=pts[0],b=pts.at(-1)
  const first=groundEnds.get(pointKey(a,scale)),last=groundEnds.get(pointKey(b,scale))
  if(!first||!last)return empty
  return cornerSites.filter(zone=>{
    const [u,v]=Object.keys(zone.roads)
    if(!(first.has(u)&&last.has(v)||first.has(v)&&last.has(u)))return false
    return [a,b].every(p=>Math.hypot(p[0]*scale-zone.x,p[1]*scale-zone.z)<115*S)
  })
}

export function roadZones(name,w,oneway,raised,type,pts,scale=1){
  if(raised)return empty
  if(!name&&(type==='primary'&&w===14*S||type==='secondary'&&w===10*S))return turnZones(pts,scale)
  const zones=byName.get(name)
  if(!zones||(!oneway&&w<20*S&&!(name==='沙嘴路'&&type==='tertiary')))return empty
  return zones.filter(zone=>zone.roads[name].some(width=>width*S===w))
}

// 投影后求弦长。分割处保留原顶点，线段不与圆相交时复用原数组。
export function withinDisk(zone,r,x,z,dx,dz){
  if(Math.min(x,x+dx)>zone.x+r||Math.max(x,x+dx)<zone.x-r||
     Math.min(z,z+dz)>zone.z+r||Math.max(z,z+dz)<zone.z-r)return null
  const a=x-zone.x,b=z-zone.z,n=dx*dx+dz*dz
  if(n<1e-15)return a*a+b*b<r*r?[0,1]:null
  const t=-(a*dx+b*dz)/n
  const h=r*r-((a+t*dx)**2+(b+t*dz)**2)
  if(h<=0)return null
  const d=Math.sqrt(h/n)
  if(t+d<=0||t-d>=1)return null
  return [Math.max(0,t-d),Math.min(1,t+d)]
}

export function touchesJunction(pts,margin=0){
  for(let i=1;i<pts.length;i++){
    const [x,z]=pts[i-1],dx=pts[i][0]-x,dz=pts[i][1]-z
    for(const zone of surfaceZones)if(withinDisk(zone,junctionRadius-margin,x,z,dx,dz))return true
  }
  return false
}

// 以传入的实际条带中心为裁剪基准。远端沿用原法向偏移和原顶点顺序。
// 下层铺砖只在核准的局部范围内交给可裁剪的 Street 铺砖接管。
export function outsideDisks(pts,path,zones,radius){
  if(!zones.length)return [pts]
  const runs=[]
  let run=null,changed=false
  for(let i=1;i<pts.length;i++){
    const a=path[i-1],b=path[i]
    let cut=null
    for(const zone of zones){
      const c=withinDisk(zone,radius,a[0],a[1],b[0]-a[0],b[1]-a[1])
      if(c)(cut??=[]).push(c)
    }
    if(!cut){
      if(!run){run=[pts[i-1]];runs.push(run)}
      run.push(pts[i])
      continue
    }
    changed=true
    const u=pts[i-1],v=pts[i]
    const at=t=>t===0?u:t===1?v:[u[0]+t*(v[0]-u[0]),u[1]+t*(v[1]-u[1])]
    let start=0
    for(const [left,right] of cut.sort((p,q)=>p[0]-q[0])){
      if(left>start){
        if(!run){run=[at(start)];runs.push(run)}
        run.push(at(left))
      }
      start=Math.max(start,right)
      run=null
    }
    if(start<1){run=[at(start),v];runs.push(run)}
  }
  return changed?runs:[pts]
}
