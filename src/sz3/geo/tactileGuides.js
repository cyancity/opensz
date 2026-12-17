import { interval } from './roadFootprint.js'

// 盲道沿每段路缘内侧 0.8 u 铺一条 0.08 u 宽的带。窄步道两侧的带会重叠，
// 路缘转角和步道端头的带会越过交点穿进另一条带。这里把每条带裁成互不相交、
// 且完全落在步道面内的若干段，铺面分割只需要按段输出，不会再出现短盲道横穿。
export const GUIDE_EPS=4e-4 // 两带重叠面积的容差，约 10 cm 见方，吸收接头处几毫米的错位
const STEP=.06  // 沿带取样间距，约 30 cm
const KEEP=1.2  // 被截短后的残段至少 6 m，否则整段不留，免得在铺面中间剩一截悬空短盲道
const PAD=.03   // 截口两端各退 15 cm，避免首尾相碰

const lerp=(p,q,t)=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]
const area=p=>{
  let s=0
  for(let i=0;i<p.length;i++){
    const q=p[(i+1)%p.length]
    s+=p[i][0]*q[1]-q[0]*p[i][1]
  }
  return s/2
}

// 带在 [t0,t1] 之间的四边形，统一为逆时针。
export function bandQuad([a,b],[c,d],t0=0,t1=1){
  const q=[lerp(a,b,t0),lerp(a,b,t1),lerp(c,d,t1),lerp(c,d,t0)]
  return area(q)<0?q.reverse():q
}

// 凸多边形相交。两者都为逆时针。
export function clip(subject,clipper){
  let out=subject
  for(let i=0;i<clipper.length&&out.length;i++){
    const a=clipper[i],b=clipper[(i+1)%clipper.length]
    const side=p=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])
    const input=out
    out=[]
    for(let j=0;j<input.length;j++){
      const p=input[j],q=input[(j+1)%input.length],u=side(p),v=side(q)
      if(v>=0){
        if(u<0)out.push(lerp(p,q,u/(u-v)))
        out.push(q)
      }else if(u>=0)out.push(lerp(p,q,u/(u-v)))
    }
  }
  return out
}
export const overlapArea=(p,q)=>Math.abs(area(clip(p,q)))

// 急弯处很短的一段，两侧偏移线会交叉成蝴蝶结，相交运算对它不成立，也铺不成盲道。
function convex(p){
  let sign=0
  for(let i=0;i<p.length;i++){
    const a=p[i],b=p[(i+1)%p.length],c=p[(i+2)%p.length]
    const turn=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0])
    if(Math.abs(turn)<1e-12)continue
    if(sign&&Math.sign(turn)!==sign)return false
    sign=Math.sign(turn)
  }
  return true
}

function insideWalk(walk,p){
  for(const q of walk.nearby(p,p))if(interval(p,p,q))return true
  return false
}

// 带两侧边缘都落在步道面内的 t 区间。区间端点二分到约 2 mm。
function onWalk(walk,[a,b],[c,d],length){
  const n=Math.max(1,Math.ceil(length/STEP))
  const ok=t=>insideWalk(walk,lerp(a,b,t))&&insideWalk(walk,lerp(c,d,t))
  const marks=[]
  for(let i=0;i<=n;i++)marks.push(ok(i/n))
  if(marks.every(Boolean))return [[0,1]]
  const edge=(good,bad)=>{
    for(let i=0;i<8;i++){
      const mid=(good+bad)/2
      if(ok(mid))good=mid
      else bad=mid
    }
    return good
  }
  const runs=[]
  for(let i=0;i<=n;i++){
    if(!marks[i])continue
    let j=i
    while(j<n&&marks[j+1])j++
    runs.push([i?edge(i/n,(i-1)/n):0,j<n?edge(j/n,(j+1)/n):1])
    i=j
  }
  return runs
}

function subtract(ranges,cuts){
  const merged=[]
  for(const r of cuts.sort((x,y)=>x[0]-y[0])){
    const last=merged.at(-1)
    if(last&&last[1]>=r[0])last[1]=Math.max(last[1],r[1])
    else merged.push([...r])
  }
  const out=[]
  for(let [u,v] of ranges){
    for(const [l,h] of merged){
      if(h<=u||l>=v)continue
      if(l>u)out.push([u,l])
      u=Math.max(u,h)
    }
    if(v>u)out.push([u,v])
  }
  return out
}

// strips 里带 guide 的路缘段，每段得到 pieces：互不相交、落在步道面内的盲道分段。
// 较长的带先占位，后面的带让开。被截短后不足 KEEP 的残段整段舍去。
export function trimGuides(strips,walk){
  const grid=new Map(),cell=1
  const slot=(i,j)=>i*65536+j
  function cells(quad,fn){
    const xs=quad.map(p=>p[0]),zs=quad.map(p=>p[1])
    for(let i=Math.floor(Math.min(...xs)/cell);i<=Math.floor(Math.max(...xs)/cell);i++)
      for(let j=Math.floor(Math.min(...zs)/cell);j<=Math.floor(Math.max(...zs)/cell);j++)fn(slot(i,j))
  }
  function conflicts(quad){
    const hits=new Set()
    cells(quad,k=>{for(const q of grid.get(k)??[])hits.add(q)})
    return [...hits].filter(q=>overlapArea(quad,q)>GUIDE_EPS)
  }
  const list=strips.filter(s=>s.guide).map((s,i)=>{
    const [[a,b]]=s.guide
    return {s,i,length:Math.hypot(b[0]-a[0],b[1]-a[1])}
  }).sort((x,y)=>y.length-x.length||x.i-y.i)
  for(const {s,length} of list){
    const [l,r]=s.guide,[[a,b],[c,d]]=s.guide
    const axis=[(b[0]+d[0]-a[0]-c[0])/2,(b[1]+d[1]-a[1]-c[1])/2]
    const base=[(a[0]+c[0])/2,(a[1]+c[1])/2],span=axis[0]**2+axis[1]**2
    const along=p=>((p[0]-base[0])*axis[0]+(p[1]-base[1])*axis[1])/span
    s.pieces=[]
    const full=bandQuad(l,r)
    if(!convex(full))continue
    const hits=conflicts(full)
    for(const [t0,t1] of onWalk(walk,l,r,length)){
      let ranges=[[t0,t1]]
      for(let pad=PAD/length,pass=0;pass<4;pass++,pad*=2){
        const cuts=[]
        for(const q of hits){
          const o=clip(full,q)
          if(o.length&&Math.abs(area(o))>GUIDE_EPS){
            const t=o.map(along)
            cuts.push([Math.min(...t)-pad,Math.max(...t)+pad])
          }
        }
        ranges=subtract([[t0,t1]],cuts)
        if(ranges.every(([u,v])=>!conflicts(bandQuad(l,r,u,v)).length))break
        if(pass===3)ranges=[]
      }
      for(const [u,v] of ranges){
        if((u!==0||v!==1)&&(v-u)*length<KEEP)continue
        const quad=bandQuad(l,r,u,v)
        cells(quad,k=>{
          if(!grid.has(k))grid.set(k,[])
          grid.get(k).push(quad)
        })
        s.pieces.push({
          guide:[[lerp(l[0],l[1],u),lerp(l[0],l[1],v)],[lerp(r[0],r[1],u),lerp(r[0],r[1],v)]],
          nx:s.nx,nz:s.nz,outer:s.outer,
        })
      }
    }
  }
}
