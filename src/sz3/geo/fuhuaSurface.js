import osm from '../../sz/futian-osm.json' with {type:'json'}
import {U_PER_METER as S} from './scale.js'
import {surfaceZones,junctionRadius,roadZones} from './junctionZones.js'

// 福华路两幅地面路带的原始折线分成 21 个相接路段。首尾分开算法线时，
// 西行停止线附近会露出一条楔形地缝。只拼接严格同点同向的路面，路网、
// 车流、路缘和街具仍按原始折线采样。窄段、隧道及高架不参与。
const paths=new Map()
const firstKey=pts=>pts[0][0]+','+pts[0][1]
function collect(){
  const list=osm.roads.filter(r=>r.n==='福华路'&&r.w===20&&!r.tunnel&&!r.bridge&&!(r.layer<0||r.layer>0))
  const byStart=new Map(list.map(r=>[r.p[0].join(),r]))
  const ends=new Set(list.map(r=>r.p.at(-1).join()))
  for(const road of list){
    if(ends.has(road.p[0].join()))continue
    const joined=road.p.map(([x,z])=>[x*S,z*S])
    paths.set(firstKey(joined),joined)
    const east=road.p.at(-1)[0]>road.p[0][0]
    let next=byStart.get(road.p.at(-1).join())
    while(next && (next.p.at(-1)[0]>next.p[0][0])===east){
      const points=next.p.map(([x,z])=>[x*S,z*S])
      const key=firstKey(points)
      if(paths.has(key))break
      paths.set(key,null)
      for(let i=1;i<points.length;i++)joined.push(points[i])
      next=byStart.get(next.p.at(-1).join())
    }
  }
}

export function asphaltPath(name,width,pts){
  if(name!=='福华路'||width!==20*S)return pts
  if(!paths.size)collect()
  const key=firstKey(pts)
  return paths.has(key)?paths.get(key):pts
}

// 局部路口有长达数百米的远端路带。仅共享端点的切线，不把远端并入，
// 因而两端原有的 UV 起点和道路长度都不变。禁止跨层、异名、支岔合并。
const localNames=new Set(surfaceZones.flatMap(zone=>Object.keys(zone.roads)))
const endKey=(name,w,a,b)=>name+','+w+','+a.join()+','+b.join()
let joins
function linkEnds(){
  const nodes=new Map(),out=new Map()
  for(const r of osm.roads){
    if(!localNames.has(r.n)||r.p.length<2)continue
    const w=r.w*S
    const zones=roadZones(r.n,w,r.oneway,r.tunnel||r.bridge||r.layer<0||r.layer>0,r.t)
    for(const sign of [1,-1]){
      const a=r.p.at(sign===1?0:-1),b=r.p.at(sign===1?1:-2)
      const p=[a[0]*S,a[1]*S],q=[b[0]*S,b[1]*S]
      if(!zones.some(c=>Math.hypot(p[0]-c.x,p[1]-c.z)<junctionRadius-w/2))continue
      const dx=(q[0]-p[0])*sign,dz=(q[1]-p[1])*sign,n=Math.hypot(dx,dz)
      if(n<1e-6)continue
      const id=r.n+','+w+','+p.join()
      if(!nodes.has(id))nodes.set(id,[])
      nodes.get(id).push({sign,x:dx/n,z:dz/n,key:endKey(r.n,w,p,q)})
    }
  }
  for(const pair of nodes.values()){
    if(pair.length!==2)continue
    const [a,b]=pair
    if(a.sign===b.sign||a.x*b.x+a.z*b.z<.99)continue
    const x=a.x+b.x,z=a.z+b.z,d=Math.hypot(x,z)
    const tangent=[x/d,z/d]
    out.set(a.key,tangent)
    out.set(b.key,tangent)
  }
  return out
}

export function asphaltEnds(name,w,pts){
  if(!localNames.has(name)||pts.length<2)return
  joins??=linkEnds()
  const first=joins.get(endKey(name,w,pts[0],pts[1]))
  const last=joins.get(endKey(name,w,pts.at(-1),pts.at(-2)))
  if(first||last)return {first,last}
}
