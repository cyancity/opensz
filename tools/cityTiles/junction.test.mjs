import test from 'node:test'
import assert from 'node:assert/strict'
import {streetFloorAt} from '../../src/sz3/geo/streetFloor.js'
import {Y} from '../../src/sz3/geo/surfaceLevels.js'
import {cityGeometry} from './geometry.mjs'
import {pavingBlocks} from '../../src/sz3/geo/sidewalkMesh.js'
import {roadFootprint,surfaceIndex,cross,channelIslands,interval} from '../../src/sz3/geo/roadFootprint.js'
import {pavingLayout} from '../../src/sz3/geo/pavingLayout.js'
import {overlapArea,bandQuad,GUIDE_EPS} from '../../src/sz3/geo/tactileGuides.js'
import {streetSignals,streetCrossings} from '../../src/sz3/avenue/signalLayout.js'
import {streetFurniture} from '../../src/sz3/collision/streetLayout.js'
import {paintedCrossings,boundsOf,box} from '../../src/sz3/geo/crossingLayout.js'
import {streetBars} from '../../src/sz3/avenue/streetBars.js'
import {PAVED_WALKS,SIDEWALK_W,offsetPolyline} from '../../src/sz3/streetData.js'

// 分离轴判定，边或单个顶点相接不算重叠。
const separate=(a,b)=>a.some((p,i)=>b.every(q=>cross(p,a[(i+1)%a.length],q)>=0))
const overlap=(a,b)=>!separate(a,b)&&!separate(b,a)

test('全城实绘地砖、嵌入的盲道及路缘顶面同层无重复，盲道全宽避让车行道',t=>{
  const roads=roadFootprint()
  let pairs=0,inside=0,guide=0,total=0
  const blocks=pavingBlocks()
  for(const layer of ['paving','edge']){
    const grid=surfaceIndex()
    for(const block of blocks){
      const g=block[layer],{position:v}=g.attributes
      for(let i=0;i<g.index.count;i+=3){
        const p=[0,1,2].map(j=>{
          const k=g.index.getX(i+j)
          return [v.getX(k),v.getZ(k)]
        })
        if(cross(...p)===0)continue // 路缘立面
        assert.ok(cross(...p)<0)
        const lo=[0,1].map(i=>Math.min(...p.map(q=>q[i])))
        const hi=[0,1].map(i=>Math.max(...p.map(q=>q[i])))
        for(const q of grid.nearby(lo,hi))if(overlap(p,q)){
          if(++pairs<3)t.diagnostic(JSON.stringify([p,q]))
        }
        grid.triangle(...p)
        total++
        if(i>=g.groups[1]?.start){
          guide++
          for(const q of roads.nearby(lo,hi))if(overlap(p,q)){
            if(++inside<3)t.diagnostic(JSON.stringify([p,q]))
          }
        }
      }
      g.dispose()
    }
  }
  t.diagnostic(`铺面 ${total} 面，同层重叠 ${pairs} 对，盲道 ${guide} 面，与车行道相交 ${inside} 对`)
  assert.ok(total>10000&&guide>1000)
  assert.equal(pairs,0)
  assert.equal(inside,0)
})

