import osm from '../../sz/futian-osm.json' with { type:'json' }
import { S } from '../streetData.js'
import { cross, interval } from './roadFootprint.js'

// 步道外缘到沥青留一条 1.1～1.2 u 的低一级退让带。路缘立面对着的若不是沥青、而是
// 另一块铺面（弯角处两条步道斜着碰头、步道被路面切剩的小角），中间露出的街石会收成
// 楔形窄缝，立面就像铺面中间立起的一块薄板。这类缝补成铺面，立面随之合拢。
// 对着沥青的退让带是设计宽度，不动。
// 缝窄于 SLIT 才算窄缝；从窄缝往两边延伸，缝宽一直不到 GAP_WALK 的部分一起补，
// 补到接近标准宽度处收口。只贴着沥青边多出一条细边的退让带不动。
export const SLIT=1
export const GAP_WALK=1.25
// 同一道立面上两处补面相距不到这个长度时，中间那截退让带一并补齐，不留坑。
export const POCKET=2.5
// 手工选在路外空地上的灯杆，离基座不到 KEEP 的那整条窄缝照旧留作地面，
// 免得在补面上挖出一个杆坑、把盲道引到坑边。
export const KEEP=.35
const FAR=1.5,SLACK=.05,STEP=.1,OVER=.03,LIFT=.002,TOL=.01,JUMP=.1,CHUNK=20,JOIN=.003,INSET=.004

// 公园和水面不补，缝量到它们的轮廓为止。
let soft
function softGround(){
  if(soft)return soft
  const grid=new Map(),C=12
  const slot=(i,j)=>i*4096+j
  for(const {p} of [...osm.parks,...osm.water]){
    const pts=p.map(([x,z])=>[x*S,z*S])
    const box=[Infinity,Infinity,-Infinity,-Infinity]
    for(const [x,z] of pts){
      box[0]=Math.min(box[0],x);box[1]=Math.min(box[1],z)
      box[2]=Math.max(box[2],x);box[3]=Math.max(box[3],z)
    }
    const poly={pts,box}
    for(let i=Math.floor(box[0]/C);i<=Math.floor(box[2]/C);i++)
      for(let j=Math.floor(box[1]/C);j<=Math.floor(box[3]/C);j++){
        if(!grid.has(slot(i,j)))grid.set(slot(i,j),[])
        grid.get(slot(i,j)).push(poly)
      }
  }
  function nearby(lo,hi){
    const out=new Set()
    for(let i=Math.floor(lo[0]/C);i<=Math.floor(hi[0]/C);i++)
      for(let j=Math.floor(lo[1]/C);j<=Math.floor(hi[1]/C);j++)for(const poly of grid.get(slot(i,j))??[]){
        const {box}=poly
        if(box[0]<=hi[0]&&box[2]>=lo[0]&&box[1]<=hi[1]&&box[3]>=lo[1])out.add(poly)
      }
    return out
  }
  return soft={nearby}
}

// 射线 a→b 进入公园或水面的最早参数，起点已在里面时为 0。
function enter(polys,a,b){
  let best=1
  for(const {pts} of polys){
    let inside=false
    for(let k=0,m=pts.length-1;k<pts.length;m=k++){
      const u=pts[m],v=pts[k]
      if((u[1]>a[1])!==(v[1]>a[1])&&a[0]<u[0]+(a[1]-u[1])*(v[0]-u[0])/(v[1]-u[1]))inside=!inside
      const d=cross(a,b,u),e=cross(a,b,v)
      if(d>0===e>0)continue
      const f=cross(u,v,a),g=cross(u,v,b)
      if(f>0===g>0)continue
      best=Math.min(best,f/(f-g))
    }
    if(inside)return 0
  }
  return best
}

// 点 q 到线段 a→b 不足 KEEP。
function touches(q,a,b){
  const dx=b[0]-a[0],dz=b[1]-a[1]
  const t=Math.max(0,Math.min(1,((q[0]-a[0])*dx+(q[1]-a[1])*dz)/(dx*dx+dz*dz||1)))
  return Math.hypot(a[0]+t*dx-q[0],a[1]+t*dz-q[1])<KEEP
}

