import { ALL_ROADS, INTERSECTIONS, offsetPolyline } from '../streetData.js'
import { AXES, TURN_LINKS, EDGE, roadZ, START, END } from '../avenue/axis.js'
import { asphaltPath, asphaltEnds } from './fuhuaSurface.js'

// 与烘焙器相同的两个朝上三角形。急弯处倒折的背面不计入实体。
// 标线逐段查横截面，铺装仅需附近的道路，二者共享空间索引。
export const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
const cell=x=>Math.floor(x/12)
export function surfaceIndex(){
  const grid=new Map(),faces=[]
  function visit(a,b,fn){
    for(let i=cell(Math.min(a[0],b[0]));i<=cell(Math.max(a[0],b[0]));i++)
      for(let j=cell(Math.min(a[1],b[1]));j<=cell(Math.max(a[1],b[1]));j++)fn(i*4096+j)
  }
  function triangle(a,b,c,road){
    if(cross(a,b,c)>=0)return
    const p=[a,b,c]
    p.road=road
    p.left=Math.min(a[0],b[0],c[0]);p.right=Math.max(a[0],b[0],c[0])
    p.lo=Math.min(a[1],b[1],c[1]);p.hi=Math.max(a[1],b[1],c[1])
    faces.push(p)
    visit([p.left,p.lo],[p.right,p.hi],k=>{
      if(!grid.has(k))grid.set(k,[])
      grid.get(k).push(p)
    })
  }
  function nearby(a,b){
    const out=new Set()
    const x=Math.min(a[0],b[0]),u=Math.max(a[0],b[0]),z=Math.min(a[1],b[1]),v=Math.max(a[1],b[1])
    visit(a,b,k=>{
      const list=grid.get(k)
      if(list)for(const p of list)if(p.left<=u&&p.right>=x&&p.lo<=v&&p.hi>=z)out.add(p)
    })
    return out
  }
  function band(l,r,road){
    for(let i=1;i<l.length;i++){
      triangle(l[i-1],l[i],r[i-1],road)
      triangle(r[i],r[i-1],l[i],road)
    }
  }
  return {triangle,band,nearby,faces}
}

// 线段与凸多边形相交的参数区间。顺时针轮廓，内部在每条边右侧。
export function interval(a,b,p,pad=0){
  let lo=0,hi=1
  for(let i=0;i<p.length;i++){
    const u=p[i],v=p[(i+1)%p.length]
    const margin=pad?pad*Math.hypot(v[0]-u[0],v[1]-u[1]):0
    const x=cross(u,v,a)-margin,y=cross(u,v,b)-margin
    if(x>0&&y>0)return
    if(x>0)lo=Math.max(lo,x/(x-y))
    if(y>0)hi=Math.min(hi,x/(x-y))
    if(lo>=hi)return
  }
  return [lo,hi]
}

export function unionRanges(ranges){
  const result=[]
  for(const r of ranges.sort((a,b)=>a[0]-b[0])){
    const last=result.at(-1)
    if(last&&last[1]>=r[0]-1e-8)last[1]=Math.max(last[1],r[1])
    else result.push(r)
  }
  return result
}

let roads
export function roadFootprint(){
  if(roads)return roads
  roads=surfaceIndex()
  for(const r of ALL_ROADS){
    if(AXES.includes(r.pts)||r.t==='pedestrian')continue
    const p=asphaltPath(r.name,r.w,r.pts)
    if(!p)continue
    const ends=asphaltEnds(r.name,r.w,p)
    const edge=d=>offsetPolyline(p,d*r.w/2,ends).map(v=>v.map(Math.fround))
    roads.band(edge(1),edge(-1),r)
  }
  // 深南大道由独立网格接管，包含中央带及转向匝道。
  const xs=[...new Set([START,END,...AXES.flat().map(p=>p[0]).filter(x=>x>START&&x<END)])].sort((a,b)=>a-b)
  const side=d=>xs.map(x=>[x,roadZ(x,d)+d*EDGE])
  roads.band(side(1),side(-1))
  for(const {quads} of TURN_LINKS)for(const {q} of quads){
    const p=cross(q[0],q[1],q[2])<0?q:q.slice().reverse()
    roads.triangle(p[0],p[1],p[2])
    roads.triangle(p[0],p[2],p[3])
  }
  return roads
}


// 在渠化匝道附近，原始步道上的灯树采样点可能已经被另一条路切掉。
// 模型和碰撞共用同一筛选，不改动远端树列的采样顺序。
let links
function turningLinks(){
  // 导入器的坐标按 0.1 m 取整。只识别两端接在不同具名道路的地面转弯道。
  const nodes=new Map(),key=(x,z)=>Math.round(x*50)*1e6+Math.round(z*50)
  for(const r of ALL_ROADS)if(r.name&&!r.raised)for(const p of r.pts)nodes.set(key(...p),r)
  function nearest([x,z]){
    for(const dx of [0,-.02,.02])for(const dz of [0,-.02,.02]){
      const road=nodes.get(key(x+dx,z+dz))
      if(road)return road
    }
  }
  const result=new Map()
  for(const r of ALL_ROADS){
    if(!r.major||r.name||r.raised||r.pts.length<3)continue
    const a=nearest(r.pts[0]),b=nearest(r.pts.at(-1))
    if(a&&b&&a.name!==b.name)result.set(r,[a,b])
  }
  return result
}
// 干路交会处已有按车道净空裁过的抬高岛和共用信号灯座。宽路的
// 标称沥青包络会盖过这些路肩，不能据此拆掉原来的支承面。
const approaches=INTERSECTIONS.filter(s=>s.wA>=4||s.wB>=4)
export function atApproach(x,z){
  return approaches.some(s=>(s.x-x)**2+(s.z-z)**2<16**2)
}
export function inTurnLane({x,z}){
  if(atApproach(x,z))return false
  const grid=roadFootprint(),p=[x,z]
  let onRoad=false
  for(const q of grid.nearby(p,p))if(interval(p,p,q)){onRoad=true;break}
  if(!onRoad)return false
  links??=turningLinks()
  for(const q of grid.nearby([x-2,z-2],[x+2,z+2])){
    const r=q.road
    if(links.has(r)&&interval(p,p,q,2))return true
  }
  return false
}


// 以转弯道和它所连接的两条道路围成岛。路网里的 14 m 默认宽度包含
// 双向空间，渠化单向转弯与分幅支路按半宽留通道，主干道保留原断面。
export function channelIslands(){
  links??=turningLinks()
  const islands=[]
  function tangent(r,p){
    let d=Infinity,dir
    for(let i=1;i<r.pts.length;i++){
      const a=r.pts[i-1],b=r.pts[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)
      const dist=Math.min(Math.hypot(a[0]-p[0],a[1]-p[1]),Math.hypot(b[0]-p[0],b[1]-p[1]))
      if(len>.1&&dist<d){d=dist;dir=[dx/len,dz/len]}
    }
    return dir
  }
  for(const [link,[a,b]] of links){
    const path=link.pts,p=path[0],q=path.at(-1)
    const u=tangent(a,p),v=tangent(b,q)
    if(!u||!v)continue
    const det=u[0]*v[1]-u[1]*v[0]
    if(Math.abs(det)<.6)continue
    const t=((q[0]-p[0])*v[1]-(q[1]-p[1])*v[0])/det
    const corner=[p[0]+t*u[0],p[1]+t*u[1]]
    if(Math.max(Math.abs(t),Math.hypot(q[0]-corner[0],q[1]-corner[1]))>24)continue
    islands.push([...path,corner])
  }
  return islands
}