test('全城分片黄线、导流线及虚线均不进入横道，岔路同一进口只铺一排',t=>{
  const rows=paintedCrossings()
  // 福华一路西北角保留可站立的渠化岛，转弯道和正线两侧仍可通车。
  for(const [x,z] of [[-77.7,-134],[-77.15,-134.45],[-76.55,-135]])
    assert.equal(streetFloorAt(x,z),Y.paving)
  for(const [x,z] of [[-77.44,-135.88],[-76.34,-140.2],[-73.38,-136.64]])
    assert.equal(streetFloorAt(x,z),Y.major)
  const fork=rows.filter(r=>r.index===7)
  assert.equal(fork.length,2)
  assert.ok(fork.every(r=>r.count>20&&Math.abs(r.dx)<.03))
  const grid=surfaceIndex()
  for(const row of rows){
    const [a,b,c,d]=boundsOf(row)
    grid.triangle(a,b,c)
    grid.triangle(a,c,d)
  }
  let stripes=0
  streetBars((x,y,z,yaw,w)=>{
    if(w!==.16)return
    const {dx,dz,span,count,...r}=rows.find(r=>Math.abs(yaw-r.yaw)<1e-8&&
      Math.abs((x-r.x)*r.dx+(z-r.z)*r.dz)<1e-7&&Math.hypot(x-r.x,z-r.z)<=r.span/2+1e-6)
    const n=((z-r.z)*dx-(x-r.x)*dz+span/2)*(count-1)/span
    assert.ok(Math.abs(n-Math.round(n))<1e-6)
    stripes++
  })
  assert.equal(stripes,rows.reduce((n,r)=>n+r.count,0))
  let yellow=0,dash=0
  function hits(p){
    const lo=[0,1].map(i=>Math.min(...p.map(q=>q[i])))
    const hi=[0,1].map(i=>Math.max(...p.map(q=>q[i])))
    return [...grid.nearby(lo,hi)].some(q=>overlap(p,q))
  }
  for(const tile of cityGeometry().tiles.values()){
    assert.equal(tile.buckets.walk,undefined)
    for(const {a,b,c} of tile.buckets.yellow??[]){
      const p=[a,b,c].map(([x,,z])=>[x,z])
      if(cross(...p)>0)p.reverse()
      if(hits(p))yellow++
    }
    for(const [x,,z,yaw] of tile.dash)if(hits(box(x,z,Math.sin(yaw),Math.cos(yaw),.0235,.675)))dash++
  }
  t.diagnostic(`${rows.length} 排，${stripes} 条白条，黄线/导流线相交 ${yellow}，虚线相交 ${dash}`)
  assert.ok(rows.length>200)
  assert.equal(yellow,0)
  assert.equal(dash,0)
})

const area=p=>p.reduce((s,a,i)=>{
  const b=p[(i+1)%p.length]
  return s+(a[0]*b[1]-b[0]*a[1])/2
},0)
const ccw=p=>area(p)<0?p.slice().reverse():p
const boxOf=p=>{
  const xs=p.map(q=>q[0]),zs=p.map(q=>q[1])
  return [Math.min(...xs),Math.max(...xs),Math.min(...zs),Math.max(...zs)]
}
// 粗网格只做初筛，面积由凸多边形相交精算。
function index(polys,size=3){
  const grid=new Map()
  polys.forEach((p,n)=>{
    const [x0,x1,z0,z1]=boxOf(p)
    for(let i=Math.floor(x0/size);i<=Math.floor(x1/size);i++)
      for(let j=Math.floor(z0/size);j<=Math.floor(z1/size);j++){
        const k=i*65536+j
        if(!grid.has(k))grid.set(k,[])
        grid.get(k).push(n)
      }
  })
  return p=>{
    const [x0,x1,z0,z1]=boxOf(p),hits=new Set()
    for(let i=Math.floor(x0/size);i<=Math.floor(x1/size);i++)
      for(let j=Math.floor(z0/size);j<=Math.floor(z1/size);j++)
        for(const n of grid.get(i*65536+j)??[])hits.add(n)
    return [...hits]
  }
}

test('全城盲道分段互不交叉，每块盲道都在自己那一段内，不穿进路缘、车行道、横道和渠化岛',t=>{
  const layout=pavingLayout()
  const pieces=layout.strips.flatMap(s=>s.pieces??[])
  const quads=pieces.map(g=>bandQuad(...g.guide))
  const owner=new Map(pieces.map((g,n)=>[g,quads[n]]))
  assert.ok(pieces.length>3000)

  // 盲道和盲道：路缘折点处两段共用接缝，只允许几毫米的错位，不许穿插。
  const near=index(quads)
  let crossing=0
  quads.forEach((q,n)=>{
    for(const m of near(q))if(m>n&&overlapArea(q,quads[m])>GUIDE_EPS&&++crossing<3)
      t.diagnostic(JSON.stringify([q,quads[m]]))
  })

  // 实际铺出的盲道不得越出自己的那一段，也不得压在路缘、车行道、横道和渠化岛上。
  const controlled=new Set(streetSignals.map(p=>p.index))
  const zones=[
    ...paintedCrossings().filter(r=>r.open||!controlled.has(r.index)).map(r=>ccw(boundsOf(r))),
    ...channelIslands().map(ccw),
  ]
  const curbs=layout.curb.map(c=>ccw(c.p)),roadFaces=[...roadFootprint().faces].map(ccw)
  const hitCurb=index(curbs),hitZone=index(zones),hitRoad=index(roadFaces)
  let stray=0,onCurb=0,onZone=0,onRoad=0
  for(const cell of layout.guide){
    const p=ccw(cell.p),size=area(p)
    if(size-overlapArea(p,owner.get(cell.kind))>Math.max(2e-4,size*.05))stray++
    for(const n of hitCurb(p))if(overlapArea(p,curbs[n])>1e-6)onCurb++
    for(const n of hitZone(p))if(overlapArea(p,zones[n])>1e-6)onZone++
    for(const n of hitRoad(p))if(overlapArea(p,roadFaces[n])>1e-6)onRoad++
  }
  t.diagnostic(`盲道 ${pieces.length} 段、${layout.guide.length} 块；段间交叉 ${crossing}，越段 ${stray}，压路缘 ${onCurb}，压横道/岛 ${onZone}，压车道 ${onRoad}`)
  assert.equal(crossing,0)
  assert.equal(stray,0)
  assert.equal(onCurb,0)
  assert.equal(onZone,0)
  assert.equal(onRoad,0)
})