// 立面首尾相接成链，补坑时跨过折点量长度。
function chains(front){
  const grid=new Map(),cell=JOIN*2
  const slot=(x,z)=>Math.floor(x/cell)*4194304+Math.floor(z/cell)
  for(const s of front){
    const k=slot(...s.start)
    if(!grid.has(k))grid.set(k,[])
    grid.get(k).push(s)
  }
  const next=new Map(),prev=new Set()
  for(const a of front){
    const [x,z]=a.end
    let b,best=JOIN
    for(const i of [-1,0,1])for(const j of [-1,0,1])for(const s of grid.get(slot(x+i*cell,z+j*cell))??[]){
      const d=Math.hypot(s.start[0]-x,s.start[1]-z)
      if(s!==a&&!prev.has(s)&&d<best){best=d;b=s}
    }
    if(b){next.set(a,b);prev.add(b)}
  }
  const out=[],seen=new Set()
  for(const head of [...front.filter(s=>!prev.has(s)),...front]){
    if(seen.has(head))continue
    const chain=[]
    for(let s=head;s&&!seen.has(s);s=next.get(s)){seen.add(s);chain.push(s)}
    out.push(chain)
  }
  return out
}

// 外缘链简化：保留偏离弦线超过 TOL 的点。补面多铺 OVER，内收 TOL 仍压在对方面上。
function simplify(chain,i,j,keep){
  const a=chain[i].c,b=chain[j].c
  let worst=TOL,at=-1
  for(let k=i+1;k<j;k++){
    const d=Math.abs(cross(a,b,chain[k].c))/(Math.hypot(b[0]-a[0],b[1]-a[1])||1)
    if(d>worst){worst=d;at=k}
  }
  if(at<0)return
  keep.add(at)
  simplify(chain,i,at,keep)
  simplify(chain,at,j,keep)
}

