import test from 'node:test'
import assert from 'node:assert/strict'
import {Frustum,Matrix4,PerspectiveCamera,Sphere,Vector3} from 'three'
import {makeCrowd,walkerStyle} from './crowd.js'

function cameraFor(aspect){
  const camera=new PerspectiveCamera(72,aspect,.014,380)
  camera.position.set(0,.37,0)
  camera.updateMatrixWorld()
  return camera
}
function at(x,z,carry=1){
  const style=walkerStyle(1,()=>.51)
  style.width=style.scale=200/180
  return {x:x/5,y:.075,z:z/5,yaw:0,style,placed:true,paused:true,speed:.32,
    routine:{start:0,mode:1,carry,jog:false}}
}
const setting=traffic=>({traffic,effects:traffic,distance:traffic})
function rendered(group){
  const result=new Map()
  for(let meshIndex=0;meshIndex<6;meshIndex++){
    const mesh=group.children[meshIndex]
    for(let i=0;i<mesh.count;i++){
      const a=mesh.instanceMatrix.array,x=a[16*i+12],z=a[16*i+14]
      const k=key(x,z)
      assert.ok(!result.has(k),'duplicate instance '+k)
      result.set(k,{lod:meshIndex>>1,attributes:mesh.geometry.attributes,index:i})
    }
  }
  return result
}
const key=(x,z)=>Math.round(x*10000)+','+Math.round(z*10000)
const slot=(map,n)=>map.get(key(n.x,n.z))
const behind=[at(-.8,1.6),at(.8,1.6),at(.8,2.4),at(-.8,2.4)]

test('手机两档横竖屏，背后人群不抢正面 6 米人物的近景名额',t=>{
  const crowd=makeCrowd(6)
  t.after(()=>crowd.dispose())
  for(const aspect of [375/812,844/390])for(const tier of [0,1]){
    const camera=cameraFor(aspect),limits=tier?4:2
    const reader=at(0,-6),walkers=behind.slice(0,limits).concat(reader)
    crowd.update(walkers,walkers.length,camera,setting(tier),1.4)
    const all=rendered(crowd.group),body=slot(all,reader)
    assert.equal(all.size,walkers.length)
    assert.equal(body.lod,2)
    assert.equal(body.attributes.iGait.getZ(body.index),reader.style.bag+10)
    assert.equal(body.attributes.aSlot.array.filter(id=>id===13).length,28)
    assert.equal([...all.values()].filter(m=>m.lod===2).length,limits)
  }
})

test('两米身高，手进画面但身体中心在外，边缘名额排在镜头后的缓冲区之前',t=>{
  const crowd=makeCrowd(4),camera=cameraFor(375/812)
  t.after(()=>crowd.dispose())
  const central=at(0,-7),edge=at(5/camera.projectionMatrix.elements[0]+.13,-5)
  const walkers=[...behind.slice(2),edge,central]
  crowd.update(walkers,walkers.length,camera,setting(0),1.25)
  const all=rendered(crowd.group)
  assert.equal(all.size,4)
  assert.equal(slot(all,edge).lod,2)
  assert.equal(slot(all,central).lod,2)
  const p=new Vector3(edge.x,edge.y+.182,edge.z)
  assert.ok(p.project(camera).x>1)
  const {aPart,position}=slot(all,edge).attributes
  let onScreen=false
  for(let i=0;i<position.count;i++){
    if(aPart.getX(i)!==5)continue
    p.fromBufferAttribute(position,i).multiplyScalar(edge.style.scale)
    p.set(p.x+edge.x,p.y+edge.y,p.z+edge.z).project(camera)
    if(Math.abs(p.x)<1&&Math.abs(p.y)<1)onScreen=true
  }
  assert.ok(onScreen)
})

test('中景仍有抬手的物件，转回近景连续，交谈释放持物且不增加批次',t=>{
  const crowd=makeCrowd(5),camera=cameraFor(375/812)
  t.after(()=>crowd.dispose())
  const reader=at(0,-6),near=[at(-.45,-3),at(.45,-3),at(-.78,-4),at(.78,-4)]
  for(let carry=1;carry<=3;carry++){
    reader.routine.carry=carry
    for(const [others,want] of [[near,1],[behind,2]]){
      const rows=others.concat(reader)
      crowd.update(rows,rows.length,camera,setting(1),1.35)
      const body=slot(rendered(crowd.group),reader)
      assert.equal(body.lod,want)
      const {aSlot,iGait}=body.attributes
      assert.ok(aSlot.array.includes(12+carry))
      assert.equal(iGait.getZ(body.index),reader.style.bag+2*(4+carry))
      assert.equal(iGait.getX(body.index),reader.routine.start)
    }
  }
  reader.chat=1
  crowd.update([...near,reader],5,camera,setting(1),1.47)
  const body=slot(rendered(crowd.group),reader)
  assert.equal(body.attributes.iGait.getZ(body.index),reader.style.bag)
  assert.equal(crowd.group.children.length,7)
})

test('视锥边缘、近裁切和倒地保留原来所有候选实例，视野外不增加绘制',t=>{
  const crowd=makeCrowd(120),rows=[]
  t.after(()=>crowd.dispose())
  for(let i=0;i<120;i++){
    const n=at((i%12-6)*1.02,(Math.floor(i/12)-6)*1.15)
    n.fall=i%3===0?1:0
    n.down=!!n.fall
    rows.push(n)
  }
  const bound=new Sphere(new Vector3(),.73)
  for(const aspect of [375/812,844/390])for(const yaw of [-1.8,0,.4]){
    const camera=cameraFor(aspect)
    camera.rotation.set(-.41,yaw,0,'YXZ')
    camera.updateMatrixWorld()
    const frustum=new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    const oldSet=new Set()
    for(const n of rows){
      bound.center.set(n.x,n.y+.182,n.z)
      if(frustum.intersectsSphere(bound))oldSet.add(key(n.x,n.z))
    }
    crowd.update(rows,rows.length,camera,setting(0),1.4)
    assert.deepEqual(new Set(rendered(crowd.group).keys()),oldSet)
  }
})