test('折点两侧的路缘即使端点差几毫米也接成一条盲道，岔路口东侧弯角不再出现十字穿插',()=>{
  // 两段路缘在 (-66.870,-136.374) 相接，端点相差 0.2 毫米，取整键曾把它们判成两条。
  const layout=pavingLayout()
  const joined=layout.strips.filter(s=>[s.outer[0],s.outer[1]].some(([x,z])=>Math.hypot(x+66.8705,z+136.3739)<.003))
  assert.equal(joined.length,2)
  const [a,b]=joined.sort((p,q)=>Math.hypot(p.outer[1][0]+66.8705,p.outer[1][1]+136.3739)-
    Math.hypot(q.outer[1][0]+66.8705,q.outer[1][1]+136.3739))
  const end=a.pieces.at(-1).guide,start=b.pieces[0].guide
  // 共用接缝：前一段末端与后一段首端的左右两点重合。
  for(const k of [0,1])assert.ok(Math.hypot(end[k][1][0]-start[k][0][0],end[k][1][1]-start[k][0][1])<.004,String(k))
})

test('全城分片黄线、导流线和虚线都不压在实铺地砖、路缘或盲道的面内',t=>{
  // 地砖盖住的地方，标线若照旧画在下面，既看不见，远处深度精度不够时
  // 还会穿出地砖，走到那里就闪一条黄线。信号路口的车道露出后，这条主要约束渠化岛和步道边缘。
  const {stone,curb,guide}=pavingLayout()
  const paved=surfaceIndex()
  let faces=0
  for(const cells of [stone,curb,guide])for(const {p:[tl,bl,br,tr]} of cells){
    paved.triangle(tl,bl,br)
    paved.triangle(tl,br,tr)
    faces+=2
  }
  function hits(p){
    const lo=[0,1].map(i=>Math.min(...p.map(q=>q[i])))
    const hi=[0,1].map(i=>Math.max(...p.map(q=>q[i])))
    return [...paved.nearby(lo,hi)].some(q=>overlap(p,q))
  }
  let ribbons=0,dashes=0,yellow=0,dash=0
  const where=[]
  for(const tile of cityGeometry().tiles.values()){
    for(const {a,b,c} of tile.buckets.yellow??[]){
      const p=[a,b,c].map(([x,,z])=>[x,z])
      if(cross(...p)>0)p.reverse()
      ribbons++
      if(hits(p)&&yellow++<3)where.push(['黄线',...p[0]])
    }
    for(const [x,,z,yaw] of tile.dash){
      dashes++
      if(hits(box(x,z,Math.sin(yaw),Math.cos(yaw),.0235,.675))&&dash++<3)where.push(['虚线',x,z])
    }
  }
  t.diagnostic(`实铺 ${faces} 面，黄线 ${ribbons} 片、虚线 ${dashes} 条；压在地砖上的黄线 ${yellow}，虚线 ${dash} ${JSON.stringify(where)}`)
  assert.ok(faces>100000&&ribbons>5000&&dashes>10000)
  assert.equal(yellow,0)
  assert.equal(dash,0)
})

