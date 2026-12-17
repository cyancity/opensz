import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {CARS,MOTORCYCLES} from '../../../cars/registry.js'
import {pairCarCode} from '../../social/pair/wire.js'
import {placeDriver} from '../driverView.js'
import {seatsFor,sitter,wheelAt,gripAngle} from './seats.js'
import {makeOccupants} from './occupants.js'

test('同乘车型表和试驾别名一致，摩托、未知车型不猜测座位',()=>{
  const allowed=CARS.filter(model=>pairCarCode({kind:'car',model}))
  assert.equal(allowed.length,9)
  for(const model of allowed)assert.ok(seatsFor(model.id))
  for(const [trial,base] of [['trial-central','city-crossover'],['trial-mintian','city-hatch']]){
    assert.equal(pairCarCode({kind:'car',id:trial}),pairCarCode({kind:'car',id:base}))
    assert.equal(seatsFor(trial),seatsFor(base))
    makeOccupants(trial).dispose()
  }
  for(const id of [...MOTORCYCLES.map(m=>m.id),null,1,'','__proto__','unknown',{}])
    assert.equal(makeOccupants(id),null)
})

test('左座双眼中点距现有驾驶席视点不超过 7 厘米，驾驶席不需要反向或重定位',()=>{
  const camera=new T.PerspectiveCamera(61,1)
  for(const spec of CARS){
    placeDriver(camera,{spec,x:0,y:0,z:0,yaw:0})
    const eye=sitter(seatsFor(spec.id),true).face(0,0,.104)
    const metres=camera.position.clone().multiplyScalar(5)
    assert.ok(metres.x>0&&eye[0]>0)
    assert.ok(metres.distanceTo(new T.Vector3(...eye))<.07,spec.id)
  }
})

test('单绘制批次，切换只改索引范围和显示，释放不影响第二辆同款车',()=>{
  const car=new T.Group(),a=makeOccupants('city-hatch'),b=makeOccupants('city-hatch')
  car.add(a.root,b.root)
  assert.ok(a.root.isGroup&&a.root.userData.noMerge)
  assert.equal(a.root.children.length,1)
  const mesh=a.root.children[0], {material,geometry:g}=mesh
  assert.ok(mesh.isMesh&&!mesh.isSkinnedMesh&&!mesh.castShadow)
  assert.ok(!Array.isArray(material)&&material.vertexColors&&!material.map)
  assert.equal(g.groups.length,0)
  assert.equal(g.drawRange.count,0)
  assert.equal(a.root.visible,false)
  assert.notEqual(b.root.children[0].geometry,g)
  assert.notEqual(b.root.children[0].material,material)
  const attributes=Object.values(g.attributes)
  const versions=attributes.map(attr=>attr.version)
  let freed=0
  for(const item of [g,material])item.addEventListener('dispose',()=>freed++)
  a.setCount(1)
  const solo=g.drawRange.count
  assert.ok(solo>0&&solo<=5000*3)
  assert.ok(g.index.count>solo&&g.index.count<=7500*3)
  for(let i=0;i<80;i++){
    const n=[1,2,1,0][i%4]
    a.setCount(n)
    assert.equal(a.root.visible,n!==0)
    assert.equal(g.drawRange.count,n===2?g.index.count:n?solo:0)
    assert.equal(a.root.children[0],mesh)
    assert.equal(mesh.geometry,g)
    assert.equal(mesh.material,material)
    assert.equal(freed,0)
  }
  assert.deepEqual(attributes.map(attr=>attr.version),versions)
  a.setCount(2)
  // Cosmetic riders must never intercept a click on the car.
  assert.deepEqual(new T.Raycaster(new T.Vector3(.38,1.2,3),new T.Vector3(0,0,-1))
    .intersectObject(a.root),[])
  a.setCount(3)
  assert.equal(a.root.visible,false)
  a.dispose()
  a.setCount(2)
  a.dispose()
  assert.equal(freed,2)
  assert.equal(a.root.visible,false)
  assert.equal(a.root.parent,null)
  assert.equal(a.root.children.length,0)
  assert.equal(b.root.parent,car)
  b.setCount(1)
  assert.ok(b.root.visible)
  b.dispose()
})