// 沿外露立面每 0.1 u 向外量到第一块车道、铺面、公园或水面。对着铺面的窄缝，
// 以及两处窄缝之间不足 POCKET 的一截补成铺面。返回补面三角形（顺时针，供空间索引）、
// 每段补面的轮廓（供分块扫描，前沿略压进原步道，免得与原路缘共线）及轮廓外露边，
// 外露边作为只立路缘、不铺盲道的候选。poles 里的灯杆所在的窄缝不补。
export function gapFill(front,solids,poles=[]){
  const {nearby}=softGround()
  const [roads,...paved]=solids
  const faces=[],edges=[],outlines=[]
  const tri=(a,b,c)=>{
    const s=cross(a,b,c)
    if(Math.abs(s)>1e-9)faces.push(s<0?[a,b,c]:[a,c,b])
  }
  function outline(p){
    let area=0
    for(let i=0;i<p.length;i++){
      const a=p[i],b=p[(i+1)%p.length]
      area+=a[0]*b[1]-b[0]*a[1]
    }
    if(Math.abs(area)<1e-8)return
    outlines.push(area<0?p:p.slice().reverse())
    return area
  }
  function rim(p,area){
    // 候选边的法向须指向补面。
    for(let i=0;i<p.length;i++){
      const a=p[i],b=p[(i+1)%p.length]
      if(Math.hypot(b[0]-a[0],b[1]-a[1])<.005)continue
      const e=area<0?[b,a]:[a,b]
      e.plain=true
      edges.push(e)
    }
  }
  function sample(s){
    const {start,end,nx,nz}=s
    const dx=end[0]-start[0],dz=end[1]-start[1],len=Math.hypot(dx,dz)
    const n=Math.max(1,Math.ceil(len/STEP)),out=[]
    let near
    for(let k=0;k<=n;k++){
      if(k%CHUNK===0){
        // 每 20 个采样点合查一次邻近面。
        const e=Math.min(n,k+CHUNK)
        const ps=[[start[0]+dx*k/n,start[1]+dz*k/n],[start[0]+dx*e/n,start[1]+dz*e/n]]
        const xs=[...ps.map(p=>p[0]),...ps.map(p=>p[0]-nx*FAR)]
        const zs=[...ps.map(p=>p[1]),...ps.map(p=>p[1]-nz*FAR)]
        const lo=[Math.min(...xs),Math.min(...zs)],hi=[Math.max(...xs),Math.max(...zs)]
        near={roads:[...roads.nearby(lo,hi)],paved:paved.flatMap(i=>[...i.nearby(lo,hi)]),soft:[...nearby(lo,hi)]}
      }
      const p=[start[0]+dx*k/n,start[1]+dz*k/n]
      const a=[p[0]-nx*LIFT,p[1]-nz*LIFT],b=[p[0]-nx*FAR,p[1]-nz*FAR]
      const x0=Math.min(a[0],b[0]),x1=Math.max(a[0],b[0]),z0=Math.min(a[1],b[1]),z1=Math.max(a[1],b[1])
      const first=list=>{
        let t=1
        for(const f of list){
          if(f.left>x1||f.right<x0||f.lo>z1||f.hi<z0)continue
          const r=interval(a,b,f)
          if(r&&r[0]<t)t=r[0]
        }
        return t>=1?Infinity:t*(FAR-LIFT)+LIFT
      }
      const road=first(near.roads),walk=first(near.paved),ground=enter(near.soft,a,b)
      const green=ground>=1?Infinity:ground*(FAR-LIFT)+LIFT
      // 贴着沥青边、被车道盖住的铺面看上去仍是车道，不算对着铺面。
      const d=Math.min(road,walk,green)
      const kind=d===Infinity?null:d===green?'soft':walk+SLACK<road?'walk':'road'
      const blocked=d<Infinity&&poles.some(q=>touches(q,p,[p[0]-nx*(d+OVER),p[1]-nz*(d+OVER)]))
      out.push({p,nx,nz,d,kind,blocked,s:len*k/n,slit:kind==='walk'&&d<GAP_WALK})
    }
    return out
  }
  const reach=(r,d)=>[r.p[0]-r.nx*d,r.p[1]-r.nz*d]
  const depth=r=>r.d+(r.kind==='soft'?0:OVER)
  function emit(run){
    if(run.length<2)return
    // 外缘链。相邻两点缝宽突变（一根射线碰到车道角、一根越过去碰到铺面）时，
    // 短的一侧先沿射线外延到长的一侧，弦线不切进地面。公园一侧不外延。
    const chain=[{c:reach(run[0],depth(run[0])),r:run[0]}]
    for(let i=1;i<run.length;i++){
      const a=run[i-1],b=run[i]
      if(Math.abs(a.d-b.d)>JUMP){
        const short=a.d<b.d?a:b,long=short===a?b:a
        // 外延点挂在短边射线上，排在 a、b 之间，轮廓沿立面方向不回折。
        if(short.kind!=='soft')chain.push({c:reach(short,depth(long)),r:short,step:true})
      }
      chain.push({c:reach(b,depth(b)),r:b})
    }
    const keep=new Set([0,chain.length-1])
    for(let k=0;k<chain.length;k++)if(chain[k].step||chain[k+1]?.step)keep.add(k)
    const at=[...keep].sort((a,b)=>a-b)
    for(let k=1;k<at.length;k++)simplify(chain,at[k-1],at[k],keep)
    const kept=[...keep].sort((a,b)=>a-b).map(k=>chain[k])
    for(let k=1;k<kept.length;k++){
      const a=kept[k-1],b=kept[k]
      if(a.r===b.r)continue
      tri(a.r.p,b.r.p,b.c)
      tri(a.r.p,b.c,a.c)
    }
    const first=run[0],last=run.at(-1)
    const lift=(r,d)=>[r.p[0]+r.nx*d,r.p[1]+r.nz*d]
    const ring=[first.p,last.p,...kept.map(k=>k.c).reverse()]
    const area=outline([lift(first,INSET),lift(last,INSET),...kept.map(k=>k.c).reverse()])
    if(area)rim(ring,area)
  }
  for(const chain of chains(front)){
    const rows=chain.map(sample)
    // 两处补面之间不足 POCKET、且整段都碰得到车道或铺面的，一并补上。
    const flat=[]
    let base=0
    for(const row of rows){
      for(const r of row){r.at=base+r.s;flat.push(r)}
      base+=row.at(-1).s
    }
    // 灯杆所在的整条窄缝不补。
    for(let i=0,j;i<flat.length;i=j+1){
      j=i
      if(!flat[i].slit)continue
      while(j+1<flat.length&&flat[j+1].slit)j++
      if(flat.slice(i,j+1).some(r=>r.blocked))for(let k=i;k<=j;k++)flat[k].blocked=true
    }
    for(const r of flat){
      r.wide=r.slit&&!r.blocked
      r.fill=r.wide&&r.d<SLIT
    }
    for(let i=1;i<flat.length;i++)if(flat[i-1].fill&&flat[i].wide)flat[i].fill=true
    for(let i=flat.length-2;i>=0;i--)if(flat[i+1].fill&&flat[i].wide)flat[i].fill=true
    let last=-1
    for(let i=0;i<flat.length;i++){
      if(!flat[i].fill)continue
      if(last>=0&&i>last+1&&flat[i].at-flat[last].at<=POCKET&&
        flat.slice(last+1,i).every(r=>!r.blocked&&(r.kind==='road'||r.kind==='walk')))
        for(let k=last+1;k<i;k++)flat[k].fill=true
      last=i
    }
    rows.forEach((row,i)=>{
      let run=[]
      for(const r of row){
        if(r.fill){run.push(r);continue}
        emit(run);run=[]
      }
      emit(run)
      // 折点两侧的射线张开成扇形，补上中间的三角。
      const a=row.at(-1),b=rows[i+1]?.[0]
      if(a?.fill&&b?.fill){
        const fan=[a.p,reach(a,depth(a)),reach(b,depth(b))]
        tri(...fan)
        const area=outline(fan)
        if(area)rim(fan,area)
      }
    })
  }
  return {faces,edges,outlines}
}