// 信号路口的 16 单位方框：pavingLayout 在框内露出车道，街具采样同样按它剔除。
const boxes=[...new Set(streetSignals.map(p=>p.index))].map(i=>streetCrossings[i])
const inBox=(x,z)=>boxes.some(c=>Math.abs(x-c.x)<=16&&Math.abs(z-c.z)<=16)
function pavedTriangles(){
  const {stone,curb,guide}=pavingLayout(),paved=surfaceIndex()
  for(const cells of [stone,curb,guide])for(const {p:[tl,bl,br,tr]} of cells){
    paved.triangle(tl,bl,br)
    paved.triangle(tl,br,tr)
  }
  return paved
}
const covers=(index,x,z)=>{
  const p=[x,z]
  for(const q of index.nearby(p,p))if(q.every((a,i)=>cross(a,q[(i+1)%3],p)<=1e-12))return true
  return false
}
const inPolygon=(poly,x,z)=>{
  let c=false
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [xi,zi]=poly[i],[xj,zj]=poly[j]
    if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)c=!c
  }
  return c
}

test('全城信号路口方框内，车道不再被地砖、路缘或盲道盖住（渠化岛除外）',t=>{
  // 方框内原样保留旧步道，最重的路口 68% 的车道面被盖在地砖下，从上面开过去就是“路上铺砖”。
  const roads=roadFootprint(),paved=pavedTriangles(),islands=channelIslands()
  let road=0,over=0,worst=0
  const where=[]
  for(const c of boxes){
    let n=0,m=0
    for(let a=-16;a<=16;a+=.4)for(let b=-16;b<=16;b+=.4){
      const x=c.x+a,z=c.z+b
      if(!covers(roads,x,z))continue
      n++
      if(covers(paved,x,z)&&!islands.some(q=>inPolygon(q,x,z))){
        m++
        if(where.length<3)where.push([+x.toFixed(1),+z.toFixed(1)])
      }
    }
    road+=n;over+=m
    worst=Math.max(worst,n?m/n:0)
  }
  t.diagnostic(`${boxes.length} 个信号路口，车道采样 ${road} 点，被铺面盖住 ${over} 点，最重 ${(worst*100).toFixed(1)}% ${JSON.stringify(where)}`)
  assert.ok(boxes.length>=33&&road>80000)
  assert.equal(over,0)
})

test('全城信号路口方框内，路灯和行道树的脚点都不站在车道的沥青上',t=>{
  // 车道露出后，原先压在地砖上的灯和树脚就落进车道。脚点整周逐点核对，
  // 和渲染一致：位于车道面内且取到的地面高度是干路或支路沥青。
  const roads=roadFootprint()
  const {lamps,trees}=streetFurniture()
  const foot=(p,r)=>Array.from({length:8},(_,i)=>[p.x+r*Math.cos(i*Math.PI/4),p.z+r*Math.sin(i*Math.PI/4)])
  const onLane=([x,z])=>covers(roads,x,z)&&[Y.major,Y.minor].includes(streetFloorAt(x,z))
  let checked=0
  const bad=[]
  for(const [kind,list,radius] of [['灯',lamps,()=>.055],['树',trees,p=>.065*p.s]]){
    for(const p of list){
      if(!inBox(p.x,p.z))continue
      checked++
      if(foot(p,radius(p)).some(onLane))bad.push([kind,+p.x.toFixed(2),+p.z.toFixed(2)])
    }
  }
  t.diagnostic(`方框内灯 ${lamps.filter(p=>inBox(p.x,p.z)).length} 盏、树 ${trees.filter(p=>inBox(p.x,p.z)).length} 棵，站在沥青上 ${bad.length} ${JSON.stringify(bad.slice(0,3))}`)
  assert.ok(checked>300)
  assert.deepEqual(bad,[])
})

