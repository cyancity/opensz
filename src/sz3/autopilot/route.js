import { medianBarrier } from '../avenue/axis.js'
import { crossCurb } from '../roadRules/curbs.js'
import { laneAtPoint } from '../roadRules/network.js'
import { streetTerrain } from '../../maps/streetGrid.js'
import { expoGround } from '../geo/centralPlazaLayout.js'
import { sweepAt } from '../collision/world.js'

export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const smooth=u=>u*u*(3-2*u)
const clamp=x=>Math.max(0,Math.min(1,x))

function tangent(l,t,offset) {
  const a=l.at(Math.max(l.min,t-.16),offset),b=l.at(Math.min(l.max,t+.16),offset)
  const len=distance(a,b)
  return {x:(b.x-a.x)/len,z:(b.z-a.z)/len}
}

function curve(points,end,u,v,h,turn,limit,count) {
  const start=points.at(-1)
  const axis=(k,t)=>start[k]+(end[k]-start[k])*smooth(t)+
    3*h*t*(1-t)*((1-t)*u[k]-t*v[k])
  for(let i=1;i<=count;i++) {
    const t=i/count
    points.push({x:axis('x',t),z:axis('z',t),limit,turn})
  }
}

function corner(points,l,to) {
  const {r,turn,enter,offset,t,reverse}=to
  const out=to.l, end=out.at(t,reverse?out.inner:0)
  const u=tangent(l,enter,offset), v=tangent(out,t,reverse?out.inner:0)
  const limit=Math.min(l.limit,out.limit)
  const count=Math.ceil(1.6*r/.16)
  if(reverse) {
    const a=points.at(-1)
    const mid={x:a.x+l.d*r,z:(a.z+end.z)/2}
    const vertical={x:0,z:-l.d}
    curve(points,mid,u,vertical,.5523*r,turn,limit,count)
    curve(points,end,vertical,v,.5523*r,turn,limit,count)
  } else curve(points,end,u,v,.5523*r,turn,limit,count)
}

// 深南路肩停车位可能被绿篱隔开。只在附近连续可通过的缺口内并入，
// 检查整个出位曲线，不能从停车位吸附或穿越下一条停止线。
export function leaveBay(from) {
  const {l,t,side}=from
  if(l.name!=='深南大道' || side<1.32)return {from}
  const next=Math.min(l.max,...l.lights.filter(s=>s.t>=t).map(s=>s.t))
  for(let wait=0;wait<=7;wait+=.1) {
    for(const length of [3.4,3,2.65]) {
      const end=t+wait+length
      if(end>=next)continue
      const mid=l.at(t+wait+length*.34,side*.76)
      if(sweepAt(mid.x,mid.z,mid.x+.001,mid.z,.245)<1)continue
      const line=[]
      const count=Math.ceil((end-t)/.12)
      for(let i=0;i<=count;i++) {
        const m=(end-t)*i/count,u=clamp((m-wait)/length)
        const ratio=u<.5?1-2*u*u:2*(1-u)**2
        line.push({...l.at(t+m,side*ratio),limit:l.limit,turn:-1})
      }
      if(clearLeg(line))return {from:{l,t:end},line}
    }
  }
  return null
}

