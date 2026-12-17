import {offsetPolyline} from '../streetData.js'
import {crosswalkBars} from '../avenue/crosswalks.js'
import {crossings,mainPoint,arms,armPoint,crossingDepth} from './CoreStreets/layout.js'
import {fuhuaPaint,originalLines,roadDashes} from './fuhuaPaint.js'
import {box,paintExclusions} from './crossingLayout.js'
import {interval,roadFootprint,surfaceIndex,unionRanges} from './roadFootprint.js'
import {pavingLayout} from './pavingLayout.js'
import {U_PER_METER as S} from './scale.js'

// 烘焙、后备路网统一在实际落漆坐标上裁（单行路须先做横向偏移）。
// 横道两条白条之间也要留白；另两处精修街面还有独立的横道。
let zones
function paintZones(){
  if(zones)return zones
  zones=surfaceIndex()
  const masks=paintExclusions()
  for(const {x,z,w,h,yaw} of crosswalkBars())
    masks.push(box(x,z,Math.sin(yaw),Math.cos(yaw),w/2,h/2))
  for(const c of crossings)for(let v=-13.34;v<13.6;v+=.94){
    const [x,z]=mainPoint(c.atOffset(v),v)
    masks.push(box(x*S,z*S,1,0,.1,.5))
  }
  for(const d of [-1,1])for(const j of arms(d)){
    const t=crossingDepth(j,d),[x,z]=armPoint(j,d,t,0),[u,v]=armPoint(j,d,t+1,0)
    const len=Math.hypot(u-x,v-z)
    masks.push(box(x*S,z*S,(u-x)/len,(v-z)/len,j.half*S,.36))
  }
  for(const [a,b,c,d] of masks){
    zones.triangle(a,b,c)
    zones.triangle(a,c,d)
  }
  return zones
}

// 信号路口范围内保留了原有步道，实铺地砖（石材、路缘、盲道）压在车道上。
// 标线画在地砖下面既看不见，远处深度精度不够时还会穿出地砖闪烁，按实铺面截断。
// 间距只留线宽的一半多一点，贴着路缘的单行路边线不受影响。
const PAVED_PAD=.03
let paved
function pavedZones(){
  if(paved)return paved
  paved=surfaceIndex()
  const {stone,curb,guide}=pavingLayout()
  for(const cells of [stone,curb,guide])for(const {p:[tl,bl,br,tr]} of cells){
    paved.triangle(tl,bl,br)
    paved.triangle(tl,br,tr)
  }
  return paved
}

function exclusions(a,b,link){
  const cuts=[]
  function collect(grid,pad,roads){
    const lo=a.map((v,i)=>Math.min(v,b[i])-pad)
    const hi=a.map((v,i)=>Math.max(v,b[i])+pad)
    for(const p of grid.nearby(lo,hi)){
      if(roads&&(!p.road?.name||p.road.raised))continue
      const hit=interval(a,b,p,pad)
      if(hit)cuts.push(hit)
    }
  }
  collect(paintZones(),.14)
  collect(pavedZones(),PAVED_PAD)
  // 无名转向匝道汇入主路后不再穿过主路画一条独立的斜中线。
  if(link)collect(roadFootprint(),.32,true)
  return unionRanges(cuts)
}

function trim(path,link){
  const paths=[]
  let run
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],dx=b[0]-a[0],dz=b[1]-a[1]
    const point=t=>t===0?a:t===1?b:[a[0]+t*dx,a[1]+t*dz]
    function keep(lo,hi){
      if(lo>=hi)return
      if(!run){run=[point(lo)];paths.push(run)}
      run.push(point(hi))
    }
    let start=0
    for(const [lo,hi] of exclusions(a,b,link)){
      keep(start,lo)
      start=hi
      run=null
    }
    keep(start,1)
  }
  // 渠化转弯只剩一小段、两端都被截断时，不在路口中央留下孤立的黄线。
  return link?paths.filter(p=>p[0]===path[0]||p.at(-1)===path.at(-1)||
    Math.hypot(p[0][0]-p.at(-1)[0],p[0][1]-p.at(-1)[1])>=4):paths
}

export function streetPaint(r,pts,w){
  const paint=r?{lines:originalLines(r,pts),dashes:roadDashes(r,pts,w)}:fuhuaPaint()
  const link=r&&!r.n&&!r.layer&&!r.bridge
  const lines=paint.lines.flatMap(p=>trim(r?.oneway?offsetPolyline(p,-w/2+.05):p,link))
  const dashes=paint.dashes.filter(({x,z,yaw})=>{
    const u=.675*Math.sin(yaw),v=.675*Math.cos(yaw)
    return !exclusions([x-u,z-v],[x+u,z+v],link).length
  })
  return {lines,dashes}
}
