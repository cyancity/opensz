import osm from '../../sz/futian-osm.json' with {type:'json'}
import {streetStops} from '../roadRules/streetLights.js'
import {streetCrossings} from '../avenue/signalLayout.js'
import {offsetPolyline} from '../streetData.js'
import {outsideDisks,passiveZones,roadZones,surfaceZones} from './junctionZones.js'
import {pairedRoads} from './pairedRoads.js'
import {U_PER_METER as S} from './scale.js'

// 烘焙和后备场景共用，首用时对底图做一次断面匹配。此模块不写路网或信号。
let layout
const roads=()=>layout??=pairedRoads(osm.roads)
const paintRadius=zone=>(passiveZones.includes(zone)?44.5:39)*S
function paintZones(r){
  return roadZones(r.n,r.w*S,r.oneway,r.bridge||r.tunnel||r.layer>0||r.layer<0,r.t,r.p,S)
}

// 原路带只有在形成一对可验证的断面时才移走旧黄线。相邻未配对段沿用
// 原顶点顺序，不能因为处于同一个南北坐标窗就被截断。
function unmatched(r,pts){
  const entry=roads().coverage.get(r)
  if(!entry)return [pts]
  const {segments,axis}=entry
  const out=[]
  let strip
  for(let i=1;i<pts.length;i++){
    const a=pts[i-1],b=pts[i],windows=segments.get(i)
    if(!windows){
      if(!strip){strip=[a];out.push(strip)}
      strip.push(b)
      continue
    }
    const d=b[axis]-a[axis]
    const at=t=>t===0?a:t===1?b:[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
    let start=0
    for(let j=0;j<windows.length;j++){
      const span=windows[d>0?j:windows.length-1-j]
      const lo=(span[d>0?0:1]*S-a[axis])/d,hi=(span[d>0?1:0]*S-a[axis])/d
      if(lo-start>1e-7){
        if(!strip){strip=[at(start)];out.push(strip)}
        strip.push(at(lo))
      }
      strip=null
      start=hi
    }
    if(start<1-1e-7){strip=[at(start),b];out.push(strip)}
  }
  return out
}

export function originalLines(r,pts){
  let lines=unmatched(r,pts)
  const off=r.oneway?-r.w*S/2+.05:0
  for(const zone of paintZones(r)){
    lines=lines.flatMap(p=>outsideDisks(p,off?offsetPolyline(p,off):p,[zone],paintRadius(zone)))
  }
  return lines
}

export function originalDash(r,z,x){
  for(const zone of paintZones(r)){
    if((x-zone.x)**2+(z-zone.z)**2<(paintRadius(zone)+3.4*S)**2)return false
  }
  return true
}

// 未接管的单行、单幅及高架仍沿原始道路标注。每条短线先查所属折线段
// 及偏移前的里程，避免转弯时最外侧旧白线跨进新的双幅行车道。
export function roadDashes(r,pts,w){
  const lanes=Math.max(1,Math.min(8,Number(r.lanes)||1))
  const offsets=r.oneway?Array.from({length:lanes-1},(_,i)=>w*((i+1)/lanes-.5)):w/2<2.8?[]:[-2.2,2.2]
  const dashes=[],entry=roads().coverage.get(r)
  if(!offsets.length)return dashes
  for(let i=1;i<pts.length;i++){
    const [x,z]=pts[i-1],dx=pts[i][0]-x,dz=pts[i][1]-z
    const len=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz),windows=entry?.segments.get(i)
    if(len<4)continue
    for(const side of offsets)for(let d=1.2;d+2.6<len;d+=5){
      const t=(d+1.3)/len
      if(windows){
        const u=(entry.axis?z+dz*t:x+dx*t)/S
        if(windows.some(([lo,hi])=>u>=lo-3.4&&u<=hi+3.4))continue
      }
      const a=x+dx*t-dz/len*side,b=z+dz*t+dx/len*side
      if(originalDash(r,b,a))dashes.push({x:a,z:b,yaw})
    }
  }
  return dashes
}

