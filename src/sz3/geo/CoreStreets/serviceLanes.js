import {dropLanes, HALF, medianZ, ROAD, SERVICE, WALK} from './layout.js'

// 距南幅外缘的横距，非沿接驳轴线的里程。五个口的两侧边斜率不同。
// 最靠近主路的第二个完整断面内缘仍有 1.35m，横道均在平台上。
const rise=1.25
const offset=([x,z])=>z-medianZ(x)-HALF
const height=d=>ROAD+(SERVICE-ROAD)*Math.max(0,Math.min(1,d/rise))
export const serviceHeight=(x,z)=>height(offset([x,z]))

// 只在接入口的直线段上裁切，位置和纹理坐标用同一个交点参数。
function cut(a,b,d) {
  const t=(d-offset(a))/(offset(b)-offset(a))
  return a.map((v,i)=>v+(b[i]-v)*t)
}

function mouth(rim,step) {
  const start=step===1?0:rim.length-1
  if(offset(rim[start](0))>=0)return []
  // 按 x 从小到大绕开坡道，保留坡内的原始折点。
  function side(s) {
    const p=rim[start](s), q=rim[start+step](s)
    const path=[cut(p,q,0)]
    let a=p,b=q,i=start+step
    while(offset(b)<rise){
      path.push(b)
      a=b
      i+=step
      b=rim[i](s)
    }
    path.push(cut(a,b,rise))
    function at(d){
      if(d<=0)return cut(p,q,d)[0]
      const j=path.findIndex(v=>offset(v)>=d)
      return cut(path[j-1],path[j],d)[0]
    }
    return {path,at}
  }
  const left=side(step), right=side(-step)
  const notch=[...left.path,...right.path.slice().reverse()]
  return [{
    notch,
    paint:[left.at(12.53-HALF),right.at(12.53-HALF)],
    // 排水沟至路缘背沿的包络，避免石条或篦子伸进斜口。
    curb:[Math.min(left.at(-.28),left.at(.3)),Math.max(right.at(-.28),right.at(.3))],
  }]
}

export const serviceMouths=dropLanes.flatMap(({rim})=>[...mouth(rim,1),...mouth(rim,-1)])

export function insetWalk({points,a,b}) {
  const front=[]
  let i=0
  for(const {notch} of serviceMouths){
    if(notch[0][0]<a || notch.at(-1)[0]>b)continue
    while(points[i][0]<notch[0][0])front.push(points[i++])
    front.push(...notch)
    while(points[i][0]<=notch.at(-1)[0])i++
  }
  return front.concat(points.slice(i))
}

function clip(poly,d,sign){
  const out=[]
  let a=poly.at(-1)
  for(const b of poly){
    const u=sign*(offset(a)-d),v=sign*(offset(b)-d)
    if(u*v<0)out.push(cut(a,b,d))
    if(v>=0)out.push(b)
    a=b
  }
  return out
}

// 原四边形跨过坡脚或坡顶时才拆三角面。主路以内不再叠画沥青。
function surface(batch,poly,tint,lift=0){
  const point=([x,z])=>[x,SERVICE+lift,z]
  if(poly.every(p=>offset(p)>=rise)){
    const [a,,c]=poly
    batch.quad(...poly.map(point),tint,[a[2],a[3],c[2],c[3]])
    return
  }
  const outside=clip(poly,0,1)
  for(const sign of [-1,1]){
    const ring=clip(outside,rise,sign)
    for(let i=2;i<ring.length;i++){
      const tri=[ring[0],ring[i-1],ring[i]]
      batch.triangle(...tri.map(([x,z])=>[x,serviceHeight(x,z)+lift,z]),tint)
      const base=batch.uv.length-6
      tri.forEach((p,j)=>{
        batch.uv[base+2*j]=p[2]
        batch.uv[base+2*j+1]=p[3]
      })
    }
  }
}

// 坡脚处与主路共边。坡侧在低于步道时露出石材，高于步道时封住沥青断面。
// 立面留在常驻双面批次，远处关闭细节也不露底。
function flank(mark,a,b){
  if(offset(a)>offset(b)) [a,b]=[b,a]
  if(offset(b)<=0)return
  if(offset(a)<0)a=cut(a,b,0)
  const wall=(p,q,h,k,tint)=>mark.quad([p[0],ROAD,p[1]],[q[0],ROAD,q[1]],
    [q[0],k,q[1]],[p[0],h,p[1]],tint)
  if(offset(a)>=rise)return wall(a,b,SERVICE,SERVICE,'#565958')
  const level=rise*(WALK-ROAD)/(SERVICE-ROAD)
  for(const d of [level,rise]){
    if(offset(a)>=d || offset(b)<=d)continue
    const c=cut(a,b,d)
    wall(a,c,Math.max(WALK,height(offset(a))),height(d),d===level?'#88867e':'#565958')
    a=c
  }
  wall(a,b,Math.max(WALK,height(offset(a))),Math.max(WALK,height(offset(b))),
    offset(b)<=level?'#88867e':'#565958')
}

export function serviceStrip(road,mark,{path,rim},i,white){
  const a=rim[i-1], b=rim[i], u=path[i-1][0], v=path[i][0]
  const panel=(l,r)=>[
    [...a(l),.25,u/12],[...a(r),.75,u/12],[...b(r),.75,v/12],[...b(l),.25,v/12],
  ]
  surface(road,panel(-1,1),'#e9e8e6')
  for(const s of [-1,1])flank(mark,a(s),b(s))
  if(offset(path[i-1])<2 || offset(path[i])<2)return
  surface(mark,panel(-.94,-.89),white,.012)
  surface(mark,panel(.89,.94),white,.012)
}
