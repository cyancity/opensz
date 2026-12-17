// 以本地 OSM 的匝道中心线裁开人行道和中央绿带。坐标为游戏单位，1u = 5m。
// 所有查询与绘制共用同一条带的凸四边形，避免弯道接缝处还有一小段路缘挡车。
const CELL = 4, EPS = 1e-8
const lerp = (a, b, t) => a.map((v,i) => v + (b[i] - v)*t)
const unit = (a,b) => {
  const x=b[0]-a[0], z=b[1]-a[1], length=Math.hypot(x,z)
  return [x/length,z/length]
}

// 原始支线连到主路中心；这里只铺到最外/最内车道，保留直行车道的虚线与箭头。
function cutEnd(points, lateral, distance) {
  let i = 1
  while (i < points.length && lateral(points[i]) <= distance) i++
  if (i === points.length) return []
  const a=points[i-1], b=points[i]
  let lo=0, hi=1
  for(let j=0;j<16;j++) {
    const t=(lo+hi)/2
    if(lateral(lerp(a,b,t))<distance) lo=t
    else hi=t
  }
  return [lerp(a,b,hi), ...points.slice(i)]
}

function ribbon(points, half) {
  const edges = []
  let arc = 0
  for(let i=0; i<points.length; i++) {
    const p=points[i], prev=points[i-1], next=points[i+1]
    const [ax,az]=prev ? unit(prev,p) : unit(p,next)
    const [bx,bz]=next ? unit(p,next) : [ax,az]
    // 弯道斜接，前后两片共用完全相同的端点。
    const k=half/Math.max(.5, 1+ax*bx+az*bz)
    const dx=-(az+bz)*k, dz=(ax+bx)*k
    if(prev) arc+=Math.hypot(prev[0]-p[0],prev[1]-p[1])
    edges.push([[p[0]+dx,p[1]+dz,0,arc/4],[p[0]-dx,p[1]-dz,1,arc/4]])
  }
  const quads=[]
  for(let i=1; i<edges.length; i++) {
    const q=[edges[i-1][0], edges[i][0], edges[i][1], edges[i-1][1]]
    const planes=q.map((a,j)=>{
      const [tx,tz]=unit(a,q[(j+1)%4])
      return [tz,-tx,tx*a[1]-tz*a[0]]
    })
    quads.push({
      q,planes,
      x0:Math.min(...q.map(p=>p[0])), x1:Math.max(...q.map(p=>p[0])),
      z0:Math.min(...q.map(p=>p[1])), z1:Math.max(...q.map(p=>p[1])),
    })
  }
  return quads
}

// 主路口里已有南北方向的直行连接。平行辅道上的短接头仍归原有路网，不能把
// 每个并线点都当成穿过整条步道的匝道。两端都在不同主轴上的才是掉头通道。
export function buildTurns(roads, roadZ, junctionAt, start, end) {
  const links=[], cells=new Map()
  const match = ([x,z]) => {
    if(x<start || x>end) return 0
    if(Math.abs(z-roadZ(x,-1)) < .05) return -1
    if(Math.abs(z-roadZ(x, 1)) < .05) return 1
    return 0
  }
  for(const r of roads) {
    if(r.t!=='primary' || r.w!==14 || r.p.length<2) continue
    let p=r.p.map(([x,z])=>[x/5,z/5])
    const from=match(p[0]), to=match(p.at(-1))
    if(from===to) continue
    const median=Boolean(from && to), d=from||to
    if(!from) p.reverse()
    if(!median && junctionAt(p[0][0],-.5)) continue
    const lateral=([x,z])=>d*(z-roadZ(x,d))
    if(!median && lateral(p.at(-1))<3) continue
    if(median) {
      p=cutEnd(p, q=>-lateral(q),1.05)
      p=cutEnd(p.reverse(), ([x,z])=>d*(z-roadZ(x,-d)),1.05).reverse()
    } else {
      p=cutEnd(p, lateral,1.05)
      // 到达外侧人行道的边缘就接回普通街道路网。
      const last=p.at(-1)
      if(lateral(last)<4.25) {
        const [dx,dz]=unit(p.at(-2),last)
        p.push([last[0]+dx*6,last[1]+dz*6])
      }
      p=cutEnd(p.reverse(), q=>-lateral(q),-4.25).reverse()
      if(!from) p.reverse()
    }
    // 切口紧贴原拐点时，只保留拐点，避免斜接折回形成倒三角。
    const gap=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
    if(p.length>2 && gap(p[0],p[1])<.22) p.shift()
    if(p.length>2 && gap(p.at(-1),p.at(-2))<.22) p.pop()
    if(p.length<2) continue
    const half=median && r.n==='深南大道' ? .92 : .64
    const quads=ribbon(p,half)
    links.push({median,d,points:p,half,quads})
    for(const part of quads) {
      for(let i=Math.floor(part.x0/CELL);i<=Math.floor(part.x1/CELL);i++) {
        if(!cells.has(i)) cells.set(i,[])
        cells.get(i).push(part)
      }
    }
  }
  function contains(x,z,pad=0) {
    for(let i=Math.floor((x-pad)/CELL);i<=Math.floor((x+pad)/CELL);i++) {
      const parts=cells.get(i)
      if(!parts) continue
      outer: for(const part of parts) {
        if(x<part.x0-pad || x>part.x1+pad || z<part.z0-pad || z>part.z1+pad) continue
        for(const [a,b,c] of part.planes) if(a*x+b*z+c < -pad-EPS) continue outer
        return true
      }
    }
    return false
  }
  // 每个待裁条带都沿 x 排列。普通路段直接返回 null，沿用原网格顶点和索引。
  function carve(x0,x1,s0,e0,s1,e1,u,v) {
    const minZ=Math.min(s0,s1), maxZ=Math.max(e0,e1)
    let fragments=null
    for(let i=Math.floor(x0/CELL);i<=Math.floor(x1/CELL);i++) {
      const parts=cells.get(i)
      if(!parts) continue
      for(const part of parts) {
        if(x1<=part.x0 || x0>=part.x1 || maxZ<=part.z0 || minZ>=part.z1) continue
        if(i>Math.floor(x0/CELL) && part.x0<i*CELL) continue
        if(!fragments) fragments=[[[x0,s0,0,x0/v],[x0,e0,u,x0/v],[x1,e1,u,x1/v],[x1,s1,0,x1/v]]]
        fragments=fragments.flatMap(poly=>subtract(poly,part.planes))
        if(!fragments.length) return fragments
      }
    }
    return fragments
  }
  return {links,contains,carve}
}

// 对每条裁切线保留外侧凸区，内侧交给下一条线。插值 UV，纹理在路口处连续。
function subtract(poly,planes) {
  const pieces=[]
  let rest=poly
  for(const [a,b,c] of planes) {
    const inside=[], outside=[]
    let p=rest.at(-1), dp=a*p[0]+b*p[1]+c
    for(const q of rest) {
      const dq=a*q[0]+b*q[1]+c
      if((dp>EPS && dq < -EPS) || (dp < -EPS && dq>EPS)) {
        const r=lerp(p,q,dp/(dp-dq))
        inside.push(r)
        outside.push(r)
      }
      if(dq>=-EPS) inside.push(q)
      if(dq<= EPS) outside.push(q)
      p=q
      dp=dq
    }
    if(inside.length<3) return [poly]
    if(outside.length>=3) pieces.push(outside)
    rest=inside
  }
  return pieces
}