test('路缘立面外不留窄缝：立面对着另一块铺面时中间不露街石，步道端头露在地面上的都立了路缘',t=>{
  const layout=pavingLayout(),roads=roadFootprint(),paved=surfaceIndex()
  for(const k of ['stone','guide','curb'])for(const {p:[a,b,c,d]} of layout[k])for(const q of [[a,b,c],[a,c,d]]){
    const s=cross(...q)
    if(s<0)paved.triangle(...q)
    else if(s>0)paved.triangle(q[0],q[2],q[1])
  }
  const inside=(index,p)=>[...index.nearby(p,p)].some(f=>interval(p,p,f))
  const first=(index,a,b)=>{
    let t=1
    for(const f of index.nearby(a,b)){
      const r=interval(a,b,f)
      if(r&&r[0]<t)t=r[0]
    }
    return t
  }
  // 露出的是街石（不是车道、铺面、公园或水面）。
  const bare=p=>streetFloorAt(...p)===Y.ground&&!inside(roads,p)&&!inside(paved,p)
  const cafe=([x,z])=>x>-85&&x<-76&&z>-141&&z<-132
  const SLIT=1,STEP=.1
  let slit=0,local=0
  for(const {outer:[a,b],nx,nz} of layout.strips){
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.round(len/STEP))
    for(let i=0;i<n;i++){
      const k=(i+.5)/n,p=[a[0]+(b[0]-a[0])*k-nx*.004,a[1]+(b[1]-a[1])*k-nz*.004]
      if(!bare(p))continue
      const q=[p[0]-nx*SLIT,p[1]-nz*SLIT]
      const w=first(paved,p,q)*SLIT,r=first(roads,p,q)*SLIT
      // 贴着沥青边多出的一条细边仍算车道。
      if(w>=SLIT||w+.05>=r||!bare([p[0]-nx*w/2,p[1]-nz*w/2]))continue
      slit+=len/n
      if(cafe(p)&&++local<3)t.diagnostic(`咖啡店门口窄缝 ${p.map(v=>v.toFixed(2))} 宽 ${w.toFixed(2)}`)
    }
  }
  // 步道两头的端面：露在街石上的必须立着路缘。
  const walls=new Map(),C=2,slot=(x,z)=>Math.floor(x/C)*65536+Math.floor(z/C)
  for(const s of layout.strips)for(const [x,z] of [...s.outer,s.outer[0].map((v,i)=>(v+s.outer[1][i])/2)]){
    const k=slot(x,z)
    if(!walls.has(k))walls.set(k,new Set())
    walls.get(k).add(s)
  }
  const along=(p,[a,b])=>{
    const dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz
    const k=Math.max(0,Math.min(1,l?((p[0]-a[0])*dx+(p[1]-a[1])*dz)/l:0))
    return Math.hypot(p[0]-a[0]-dx*k,p[1]-a[1]-dz*k)
  }
  const walled=p=>{
    for(const i of [-1,0,1])for(const j of [-1,0,1])
      for(const s of walls.get(slot(p[0]+i*C,p[1]+j*C))??[])if(along(p,s.outer)<.003)return true
    return false
  }
  let caps=0,open=0,openLocal=0
  for(const {pts} of PAVED_WALKS){
    const l=offsetPolyline(pts,SIDEWALK_W/2),r=offsetPolyline(pts,-SIDEWALK_W/2)
    for(const [u,v] of [[l[0],r[0]],[r.at(-1),l.at(-1)]]){
      const dx=v[0]-u[0],dz=v[1]-u[1],len=Math.hypot(dx,dz)
      for(const k of [.25,.5,.75]){
        const c=[u[0]+dx*k,u[1]+dz*k]
        if(!bare([c[0]+dz/len*.004,c[1]-dx/len*.004]))continue
        caps++
        if(walled(c))continue
        open++
        if(cafe(c))openLocal++
      }
    }
  }
  t.diagnostic(`立面对着窄缝共 ${slit.toFixed(1)} u（改前 3626 u），露天端面采样 ${caps} 处、没立路缘 ${open} 处（改前 1592 处）`)
  assert.equal(local,0)
  assert.equal(openLocal,0)
  assert.ok(slit<200,String(slit))
  assert.ok(open<80,String(open))
  // 原来露出街石的楔形缝里，脚底已在铺面上；西侧标准退让带保持低一级。
  for(const p of [[-79.56,-136.96],[-79.7,-137.25],[-81,-135.75],[-80.2,-136.3]])
    assert.equal(streetFloorAt(...p),Y.paving,String(p))
  assert.equal(streetFloorAt(-83.9,-135.5),Y.ground)
})