// 先按实有停止条投影留出路口，再合并双幅共享地面结点的无灯路口。
// 保留既有核准交叉口的退界，角度斜交时不让边上一排越过停止条。
function crossingGaps({name,width,axis,gaps},bars){
  const ranges=new Map(),all=gaps.slice()
  for(const s of bars){
    const site=streetCrossings[s.index]
    if(site?.['name'+s.axis]!==name)continue
    const center=(axis?s.z:s.x)/S
    const span=Math.abs(axis?s.fx:s.fz)*s.length/(2*S)+1.25
    // 三臂路口可能只有一条迎车停止线。仍须从该条退到交点，不能
    // 误判为短于 10 m 的噪声；斜交道路用已识别的 A/B 臂，不猜方位。
    const origin=(axis?site.z:site.x)/S
    const interval=ranges.get(s.index)??[origin,origin]
    interval[0]=Math.min(interval[0],center-span)
    interval[1]=Math.max(interval[1],center+span)
    ranges.set(s.index,interval)
  }
  for(const zone of surfaceZones)if(zone.roads[name]?.includes(width)){
    const center=(axis?zone.z:zone.x)/S,pad=paintRadius(zone)/S
    all.push([center-pad,center+pad])
  }
  for(const [a,b] of ranges.values())all.push([a,b])
  const merged=[]
  for(const [a,b] of all.sort((u,v)=>u[0]-v[0])){
    const last=merged.at(-1)
    if(last&&last[1]>=a)last[1]=Math.max(last[1],b)
    else merged.push([a,b])
  }
  return merged
}

function section(run,t,{width,name}){
  let lo=0,hi=run.length-1
  while(lo<hi){
    const mid=(lo+hi)>>1
    if(run[mid].end.t<t)lo=mid+1
    else hi=mid
  }
  const {pos,neg}=run[lo],a=pos.at(t),b=neg.at(t)
  // 福华路车流按固定 x 处的 z 断面取第三道中心，横宽也要用同一投影。
  const scale=name==='福华路'?1:Math.hypot(1,(pos.slope+neg.slope)/2)
  const half=(Math.abs(a-b)+width*scale)*.5
  return {t,c:(a+b)/2,half,axisOffset:Math.abs(a-b)/2}
}

function paintSection({lines,dashes},pair,run,lo,hi){
  if(hi-lo<.5)return
  const {axis,width}=pair
  const path=[section(run,lo,pair)]
  for(const {end} of run)if(end.t>lo&&end.t<hi)path.push(section(run,end.t,pair))
  path.push(section(run,hi,pair))
  const point=({t,c})=>axis?[c*S,t*S]:[t*S,c*S]
  lines.push(path.map(point))
  let length=0,half=Infinity
  for(let i=0;i<path.length;i++){
    const p=path[i],a=path[i-1]
    if(i)length+=Math.hypot(p.t-a.t,p.c-a.c)
    p.arc=length
    half=Math.min(half,p.half)
  }
  // 一个街区内车道数保持一致，两侧按同一弧长齐排。线宽、节距与条数是
  // 视觉估算，不是逐车道测绘。窄处为每条车道至少保留约 3 m 横向空间。
  // 益田路双幅重叠，巡航轴距中线约 6.3 m。半幅约 20 m 时按五道
  // 排布，让轴落在第二道内，避免六道时第二根虚线压住车身。
  const five=pair.name==='益田路'&&path.every(({half,axisOffset})=>
    axisOffset-half/5>=1.4 && 2*half/5-axisOffset>=1.4)
  const limit=width===28&&!five?6:5
  const lanes=Math.max(2,Math.min(limit,Math.floor(half/3)))
  const span=length-9
  if(span<0)return
  const count=Math.round(span/16)
  let k=1
  for(let n=0;n<=count;n++){
    const d=count?4.5+span*n/count:length/2
    while(k<path.length-1&&path[k].arc<d)k++
    const p=path[k-1],q=path[k],t=p.t+(q.t-p.t)*(d-p.arc)/(q.arc-p.arc)
    const m=section(run,t,pair)
    const a=section(run,Math.max(lo,t-3.4),pair)
    const b=section(run,Math.min(hi,t+3.4),pair)
    for(let lane=1;lane<lanes;lane++)for(const sign of [-1,1]){
      const u=sign*lane/lanes
      const c=m.c+m.half*u,dc=b.c-a.c+(b.half-a.half)*u,dt=b.t-a.t
      const x=(axis?c:t)*S,z=(axis?t:c)*S
      dashes.push({x,z,yaw:axis?Math.atan2(dc,dt):Math.atan2(dt,dc)})
    }
  }
}

export function fuhuaPaint(bars=streetStops){
  const paint={lines:[],dashes:[]}
  for(const pair of roads().pairs){
    const gaps=crossingGaps(pair,bars)
    for(const run of pair.runs){
      let start=run[0].start.t
      const end=run.at(-1).end.t
      for(const [a,b] of gaps){
        if(b<=start)continue
        if(a>=end)break
        paintSection(paint,pair,run,start,a)
        start=b
      }
      paintSection(paint,pair,run,start,end)
    }
  }
  return paint
}
