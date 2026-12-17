import { BASE_WALKS, PAVED_WALKS, S, CURB_W, SIDEWALK_W, offsetPolyline } from '../streetData.js'
import { paintedCrossings, boundsOf } from './crossingLayout.js'
import { streetSignals, streetCrossings } from '../avenue/signalLayout.js'
import { channelIslands, roadFootprint, surfaceIndex, interval, unionRanges, cross } from './roadFootprint.js'
import { at, scanEdges } from './asphaltUnion.js'
import { trimGuides } from './tactileGuides.js'
import { gapFill } from './curbGaps.js'

// 沿道路一侧的外露边生成路缘。内部的接缝、被相邻步道包住的路缘均不保留。
// 如果沥青穿过一条步道，就以沥青切口作为这段步道的新路缘。旧轮廓 cover 只遮挡立面。
function fronts(walk,roads,candidates,cover){
  const visible=new Map()
  function ranges(index,a,b){
    const hits=[]
    for(const p of index.nearby(a,b)){
      const r=interval(a,b,p)
      if(r)hits.push(r)
    }
    return unionRanges(hits)
  }
  function cut(a,b,asphalt,plain){
    const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)
    if(len<.01)return
    const nx=-dz/len,nz=dx/len // 指向铺装
    const point=(t,d=0)=>!d&&t===0?a:!d&&t===1?b:[a[0]+dx*t+nx*d,a[1]+dz*t+nz*d]
    const d=asphalt ? .0002 : -.0002
    const p=point(0,d),q=point(1,d)
    const blocks=ranges(roads,p,q),overlap=ranges(walk,p,q)
    function keep(u,v){
      if((v-u)*len<.01)return
      const start=point(u),end=point(v)
      const key=p=>p.map(t=>Math.round(t*1000)).join()
      const from=key(start),to=key(end)
      visible.set(from+';'+to,{start,end,from,to,nx,nz,asphalt,plain})
    }
    if(!asphalt)blocks.push(...overlap,...ranges(cover,p,q))
    for(let [u,v] of asphalt?overlap:[[0,1]]){
      for(const [l,h] of unionRanges(blocks)){
        if(l>=v)break
        if(l>u)keep(u,l)
        u=Math.max(h,u)
      }
      keep(u,v)
    }
  }
  for(const c of candidates)cut(c[0],c[1],false,c.plain)
  for(const p of roads.faces){
    // 只考察路带的两条纵向边，忽略切片接头与内部三角形对角线。
    cut(p[0],p[1],true)
  }
  return [...visible.values()]
}

// 相邻边共用偏移线交点，弯道仍保持与路缘等距。极短反折处限制尖角。
const JOIN=.003
function inset(front){
  // 同一路缘被步道边、沥青边分别切断时，共用的折点会差几毫米。按取整键
  // 精确匹配会在取整边界两侧漏掉接头，两段盲道各自越过交点互相穿插。
  const grid=new Map(),cell=JOIN*2
  const slot=(x,z)=>Math.floor(x/cell)*4194304+Math.floor(z/cell)
  for(const s of front){
    const k=slot(...s.start)
    if(!grid.has(k))grid.set(k,[])
    grid.get(k).push(s)
  }
  function next(a){
    let b,best=JOIN
    const [x,z]=a.end
    for(const i of [-1,0,1])for(const j of [-1,0,1]){
      for(const s of grid.get(slot(x+i*cell,z+j*cell))??[]){
        const d=Math.hypot(s.start[0]-x,s.start[1]-z)
        if(s!==a&&d<best){best=d;b=s}
      }
    }
    return b
  }
  for(const a of front){
    const b=next(a)
    if(!b)continue
    const k=1+a.nx*b.nx+a.nz*b.nz
    if(k<.5)continue
    const n=[(a.nx+b.nx)/k,(a.nz+b.nz)/k]
    a.last=b.first=n
  }
  const strips=[]
  for(const {start,end,nx,nz,plain,first=[nx,nz],last=[nx,nz]} of front){
    const offset=(p,n,d)=>[p[0]+d*n[0],p[1]+d*n[1]]
    const path=d=>[offset(start,first,d),offset(end,last,d)]
    const [a,b]=path(.8)
    strips.push({outer:[start,end],inner:path(CURB_W),
      guide:!plain&&(b[0]-a[0])*nz-(b[1]-a[1])*nx>.04?[path(.76),path(.84)]:null,
      nx,nz})
  }
  return strips
}

