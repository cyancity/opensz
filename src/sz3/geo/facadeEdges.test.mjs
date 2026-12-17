import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { ExtrudeGeometry, Mesh, MeshBasicMaterial, Raycaster, Shape, Vector2, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import osm from '../../sz/futian-osm.json' with { type:'json' }
import poi from '../../sz/futian-poi.json' with { type:'json' }
import { resolveLandmarkHeights } from './landmarkHeights.js'
import { buildFacadeGeometry, clipFacadeEdges } from './facadeEdges.js'

const rect = (x,z,w,d,h,baseM=0) => ({p:[[x,z],[x+w,z],[x+w,z+d],[x,z+d],[x,z]],baseM,h})
const close = (a,b,eps=1e-6) => assert.ok(Math.abs(a-b) < eps, a+' ≠ '+b)
const area = polys => polys.reduce((sum,p) => {
  let s = 0
  for (let i=0, j=p.length-1; i<p.length; j=i++) s += p[j][0]*p[i][1] - p[j][1]*p[i][0]
  return sum + Math.abs(s)*.5
},0)
const front = row => row.walls.filter(w => w.a[1] === 0 && w.b[1] === 0)
const wallArea = walls => walls.reduce((sum,w) => sum +
  Math.hypot(w.a[0]-w.b[0],w.a[1]-w.b[1]) * (w.h-w.baseM),0)

test('会展中心站南侧星河发展中心大厦的三条重复墙只保留各自可见高度', () => {
  const podium = {...osm.buildings[4],sourceIndex:4,role:'podium',h:43.04}
  const part = {...osm.buildings[131],sourceIndex:131,role:'tower',h:100,parentIndex:4}
  assert.equal(podium.n,'星河发展中心大厦')
  const [high,low] = clipFacadeEdges([part,podium])
  const shared = high.walls.filter(w => low.walls.some(v =>
    v.a[0] === w.a[0] && v.a[1] === w.a[1] && v.b[0] === w.b[0] && v.b[1] === w.b[1]))
  assert.equal(shared.length,3)
  for (const w of shared) assert.deepEqual([w.baseM,w.h],[43.04,100])
  assert.equal(high.sourceIndex,131)
  assert.equal(high.parentIndex,4)
  assert.equal(part.baseM,undefined)
  assert.equal(area(high.floor),0)
  assert.ok(area(high.roof)>0)
})

test('修正塔楼 baseM 后不二次抬高，裙楼接触面仅挖去塔楼所占范围', () => {
  const [base,tower] = clipFacadeEdges([
    {...osm.buildings[4],h:18}, {...osm.buildings[131],baseM:18,h:100},
  ])
  assert.ok(tower.walls.every(w => w.baseM === 18 && w.h === 100))
  close(area(base.roof)+area(tower.roof),area(base.floor))
  close(area(tower.floor),0)
  const geo = buildFacadeGeometry(tower)
  geo.computeBoundingBox()
  close(geo.boundingBox.min.y,3.6)
  close(geo.boundingBox.max.y,20)
  geo.dispose()
})

test('部分重合墙按沿线范围和上下标高裁剪，反向邻楼边和错层保留', () => {
  const blocker = rect(3,0,4,5,8,3)
  blocker.p.reverse()
  const [whole,part,opposite,other] = clipFacadeEdges([
    rect(0,0,10,10,12), blocker, rect(0,-3,10,3,12), rect(2,0,5,1,18,14),
  ])
  assert.equal(front(whole).length,4)
  close(wallArea(front(whole)),100)
  close(wallArea(front(part)),20)
  close(wallArea(front(opposite)),120)
  close(wallArea(front(other)),20)
  assert.deepEqual(front(opposite)[0].a,[10,0])
})

test('分段斜边、整栋重复和同面不同高度的多个覆盖区间', () => {
  const source = {p:[[0,0],[10,10],[0,10]],h:16}
  const [a,b,c,dup] = clipFacadeEdges([
    source, {p:[[1,1],[6,6],[1,6]],h:4}, {p:[[3,3],[9,9],[3,9]],h:9,baseM:3}, source,
  ])
  const diagonal = [a,b,c].flatMap(row => row.walls).filter(w => w.a[0] === w.a[1] && w.b[0] === w.b[1])
  close(wallArea(diagonal),160*Math.SQRT2)
  assert.equal(dup.walls.length,0)
  assert.equal(area(dup.roof)+area(dup.floor),0)
  assert.equal(buildFacadeGeometry(dup).attributes.position.count,0)
})

test('交接楼板保留悬挑底部、屋顶凹口；等高相交时不重复覆盖', () => {
  const lShape = {p:[[0,0],[8,0],[8,3],[3,3],[3,8],[0,8]],h:10}
  const [base,extension,canopy] = clipFacadeEdges([
    lShape, rect(6,1,4,4,10), rect(1,1,5,5,14,10),
  ])
  close(area(base.floor),39)
  close(area(extension.floor),12)
  close(area(base.roof),23)
  close(area(extension.roof),12)
  close(area(canopy.floor),9)
  close(area(canopy.roof),25)
})

function checkNormals(geo) {
  const {position:p,normal:n,uv} = geo.attributes
  assert.equal(geo.index,null)
  assert.equal(uv.count,p.count)
  assert.equal(n.count,p.count)
  assert.ok(uv.array.every(Number.isFinite))
  for (let i=0; i<p.count; i+=3) {
    const x=p.getX(i+1)-p.getX(i), y=p.getY(i+1)-p.getY(i), z=p.getZ(i+1)-p.getZ(i)
    const u=p.getX(i+2)-p.getX(i), v=p.getY(i+2)-p.getY(i), w=p.getZ(i+2)-p.getZ(i)
    const dot=n.getX(i)*(y*w-z*v)+n.getY(i)*(z*u-x*w)+n.getZ(i)*(x*v-y*u)
    assert.ok(dot>0,'退化面或法线绕向反转')
  }
}

test('未重合楼体与原 Three.js 挤出几何有相同包围盒、面积、法线方向和合批属性', () => {
  const [row] = clipFacadeEdges([{p:[[1,2],[4,1],[8,6],[3,9],[3,7],[1,2]],h:33}])
  const geometry = buildFacadeGeometry(row)
  const old = new ExtrudeGeometry(new Shape(row.p.slice(0,-1).map(([x,z]) => new Vector2(.2*x,-.2*z))),
    {depth:row.h*.2,bevelEnabled:false,curveSegments:1})
  old.rotateX(-Math.PI/2)
  checkNormals(geometry)
  function stats(g) {
    g.computeBoundingBox()
    const p = g.attributes.position, n = g.attributes.normal
    const faces = new Map()
    for (let i=0; i<p.count; i+=3) {
      const x=p.getX(i+1)-p.getX(i), y=p.getY(i+1)-p.getY(i), z=p.getZ(i+1)-p.getZ(i)
      const u=p.getX(i+2)-p.getX(i), v=p.getY(i+2)-p.getY(i), w=p.getZ(i+2)-p.getZ(i)
      const key=[n.getX(i),n.getY(i),n.getZ(i)].map(t=>Math.round(t*1000)).join()
      faces.set(key,(faces.get(key)||0)+Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u)*.5)
    }
    return faces
  }
  const a=stats(old), b=stats(geometry)
  assert.equal(a.size,b.size)
  for (const [k,v] of a) close(b.get(k),v)
  close(geometry.boundingBox.min.distanceTo(old.boundingBox.min),0)
  close(geometry.boundingBox.max.distanceTo(old.boundingBox.max),0)
  const merged = mergeGeometries([geometry,old])
  assert.ok(merged?.attributes.position.count>geometry.attributes.position.count)
  merged.dispose()
  geometry.dispose()
  old.dispose()
})

