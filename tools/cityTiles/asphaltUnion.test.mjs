import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {MeshBasicMaterial} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {bindTile} from '../../src/perf/tileGeometry.js'

const root=new URL('../../public/chunks/',import.meta.url)
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const cross=(a,b,c)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x)
function faces({index,attributes:{position:p}}){
  const result=[]
  const point=i=>({x:p.getX(i),z:p.getZ(i),y:p.getY(i)})
  for(let i=0;i<index.count;i+=3){
    const t=[0,1,2].map(k=>point(index.getX(i+k)))
    if(cross(...t)>=0)continue
    t.lo=Math.min(...t.map(v=>v.x))
    t.hi=Math.max(...t.map(v=>v.x))
    result.push(t)
  }
  return result.sort((a,b)=>a.lo-b.lo)
}

// 分离轴检查：共边和只接触顶点不算覆盖，两个方向都要检查。
const separate=(a,b)=>a.some((p,i)=>b.every(q=>cross(p,a[(i+1)%3],q)>=0))
function overlaps(tris){
  let count=0
  for(let i=0;i<tris.length;i++){
    const a=tris[i]
    for(let j=i+1;j<tris.length&&tris[j].lo<a.hi;j++){
      const b=tris[j]
      if(a[0].y===b[0].y&&!separate(a,b)&&!separate(b,a))count++
    }
  }
  return count
}

// 新交点写回 Float32 时，边界允许一个浮点间隔的误差。重叠检查不用容差。
function nearEdge(a,b,p){
  const x=b.x-a.x,z=b.z-a.z
  const u=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.z-a.z)*z)/(x*x+z*z)))
  const step=2**(Math.floor(Math.log2(Math.max(1,Math.abs(p.x),Math.abs(p.z))))-23)
  return Math.hypot(p.x-a.x-u*x,p.z-a.z-u*z)<=step
}

// 双向检查每个三角形的重心，防止误删路面或把两条路之间的空地铺满。
function covered(tris,by){
  return tris.every(([a,b,c])=>{
    const p={x:(a.x+b.x+c.x)/3,z:(a.z+b.z+c.z)/3}
    return by.some(t=>t.lo<=p.x&&p.x<=t.hi&&t.every((v,i)=>cross(v,t[(i+1)%3],p)<=0))
      ||by.some(t=>t.some((v,i)=>nearEdge(v,t[(i+1)%3],p)))
  })
}

test('实际分片主路、支路在近景和中景均无同层沥青重叠',async t=>{
  const {tiles}=JSON.parse(readFileSync(new URL('manifest.json',root)))
  const keys=['glass','stone','sig','major','minor','walk','yellow','dash','crown']
  const mats=Object.fromEntries(keys.map(k=>[k,new MeshBasicMaterial()]))
  let before=0,after=0,files=0
  for(const row of tiles)for(const lod of [0,1]){
    const file=row['lod'+lod]
    if(!file)continue
    const raw=gunzipSync(readFileSync(new URL(file.url,root)))
    const {scene}=await loader.parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),'')
    const roads=scene.children.filter(o=>['major','minor'].includes(o.name))
    if(roads.length)files++
    const original=roads.map(o=>faces(o.geometry))
    const tile=bindTile(scene,mats,lod,file.triangles)
    for(const [i,mesh] of roads.entries()){
      const source=original[i],result=faces(mesh.geometry)
      const a=overlaps(source),b=overlaps(result)
      before+=a;after+=b
      const label=file.url+' '+mesh.name
      assert.equal(result.length,mesh.geometry.index.count/3,label+' 有反面或退化面')
      assert.ok(covered(source,result),label+' 漏铺')
      assert.ok(covered(result,source),label+' 外溢')
      if(b||row.id==='-1_-2')t.diagnostic(label+' 重叠对数 '+a+' → '+b)
    }
    tile.dispose()
  }
  for(const mat of Object.values(mats))mat.dispose()
  t.diagnostic(files+' 份分片，同层沥青重叠对数 '+before+' → '+after)
  assert.ok(files>0&&before>0)
  assert.equal(after,0)
})