// 对每个扫描区间分别维护铺面、车道、路缘和盲道的覆盖数。按优先级只输出
// 一种面，盲道和地砖直接镶拼，不靠深度偏移抢占同一像素。
function partition(walk,roads,strips,extra){
  const edges=new Map()
  function edge(a,b,layer,owner){
    if(a[0]===b[0])return
    const sign=a[0]<b[0]?-1:1
    const [p,q]=sign>0?[b,a]:[a,b]
    const id=(owner?.id??layer)+','+p.join()+','+q.join()
    const prev=edges.get(id)
    if(!prev)edges.set(id,{lo:p[0],hi:q[0],z0:p[1],z1:q[1],sign,layer,owner})
    else if(!(prev.sign+=sign))edges.delete(id)
  }
  function face(p,layer,owner){
    for(let i=0;i<p.length;i++)edge(p[i],p[(i+1)%p.length],layer,owner)
  }
  function band([a,b],[c,d],layer,owner){
    if(cross(c,d,a)<0)face([c,d,a],layer,owner)
    if(cross(a,d,b)<0)face([a,d,b],layer,owner)
  }
  // 补面按整段轮廓入扫描，少切几列。
  for(const p of walk.faces)if(!p.gap)face(p,0)
  for(const p of extra)face(p,0)
  for(const p of roads.faces)face(p,1)
  // 已设信号灯的路口以 16 单位方框标记（第 4 层）。框内车道露出沥青，
  // 只保留渠化岛，路灯和树另由 streetLayout 按同一方框剔除。
  const controlled=new Set(streetSignals.map(p=>p.index))
  for(const index of controlled){
    const {x,z}=streetCrossings[index],d=16
    face([[x-d,z-d],[x-d,z+d],[x+d,z+d],[x+d,z-d]],4)
  }
  for(const row of paintedCrossings())if(row.open||!controlled.has(row.index))face(boundsOf(row),5)
  const lanes=surfaceIndex(),seen=new Set()
  for(const island of channelIslands()){
    face(island,6)
    const lo=[0,1].map(i=>Math.min(...island.map(p=>p[i])))
    const hi=[0,1].map(i=>Math.max(...island.map(p=>p[i])))
    for(const p of roads.nearby(lo,hi)){
      if(seen.has(p))continue
      seen.add(p)
      const r=p.road
      if(r?.w!==14*S||r.raised){face(p,7);continue}
      if(seen.has(r))continue
      seen.add(r)
      lanes.band(offsetPolyline(r.pts,r.w/4),offsetPolyline(r.pts,-r.w/4))
    }
  }
  for(const p of lanes.faces)face(p,7)
  let id=8
  for(const s of strips){
    s.id=id++
    band(s.outer,s.inner,2)
    for(const g of s.pieces??[]){
      g.id=id++
      band(...g.guide,3,g)
    }
  }
  const cells=[],count=[0,0,0,0,0,0,0,0]
  scanEdges([...edges.values()].sort((a,b)=>a.lo-b.lo),(active,a,b)=>{
    let kind=null,top,guide
    const guides=new Set()
    let run=[],extend=true
    for(let j=0;j<active.length;j++){
      let e=active[j]
      do{
        const f=active[j]
        if(f.layer<e.layer)e=f
        count[f.layer]+=f.sign
        if(f.owner){
          if(f.sign>0)guides.add(f.owner)
          else guides.delete(f.owner)
          guide=guides.values().next().value
        }
        if(j+1>=active.length||active[j+1].z-e.z>1e-8)break
        j++
      }while(true)
      const open=!count[0]||count[5]||count[1]
      const island=count[6]&&!count[7]&&!count[5]
      const next=island?'stone':open?null:count[1]?'stone':count[2]?'curb':count[3]?guide:'stone'
      if(kind===next&&(!run.length||next))continue
      if(kind&&e.z>top.z){
        const prev=top.cell
        if(prev?.bottom!==e||Math.fround(prev.b)!==Math.fround(a)||prev.kind!==kind)extend=false
        run.push({top,bottom:e,kind})
      }
      // 同一断面共用切点，避免浮点取整后分段边界穿过邻接的长边。
      // 临近的两条边即使隔着窄缝也要共用列切点。否则长边跳过
      // 短边的折点，Float32 取整会在收尖处交叉（远端一格约 0.6 mm）。
      const other=active[j+1]
      if(!next&&run.length&&(!other||other.z-e.z>.00025)){
        if(extend&&run[0].top.cell.size===run.length){
          for(const r of run)r.top.cell.b=b
        }else{
          for(const r of run){
            r.a=a;r.b=b;r.size=run.length
            cells.push(r.top.cell=r)
          }
        }
        run=[]
        extend=true
      }
      kind=next
      top=e
    }
  })
  const result={stone:[],curb:[],guide:[],strips}
  for(const {a,b,top,bottom,kind} of cells){
    const vertex=(e,x)=>[Math.fround(x),Math.fround(at(e,x))]
    const tl=vertex(top,a),bl=vertex(bottom,a),tr=vertex(top,b),br=vertex(bottom,b)
    let material=kind
    // 盲道按整块铺，路缘切开的残砖用普通石材收边。保留 1 cm 安全余量，
    // 避免几百米长的斜切边转成世界坐标 Float32 后再穿回车道。
    if(typeof kind!=='string'){
      const points=[tl,bl,br,tr]
      const lo=[tl[0]-.002,Math.min(tl[1],tr[1])-.002]
      const hi=[tr[0]+.002,Math.max(bl[1],br[1])+.002]
      for(const p of roads.nearby(lo,hi)){
        if(points.some((a,i)=>interval(a,points[(i+1)%4],p,.002))){
          material='stone'
          break
        }
      }
    }
    const bucket=result[typeof material==='string'?material:'guide']
    if(tl[1]<bl[1]||tr[1]<br[1])bucket.push({p:[tl,bl,br,tr],kind:material})
  }
  return result
}

