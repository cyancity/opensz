import test from 'node:test'
import assert from 'node:assert/strict'
import { EDGE, WALK_Y, SHELTERS, TURN_LINKS, roadZ, avenueHeight, junctionAt } from '../axis.js'
import { clearOfBay } from '../boulevardDetails.js'
import { crosswalkBars } from '../crosswalks.js'
import { roadDetails } from '../../geo/RoadDetails/layout.js'
import { sweepAt } from '../../collision/world.js'
import { KERB_BAYS, KERB_Y } from './layout.js'
import { bayBatch } from './batch.js'

test('全幅在路缘和盲道之间，避开树、灯、绿篱、公交站与路口',()=>{
  for(const bay of KERB_BAYS){
    let prev=null
    for(const q of bay.sections){
      assert.ok(q.inner>.1 && q.outer<=1 && q.inner<=q.outer+1e-8)
      assert.ok(!junctionAt(q.x,1) && clearOfBay(q.x,1,.17))
      assert.ok(SHELTERS.every(([x])=>Math.abs(q.x-x-2)>2.05))
      if(prev){
        assert.ok(q.x>prev.x)
        // 横扫实际碰撞世界。相邻线间距不超过 10 cm，扫掠半径留 10 cm。
        const n=Math.ceil((q.x-prev.x)/.02)
        for(let i=0;i<=n;i++){
          const at=k=>prev[k]+(q[k]-prev[k])*i/n
          const x=at('x'), z0=at('z0'), z1=at('z1'), edge=roadZ(x,1)+EDGE
          assert.ok(z0>edge+.1 && z1<edge+1.02)
          assert.equal(avenueHeight(x,z0),WALK_Y)
          assert.equal(avenueHeight(x,z1),WALK_Y)
          assert.equal(sweepAt(x,z0,x,z1+.0001,.02),1,bay.id+' '+x)
        }
      }
      prev=q
    }
  }
})

// 香蜜湖斜坡的长梯形与路缘包围盒相交，按两个凸多边形的边法向再判定。
function separated(a,b){
  return a.some(([x,z],i)=>{
    const [u,v]=a[(i+1)%a.length]
    if(x===u && z===v)return false
    const project=([px,pz])=>(px-x)*(v-z)-(pz-z)*(u-x)
    const p=a.map(project),q=b.map(project)
    return Math.max(...p)<Math.min(...q) || Math.max(...q)<Math.min(...p)
  })
}

test('铺装不覆盖过街线、转向道、井盖、雨水口和路缘贴花',()=>{
  const objects=[]
  function add(name,points){
    const xs=points.map(p=>p[0]), zs=points.map(p=>p[1])
    const a=Math.min(...xs),b=Math.max(...xs)
    if(KERB_BAYS.some(bay=>a<=bay.b && b>=bay.a))
      objects.push({name,a,b,min:Math.min(...zs),max:Math.max(...zs),points})
  }
  for(const list of Object.values(roadDetails()))for(const {name,points} of list){
    if(['rain','sewer','cap','inlet','slot','face','grate','gutter'].includes(name))
      add(name,points.map(([x,,z])=>[x,z]))
  }
  for(const {x,z,w,h} of crosswalkBars()){
    const r=Math.hypot(w,h)/2
    add('crossing',[[x-r,z-r],[x+r,z-r],[x+r,z+r],[x-r,z+r]])
  }
  for(const {quads} of TURN_LINKS)for(const {q} of quads)add('turn',q)
  for(const bay of KERB_BAYS){
    for(let i=1;i<bay.sections.length;i++){
      const p=bay.sections[i-1],q=bay.sections[i]
      const strip=[[p.x,p.z0],[p.x,p.z1],[q.x,q.z1],[q.x,q.z0]]
      for(const o of objects){
        if(o.a>q.x || o.b<p.x)continue
        if(o.min>Math.max(p.z1,q.z1) || o.max<Math.min(p.z0,q.z0))continue
        assert.ok(separated(strip,o.points)||separated(o.points,strip),bay.id+' '+o.name)
      }
    }
  }
})

test('合批顶面朝上，纹理不越界，按距离淡出且不参与拾取',()=>{
  let disposed=false
  const {mesh,update,dispose}=bayBatch({dispose(){disposed=true}})
  const geo=mesh.geometry
  const {position,normal,uv,color}=geo.attributes
  assert.equal(geo.groups.length,0)
  assert.ok(KERB_Y>WALK_Y && KERB_Y<WALK_Y+.003)
  for(let i=0;i<position.count;i++){
    assert.ok(Math.abs(position.getY(i)-KERB_Y)<1e-6)
    assert.ok(normal.getY(i)>.999)
    assert.ok(uv.getX(i)>0 && uv.getX(i)<1 && uv.getY(i)>0 && uv.getY(i)<1)
  }
  for(const {x,z} of KERB_BAYS){
    update({x,y:1,z})
    assert.ok(mesh.visible && geo.drawRange.count>0 && geo.drawRange.count<geo.index.count)
    const k=geo.index.getX(geo.drawRange.start)
    assert.equal(color.getW(k),1)
    update({x,y:1,z:z+25})
    assert.ok(color.getW(k)>0 && color.getW(k)<1)
    update({x,y:1,z:z+40})
    assert.equal(mesh.visible,false)
    assert.equal(color.getW(k),0)
  }
  const hits=[]
  mesh.raycast(null,hits)
  assert.equal(hits.length,0)
  dispose()
  assert.ok(disposed)
})
