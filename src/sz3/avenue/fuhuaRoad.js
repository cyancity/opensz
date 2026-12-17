// 福华路与会展中心前的福华三路是两条不同的道路。这个区间只穿过
// 益田、金田两处完整的地面信号口，在福田河桥面与西侧铺装接缝之前结束。
import osm from '../../sz/futian-osm.json' with {type:'json'}
import {Y} from '../geo/surfaceLevels.js'
import {asphaltPath} from '../geo/fuhuaSurface.js'
import {U_PER_METER as S} from '../geo/scale.js'
import {crossingLegs,streetCrossings} from './signalLayout.js'
import {streetWalk} from './streetApproaches.js'

const west=-934*S, east=688*S
const axes=[[],[]]
for(const r of osm.roads) {
  if(r.n!=='福华路' || r.w!==20 || r.bridge || r.tunnel || r.layer || r.p.length<2) continue
  const path=asphaltPath(r.n,20*S,r.p.map(([x,z])=>[x*S,z*S]))
  if(!path)continue
  const eastbound=path[0][0]<path.at(-1)[0]
  const points=eastbound?path:[...path].reverse()
  if(points[0][0]>=west || points.at(-1)[0]<=east)continue
  if(points.every((p,i)=>!i || p[0]>points[i-1][0]))axes[eastbound?1:0]=points
}

function axisZ(x,dir) {
  const path=axes[dir>0?1:0]
  let lo=0,hi=path.length-1
  while(hi>lo+1){
    const mid=(lo+hi)>>1
    if(x<path[mid][0])hi=mid
    else lo=mid
  }
  const a=path[lo],b=path[hi]
  return a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0])
}

function roadZ(x,dir) {
  // 标线按两幅中心的平均值分隔，每幅五道。走第 3 道中心，末端渐靠外。
  const axis=axisZ(x,dir), opposite=axisZ(x,-dir)
  const offset=(10*S-(axis-opposite)*dir*.5)*.5
  const left=dir>0?east-x:x-west
  const t=Math.min(1,Math.max(0,(43-left)/11))
  return axis+dir*(offset+(.89-offset)*t*t*(3-2*t))
}

export function fuhuaRoadLane(x,dir,lane,out={}) {
  out.x=x
  out.z=roadZ(x,dir)
  const slope=(roadZ(x+.6,dir)-roadZ(x-.6,dir))/1.2
  out.yaw=Math.atan2(dir,dir*slope)
  return out
}

// 在实际双向车道上分别与白条、横道求交，不能把斜交路口简化为一根 x 线。
function intersection(x,z,dx,dz,dir) {
  let u=x
  for(let i=0;i<5;i++)u=x-(roadZ(u,dir)-z)*dz/dx
  return u
}

function section(name) {
  const legs=crossingLegs().filter(l=>{
    const s=streetCrossings[l.index]
    return l.stop && s['name'+l.axis]==='福华路' &&
      (s.nameA===name || s.nameB===name) && l.x>west && l.x<east
  })
  if(legs.length!==2)return null
  const bars=[],walks=[]
  for(const leg of legs) {
    const {x,z,dx,dz,stop:s,w}=leg
    const dir=Math.sign(s.fx)
    if(Math.abs(s.fx)<.96 || Math.abs(dx)<.96)return null
    const line=intersection(s.x,s.z,s.fx,s.fz,dir)
    if(!s.contains(line,roadZ(line,dir)))return null
    bars[dir>0?0:1]={line,source:s}
    walks.push({x,z,dx,dz,w,source:s,westbound:intersection(x,z,dx,dz,-1),
      eastbound:intersection(x,z,dx,dz,1)})
  }
  const [a,b]=bars
  if(!a||!b||a.line>=b.line||a.source.primary!==b.source.primary||
    a.source.offset!==b.source.offset)return null
  return {name,x:(a.line+b.line)*.5,half:(b.line-a.line)*.5,offset:a.source.offset,
    sources:[a.source,b.source],walks}
}

const stops=axes.every(p=>p.length && p[0][0]<west && p.at(-1)[0]>east)
  ? [section('益田路'),section('金田路')] : []
const walks=stops.flatMap(stop=>stop?.walks||[])

function crossingAt(x,z,pad=0){
  for(const w of walks){
    const u=x-w.x,v=z-w.z
    if(Math.abs(u*w.dx+v*w.dz)<.53 && Math.abs(u*w.dz-v*w.dx)<=w.w/2+pad) return w
  }
  return null
}
function crossingCue(w,x,z,time){
  const center=w.z+(x-w.x)*w.dz/w.dx, half=w.w/(2*Math.abs(w.dx))
  const north=center-half,south=center+half
  return {north,south,side:z<=north?-1:z>=south?1:0,green:streetWalk(w.source,time)==='green'}
}

// 留在已验证的铺装内；只用小客车，不改变既有两条走廊的参数。
export const fuhuaRoad=stops.length===2 && stops.every(Boolean)?{
  id:'fuhua-road',west,east,zMin:-98,zMax:-77,groundY:Y.major,laneAt:fuhuaRoadLane,
  centres:[0],radii:[.215],edge:.74,reserveEdge:1.075,counts:[22],speed:2.08,falloff:0,
  stops,color:(stop,time)=>stop.sources[0].color(time),
  crossingAt,crossingCue,crossingX:(w,dir)=>dir>0?w.eastbound:w.westbound,
}:null