const cache=new WeakMap()
export function pavingLayout(walks=PAVED_WALKS){
  if(cache.has(walks))return cache.get(walks)
  const walk=surfaceIndex(),near=new Set(),candidates=[]
  // 步道两头的端面露在地面上时也立路缘，不再露出一块悬空的薄板。
  const cap=(a,b)=>Object.assign([a,b],{plain:true})
  for(const {pts,side} of walks){
    const a=offsetPolyline(pts,SIDEWALK_W/2),b=offsetPolyline(pts,-SIDEWALK_W/2)
    walk.band(a,b)
    for(let i=1;i<pts.length;i++)candidates.push(side===1?[b[i-1],b[i]]:[a[i],a[i-1]])
    candidates.push(cap(a[0],b[0]),cap(b.at(-1),a.at(-1)))
  }
  const roads=roadFootprint()
  const mask={faces:near,nearby:roads.nearby}
  function collect(from){
    for(let i=from;i<walk.faces.length;i++){
      const p=walk.faces[i]
      for(const q of roads.nearby([p.left,p.lo],[p.right,p.hi]))near.add(q)
    }
  }
  collect(0)
  // 原分片 walk 从道路中心线一次偏移，地砖从步道中心再偏移。
  // 弯道内外缘及截短的端部会有差异。只并入轮廓，不再生成第二层面或盲道。
  const base=surfaceIndex()
  if(walks===PAVED_WALKS)for(const {pts,off} of BASE_WALKS){
    const edge=d=>offsetPolyline(pts,off+d*SIDEWALK_W/2)
    base.band(edge(1),edge(-1))
  }
  let front=fronts(walk,mask,candidates,base)
  // 立面对着另一块铺面的窄缝补成铺面，补面的外露边只立路缘、不铺盲道。
  // 选在路外空地上的路角灯杆，基座仍落在地面。
  const poles=streetSignals.filter(p=>p.cornerOnly).map(p=>[p.x,p.z])
  const fill=gapFill(front.filter(f=>!f.asphalt),[roads,walk,base],poles)
  if(fill.faces.length){
    const from=walk.faces.length
    for(const [a,b,c] of fill.faces)walk.triangle(a,b,c)
    for(let i=from;i<walk.faces.length;i++)walk.faces[i].gap=true
    collect(from)
    front=fronts(walk,mask,[...candidates,...fill.edges],base)
  }
  const strips=inset(front)
  const primary=walk.faces.length
  for(const p of base.faces)walk.triangle(...p)
  collect(primary)
  trimGuides(strips,walk)
  const result=partition(walk,mask,strips,fill.outlines)
  cache.set(walks,result)
  return result
}