test('会展中心站向南的实景视角：店面、窗格和门楣的射线从双命中变为单命中', () => {
  const source = [4,131].map(i=>({...osm.buildings[i],sourceIndex:i,h:i===4?43.04:100}))
  const mat = new MeshBasicMaterial()
  const old = source.map(row => new Mesh(new ExtrudeGeometry(
    new Shape(row.p.slice(0,-1).map(([x,z]) => new Vector2(.2*x,-.2*z))),
    {depth:row.h*.2,bevelEnabled:false,curveSegments:1}).rotateX(-Math.PI/2),mat))
  const resolved = resolveLandmarkHeights(osm.buildings,poi.buildings)
    .filter(b=>b.sourceIndex===4 || b.sourceIndex===131)
  const fixed = clipFacadeEdges(resolved).map(row=>new Mesh(buildFacadeGeometry(row),mat))
  const eye = new Vector3(30,.4,-86.3)
  for (const y of [.25,.76,.97,1.45,4,8.2]) {
    const ray = new Raycaster(eye,new Vector3(32,y,-82).sub(eye).normalize())
    const initial = ray.intersectObjects(old), result = ray.intersectObjects(fixed)
    assert.equal(initial.length,2)
    close(initial[0].distance,initial[1].distance)
    assert.equal(result.length,1)
    close(initial[0].distance,result[0].distance)
  }
  for (const obj of [...old,...fixed]) obj.geometry.dispose()
  mat.dispose()
})

