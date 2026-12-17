// 仅供分片烘焙和缺片后备渲染。米制 OSM 旧路带有两条相反方向的折线，
// 但宽度包含重叠部分。交给道路生成器一条共用中轴，原始数据保持不变。
const ground = r => !(r.tunnel || r.bridge || r.layer)
const eligible = r => ground(r) && r.n && !r.oneway && !r.lanes &&
  !r.n.endsWith('辅路') && r.n!=='深南大道' && !r.n.includes('立交') &&
  (r.t==='primary' && r.w===28 || r.t==='secondary' && r.w===20)

function longAxis(rows) {
  const lo=[Infinity,Infinity],hi=[-Infinity,-Infinity]
  for(const r of rows)for(const p of r.p)for(let i=0;i<2;i++){
    lo[i]=Math.min(lo[i],p[i])
    hi[i]=Math.max(hi[i],p[i])
  }
  return hi[1]-lo[1]>hi[0]-lo[0]?1:0
}

function spans(rows,axis) {
  const knots=new Set(),edges=[]
  for(const r of rows)for(let i=1;i<r.p.length;i++){
    const a=r.p[i-1],b=r.p[i],u=a[axis],v=b[axis]
    if(u===v)continue
    const slope=(b[1-axis]-a[1-axis])/(v-u)
    edges.push({r,i,u,v,slope,at:t=>a[1-axis]+slope*(t-u)})
    knots.add(u)
    knots.add(v)
  }
  const ts=[...knots].sort((a,b)=>a-b),runs=[]
  // 在开区间内配对，折点恰好重合时不会把相邻两段算成两幅。
  // 对第三条分岔、同向支路、分离的独立路面或急转弯不猜测中心线。
  for(let i=1;i<ts.length;i++){
    const a=ts[i-1],b=ts[i],mid=(a+b)/2
    let pos,neg,branch=false
    for(const e of edges){
      if(e.u<mid && mid<e.v){if(pos)branch=true;pos=e}
      if(e.u>mid && mid>e.v){if(neg)branch=true;neg=e}
    }
    if(branch||!pos||!neg)continue
    const tilt=Math.hypot(1,(pos.slope+neg.slope)/2)
    const width=pos.r.w
    if(Math.max(Math.abs(pos.slope),Math.abs(neg.slope))>1.1 ||
       Math.abs(Math.atan(pos.slope)-Math.atan(neg.slope))>.26)continue
    function section(t){
      const p=pos.at(t),n=neg.at(t)
      const gap=(p-n)*(axis?-1:1)/tilt
      if(gap<4.5||gap>width-.1)return
      return {t,c:(p+n)/2,gap}
    }
    const start=section(a),end=section(b)
    if(!start||!end)continue
    let run=runs.at(-1)
    const last=run?.at(-1)
    if(!last||last.end.t!==a||Math.abs(last.end.c-start.c)>.05){
      run=[]
      runs.push(run)
    }
    run.push({pos,neg,start,end})
  }
  // 短暂靠近的两条同名路可能只是匝道，不能凭这段投影接成路中线。
  return runs.filter(run=>run.at(-1).end.t-run[0].start.t>=75)
}

// 只在两幅路都与另一条路有同一个已知街口时中断。单边丁字路口
// （例如福川路接入益田路）不能截断整条主路；投影相交也不算地面相接。
function crossingNodes(roads) {
  const nodes=new Map()
  for(const r of roads){
    if(!ground(r)||!r.n||r.w<6)continue
    for(const p of r.p){
      const key=p.join()
      if(!nodes.has(key))nodes.set(key,[])
      nodes.get(key).push(r)
    }
  }
  return nodes
}

function crossings(rows,axis,nodes) {
  const spans=new Map(),out=[]
  for(const r of rows){
    const side=r.p[0][axis]<r.p.at(-1)[axis]?1:2
    for(const p of r.p)for(const other of nodes.get(p.join())||[]){
      if(other.n===r.n)continue
      if(!spans.has(other.n))spans.set(other.n,[])
      const half=other.w/2+1.5
      spans.get(other.n).push({lo:p[axis]-half,hi:p[axis]+half,side})
    }
  }
  for(const list of spans.values()){
    let active
    for(const entry of list.sort((a,b)=>a.lo-b.lo)){
      if(!active||active.hi<entry.lo){
        if(active?.side===3)out.push([active.lo,active.hi])
        active=entry
      }else{
        active.hi=Math.max(active.hi,entry.hi)
        active.side|=entry.side
      }
    }
    if(active?.side===3)out.push([active.lo,active.hi])
  }
  return out
}

export function pairedRoads(roads) {
  const groups=new Map(),pairs=[],coverage=new Map()
  for(const r of roads){
    if(!eligible(r)||r.p.length<2)continue
    const key=r.n+','+r.w
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(r)
  }
  const nodes=crossingNodes(roads)
  for(const rows of groups.values()){
    const axis=longAxis(rows),runs=spans(rows,axis)
    if(!runs.length)continue
    const {n:name,w:width}=rows[0]
    pairs.push({name,width,axis,runs,gaps:crossings(rows,axis,nodes)})
    // 只裁有对应新中线的原始线段，不能在同名的其他分支套用坐标窗。
    for(const run of runs)for(const {pos,neg,start,end} of run)for(const {r,i} of [pos,neg]){
      if(!coverage.has(r))coverage.set(r,{axis,segments:new Map()})
      const {segments}=coverage.get(r)
      if(!segments.has(i))segments.set(i,[])
      const windows=segments.get(i)
      if(windows.at(-1)?.[1]===start.t)windows.at(-1)[1]=end.t
      else windows.push([start.t,end.t])
    }
  }
  return {pairs,coverage}
}