// VehicleKit's centre roof grid has seven columns. Include its opaque panel
// as well as the actual side windows and front/rear screen, never a spoiler.
function clearance(shell,geometry){
  const ceiling=shell.children.filter(o=>{
    if(!o.isMesh)return false
    if(o.material.transparent)return true
    const p=o.geometry.attributes.position
    return p.count%7===0&&p.getY(0)>.76&&Math.abs(p.getX(3))<1e-6
  })
  assert.equal(ceiling.length,5)
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0))
  const pos=geometry.attributes.position
  let gap=Infinity
  const hits=[]
  for(let i=0;i<pos.count;i++){
    ray.ray.origin.set(pos.getX(i),2,pos.getZ(i))
    hits.length=0
    ray.intersectObjects(ceiling,false,hits)
    if(!hits.length)assert.fail('车内几何伸出车窗投影 '+i)
    gap=Math.min(gap,hits[0].point.y-pos.getY(i))
  }
  assert.ok(gap>.018,'车顶及侧窗竖向间距 '+gap)
}

function checkView(shell,crew,p){
  const mesh=crew.root.children[0]
  // Only the isolated CPU test enables picking on the cabin mesh.
  mesh.raycast=T.Mesh.prototype.raycast
  const ray=new T.Raycaster()
  function sight(origin,at){
    const from=new T.Vector3(...origin)
    ray.set(from,new T.Vector3(...at).sub(from).normalize())
    const hits=ray.intersectObjects([shell,mesh])
    assert.ok(hits[0]?.object.material.transparent,'视线应先经过玻璃')
    const hit=hits.find(h=>!h.object.material.transparent)
    assert.ok(hit?.object===mesh,'不被车柱、车轮和机盖遮挡')
    const color=new T.Color().fromBufferAttribute(mesh.geometry.attributes.color,hit.face.a)
    return color.getHex()
  }
  for(const count of [1,2]){
    crew.setCount(count)
    for(const d of [1,-1]){
      const {face,y,z}=sitter(p,d===1)
      const color=d===1?0xf5bb90:0xffcdad
      const front=sight([0,y+.23,4],face(.01,-.01,.091))
      if(d===-1&&count===1){
        assert.notEqual(front,color,'空座只应看到座椅')
        continue
      }
      assert.equal(front,color,'正面')
      assert.equal(sight([d*3.3,y+.19,z+.14],face(d*.078,-.027,.033)),color,'侧窗')
      assert.equal(sight([d*2.5,y+.33,z+2.61],face(d*.078,-.027,.033)),color,'前侧方')
    }
    for(const wheel of shell.userData.wheels){
      // Aim at the opposite wheel through the side window. The upholstered
      // cabin must block the ray before the shell and tyre behind it.
      const point=wheel.getWorldPosition(new T.Vector3())
      const through=new T.Vector3(-Math.sign(point.x)*.68,p.eye-.035,p.z)
      const direction=through.clone().sub(point).normalize()
      sight(through.addScaledVector(direction,2).toArray(),point.toArray())
    }
  }
  assert.ok(p.x>0,'本地 +X 为驾驶席')
  for(const side of [-1,1]){
    const grip=wheelAt(p,gripAngle*side)
    assert.equal(sight([grip[0],p.eye+.28,3.7],grip),0xf5bb90,'手掌包住轮圈')
  }
}

for(const model of CARS)test(model.id+' 实车车窗净空、双人视线、握盘和内饰遮挡',()=>{
  const crew=makeOccupants(model.id), shell=model.build(T)
  shell.updateMatrixWorld(true)
  const g=crew.root.children[0].geometry
  try{
    assert.ok(g.attributes.position.count<5000)
    assert.ok(g.index.array instanceof Uint16Array)
    assert.ok(g.attributes.normal.array.every(Number.isFinite))
    clearance(shell,g)
    checkView(shell,crew,seatsFor(model.id))
  }finally{
    crew.dispose()
    const mats=new Set()
    shell.traverse(o=>{
      o.geometry?.dispose()
      if(o.material)mats.add(o.material)
    })
    for(const mat of mats)mat.dispose()
  }
})