// 进入车道和预选转向车道均保持端点切向。停车位起步还要保留实际车头方向。
export function leg(from,to,mode) {
  const {l,t:start}=from, end=to.enter, total=end-start
  const initial=from.side??(from.reverse?l.inner:0)
  const target=to.offset
  const comfort=mode==='comfort'
  const lead=to.turn && l.h && l.outer?(comfort?6:3):0
  // Tiny lane corrections need less runway than a full change. The old
  // 3 u floor rejected even a few centimetres of offset near a pull-over.
  const length=x=>Math.abs(x)<1e-7?0:comfort?Math.max(3,4.6*Math.abs(x)):
    Math.max(2.8*Math.sqrt(Math.abs(x)/.72),3.65*Math.abs(x))
  // Give a moving handover steering preview before crossing a lane line.
  // For the two parabolas peak curvature is 4 * offset / length² (metres).
  const speed=from.speed||0
  let preview=speed>1.5 && Math.abs(initial)>.05 ? speed*.65/5 : 0
  const shift=comfort?smooth:u=>u<.5?2*u*u:1-2*(1-u)**2
  // Allow acceleration up to the sign during preview, at 8 m/s² lateral.
  const approach=preview?Math.max(speed,l.limit/3.6):0
  let merge=Math.max(length(initial),approach*Math.sqrt(4*Math.abs(initial)/(5*8)))
  let change=length(target)
  // 福华三路的相邻试驾车位间隔仅 10m，起步即离开停车带。
  const bay=from.side>1.3 && l.name==='福华三路'?3.8:from.side>.9 && l.name==='中心四路'?3.5:0
  if(bay)merge=bay
  const mergeShift=bay?smooth:shift
  let cruise=0
  if(total<preview+merge+change+lead) {
    preview=0
    // 短路段只做一次连续并线，不来回换道。
    cruise=target
    merge=length(target-initial)
    change=0
    if(from.side>.9 && l.name==='中心四路')merge=Math.min(merge,5.4)
    if(total<merge*.7 && Math.abs(target-initial)>.21)return null
    merge=Math.min(merge,total)
  }
  const shiftAt=Math.max(preview+merge,total-lead-change)
  const slope=from.slope||0
  const points=[]
  function sample(t,signal) {
    const m=t-start
    let value=cruise,turn=0
    if(m<preview+merge) {
      const u=clamp((m-preview)/merge)
      value=initial+(cruise-initial)*mergeShift(u)+slope*m*(1-m/(preview+merge))**2
      if(Math.abs(cruise-initial)>.08)turn=Math.sign(cruise-initial)
    } else if(change && m>=shiftAt) {
      value=cruise+(target-cruise)*shift(clamp((m-shiftAt)/change))
      turn=Math.sign(target-cruise)
    }
    if(to.turn && end-t<=2)turn=to.turn
    const p={...l.at(t,value),limit:l.limit}
    if(turn)p.turn=turn
    if(signal)p.signal=signal
    return p
  }
  const lights=[]
  for(const light of l.lights) {
    let {t,arm,signal}=light
    if(t<start-.15 || t>end+.15)continue
    // 支路停止线斜交，按实际并线轨迹求交，避免用默认车道的交点停车。
    if(arm)for(let i=0;i<3;i++) {
      const p=sample(t)
      t+=arm.distance(p.x,p.z)/arm.ux
    }
    if(t>=start && t<=end)lights.push({t,signal})
  }
  lights.sort((a,b)=>a.t-b.t)
  let i=0
  for(let m=0;m<total;) {
    const t=start+m
    while(i<lights.length && lights[i].t<=t+1e-7) {
      points.push(sample(lights[i].t,lights[i].signal))
      i++
    }
    if(!points.length || t-l.project(points.at(-1))>.001)points.push(sample(t))
    const dense=m<preview+merge || (change && m>=shiftAt-.8) || total-m<2
    m+=dense ? .25 : .8
  }
  for(;i<lights.length;i++)points.push(sample(lights[i].t,lights[i].signal))
  if(!points.length || end-l.project(points.at(-1))>1e-6)points.push(sample(end))
  if(to.turn)corner(points,l,to)
  return points
}

// 路缘检查有方向，停车带允许向内驶出。静态碰撞同时检查绿化和硬设施。
// 车心沿折线连续扫掠，并预留弯道车身外摆空间；首尾另查前后悬。
export function clearLeg(points) {
  if(!points || points.length<2)return false
  for(let i=0;i<points.length;i++) {
    const {x,z}=points[i]
    if(!Number.isFinite(x+z) || !streetTerrain(x,z) || expoGround(x,z)>.001 ||
      medianBarrier(x,z))return false
    const rule=laneAtPoint(x,z)
    if(rule.foot)return false
    const a=points[i?i-1:0],b=points[i+1]||points[i]
    const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)
    if(!rule.junction && rule.tx!=null &&
      dx*rule.tx+dz*rule.tz<-.55*len*Math.hypot(rule.tx,rule.tz))return false
    if(!i || i===points.length-1) {
      const k=.275/len
      if(!(len>0) || sweepAt(x-dx*k,z-dz*k,x+dx*k,z+dz*k,.2)<1)return false
    }
    if(i && (crossCurb({x,z,prevX:a.x,prevZ:a.z}) || sweepAt(a.x,a.z,x,z,.245)<1))return false
  }
  return true
}