test('星河发展中心北立面在三档实装分片中均没有重叠墙面',async()=>{
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  for(const lod of [0,1,2]){
    const file=new URL(`../../../public/chunks/0_-1.lod${lod}.glb.gz`,import.meta.url)
    const data=gunzipSync(await readFile(file))
    const {scene}=await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'')
    const walls=[]
    scene.traverse(m=>{if(m.geometry?.attributes._facade)walls.push(m)})
    scene.updateMatrixWorld(true)
    try{
      for(const x of [29.3,32,37.6])for(const y of [.54,1.03,2.8,4.2,8.2]){
        const eye=new Vector3(30,.4,-86.3)
        const ray=new Raycaster(eye,new Vector3(x,y,-82).sub(eye).normalize())
        const hits=ray.intersectObjects(walls).filter(hit=>Math.abs(hit.point.z+82)<.1)
        assert.equal(hits.length,1,`LOD ${lod} x=${x} y=${y}`)
      }
    }finally{scene.traverse(m=>{m.geometry?.dispose();m.material?.dispose()})}
  }
})

// 独立于裁剪实现，用有向单位向量、平面距离及边的正交投影复核所有分段。
function duplicates(rows) {
  const lines = new Map()
  let count = 0
  for (const row of rows) {
    for (const {a,b,h,baseM} of row.walls) {
      const len = Math.hypot(b[0]-a[0],b[1]-a[1])
      const x = (b[0]-a[0])/len, z = (b[1]-a[1])/len
      const key = [x,z,a[0]*z-a[1]*x].map(k=>Math.round(k*1e5)).join()
      const s = a[0]*x + a[1]*z, t = b[0]*x + b[1]*z
      if (!lines.has(key)) lines.set(key,[])
      const bin = lines.get(key)
      for (const w of bin) {
        if (Math.min(w.t,t)-Math.max(w.s,s) > 1e-6 &&
            Math.min(w.h,h)-Math.max(w.baseM,baseM) > 1e-6) count++
      }
      bin.push({s,t,h,baseM})
    }
  }
  return count
}

test('全图楼体校准后按方向、高度和沿线区间复核，所有三角面法线与绕向相符', t => {
  const source = resolveLandmarkHeights(osm.buildings,poi.buildings)
  const raw = source.map(({p,h,baseM}) => {
    const ring = p.slice()
    if (ring.at(-1).join() === ring[0].join()) ring.pop()
    const sign = ring.reduce((sum,q,i) => {
      const b = ring[(i+1)%ring.length]
      return sum+q[0]*b[1]-q[1]*b[0]
    },0)
    if (sign < 0) ring.reverse()
    return {walls:ring.map((a,i)=>({a,b:ring[(i+1)%ring.length],baseM,h}))}
  })
  const before = duplicates(raw)
  const rows = clipFacadeEdges(source)
  assert.equal(rows.length,source.length)
  const after = duplicates(rows)
  assert.equal(after,0)
  let triangles = 0
  for (const row of rows) {
    const geo = buildFacadeGeometry(row)
    checkNormals(geo)
    triangles += geo.attributes.position.count/3
    geo.dispose()
  }
  t.diagnostic(rows.length+' 个轮廓，'+triangles+' 个三角面，同向墙面重叠 '+before+' → '+after+' 对')
})
