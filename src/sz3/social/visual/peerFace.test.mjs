import assert from 'node:assert/strict'
import test from 'node:test'
import {PerspectiveCamera,Scene,Vector3} from 'three'
import {WebGLAttributes} from 'three/src/renderers/webgl/WebGLAttributes.js'
import {WebGLGeometries} from 'three/src/renderers/webgl/WebGLGeometries.js'
import {outfits} from '../../avatar/lookbook.js'
import {makeAvatar} from '../../avatar/character.js'
import {phoneLens} from '../../hand/state.js'
import {streetPose} from '../pose.js'
import {createCompanions} from './index.js'
import {createFaceSelector,prepareFace} from './peerFace.js'
import {makeWalker} from './walker.js'

const screen={width:844,height:390},port={width:375,height:812},ultra={width:3840,height:2160}
const eye=new Vector3(0,0,0),profile={look:'library',height:180}
function lens(d=24,canvas=screen){
  const camera=new PerspectiveCamera(72,canvas.width/canvas.height,.01,300)
  camera.position.set(0,0,d*.2)
  camera.updateMatrixWorld()
  return camera
}
const draw=g=>g.index.array.subarray(g.drawRange.start,g.drawRange.start+g.drawRange.count)

test('所有造型仅在超远时替换面部，近景索引不变，头发、衣物和四肢逐字节相同',()=>{
  const camera=lens()
  for(const o of outfits){
    const actor=makeAvatar({look:o.id},o.top),mesh=actor.mesh,near=mesh.geometry
    const before=near.index.array.slice()
    const f=createFaceSelector()
    f.pair=prepareFace(near)
    assert.ok(f.pair,o.id)
    assert.equal(f.pair.far,null)
    assert.deepEqual(draw(near),before)
    assert.equal(near.index.array.byteLength-before.byteLength,11892)
    assert.equal(prepareFace(near),null)
    for(let i=0;i<3;i++)f.frame(mesh,eye,.002,.1,camera,screen)
    const far=mesh.geometry
    assert.ok(far!==near&&far.index===near.index)
    assert.equal(far.groups.length,0)
    assert.deepEqual(draw(far).subarray(0,before.length-55794),before.subarray(55794))
    const face=draw(far).subarray(before.length-55794)
    assert.ok(face.every(i=>i<101*93&&near.attributes.skinWeight.getX(i)===1))
    assert.equal((draw(near).length-draw(far).length)/3,16616)
    for(const key in near.attributes)assert.ok(near.attributes[key]===far.attributes[key])
    f.restore(mesh)
    assert.ok(mesh.geometry===near)
    assert.deepEqual(draw(mesh.geometry),before)
    far.dispose()
    actor.dispose()
  }
})

test('不符合原始拓扑、非空组和部分绘制不尝试替代索引',()=>{
  const actor=makeAvatar(profile),g=actor.mesh.geometry,initial=g.index.array
  g.addGroup(0,3)
  assert.equal(prepareFace(g),null)
  g.clearGroups()
  g.setDrawRange(0,3)
  assert.equal(prepareFace(g),null)
  g.setDrawRange(0,Infinity)
  initial[1245]++
  assert.equal(prepareFace(g),null)
  assert.ok(g.index.array===initial)
  actor.dispose()
})

test('按实际投影和身高选档，连续小于 4.5 像素才切，达到 5 像素当帧还原',()=>{
  const actor=makeAvatar(profile),mesh=actor.mesh,near=mesh.geometry
  const selector=createFaceSelector()
  selector.pair=prepareFace(near)
  const camera=lens()
  for(const fps of [30,60,120]){
    const step=(d,size=screen,k=1)=>{
      camera.position.z=d*.2
      camera.updateMatrixWorld()
      selector.frame(mesh,eye,.002*k,1/fps,camera,size)
      return mesh.geometry!==near
    }
    for(let i=0;i<fps;i++)assert.equal(step(i%2?16.5:17.5),false)
    assert.equal(step(16.5),false)
    for(let i=1;i<=.3*fps;i++)assert.equal(step(17.5),i===fps*.3)
    assert.equal(step(16.5),true)
    assert.equal(step(15),false)
    for(let i=0;i<fps;i++)step(17.5)
    // 200 cm projects to 4.94px at 17.5m (inside the hysteresis band).
    assert.equal(step(17.5,screen,200/180),true)
    assert.equal(step(16.5,screen,1),true)
    assert.equal(step(16.5,screen,200/180),false)
    for(let i=0;i<fps;i++)step(54,port)
    assert.equal(step(54,port),true)
    assert.equal(step(54,ultra),false)
    for(let i=0;i<fps;i++)step(54,port)
    assert.equal(step(24,port),false)
    for(let i=0;i<fps;i++)step(24)
    assert.equal(step(24,null),false)
    for(let i=0;i<fps;i++)step(24)
    camera.position.x=8
    assert.equal(step(24),false)
    camera.position.x=0
    for(let i=0;i<fps;i++)step(24)
    camera.zoom=3
    camera.updateProjectionMatrix()
    assert.equal(step(24),false)
    camera.zoom=1
    camera.updateProjectionMatrix()
    assert.equal(step(0),false)
  }
  selector.pair.far.dispose()
  actor.dispose()
})

// Use the project's real Three.js upload/disposal bookkeeping, with a
// counting GL sink only. This checks buffer lifetime, not GPU performance.
function uploadLedger(){
  const live=new Set(),info={memory:{geometries:0}}
  let uploads=0,deletions=0,released=0
  const gl={
    createBuffer:()=>{const b={};live.add(b);return b},
    deleteBuffer:b=>{assert.ok(live.delete(b));deletions++},
    bindBuffer(){},bufferData(){uploads++},
  }
  const attributes=WebGLAttributes(gl)
  const views=WebGLGeometries(gl,attributes,info,{releaseStatesOfGeometry(){released++}})
  function draw(mesh){
    const g=views.get(mesh,mesh.geometry)
    views.update(g)
    attributes.update(g.index,gl.ELEMENT_ARRAY_BUFFER)
  }
  return {draw,read:()=>[info.memory.geometries,live.size,uploads,deletions,released]}
}

test('近远同装同时在场，实际 Three 缓冲登记仅七份，最后离开才释放两种视图',()=>{
  for(const nearFirst of [true,false]){
    const pool=new Map(),outfit=outfits.find(o=>o.id===profile.look)
    const a=makeWalker(outfit,.2,pool),b=makeWalker(outfit,.2,pool)
    const x=a.root.children[0].children[0],y=b.root.children[0].children[0]
    const near=x.geometry,camera=lens(),gl=uploadLedger()
    const frame=(actor,d)=>{
      const packet=streetPose({pos:[0,(24-d)/5],y:.075,appearance:profile})
      actor.frame(packet,'idle',.1,camera,d,screen)
    }
    assert.ok(x.geometry===y.geometry)
    gl.draw(x);gl.draw(y)
    assert.deepEqual(gl.read(),[1,7,7,0,0])
    for(let i=0;i<3;i++){frame(a,6);frame(b,24)}
    const far=y.geometry
    assert.ok(x.geometry===near&&far!==near&&far.index===near.index)
    assert.equal(draw(near).length/3,58030)
    assert.equal(draw(far).length/3,41414)
    gl.draw(y);gl.draw(x)
    assert.deepEqual(gl.read(),[2,7,7,0,0])
    for(let i=0;i<3;i++){frame(b,6);frame(a,24);gl.draw(x);gl.draw(y)}
    assert.ok(x.geometry===far&&y.geometry===near)
    assert.equal(draw(near).length/3,58030)
    assert.equal(draw(far).length/3,41414)
    const first=nearFirst?b:a,last=nearFirst?a:b
    first.dispose()
    gl.draw(nearFirst?x:y)
    assert.deepEqual(gl.read(),[2,7,7,0,0])
    last.dispose()
    assert.deepEqual(gl.read(),[0,0,7,7,2])
    assert.equal(pool.size,0)
  }
})

test('街头同行上镜、乘客镜头与相机切回立即恢复真实细节，天台始终保持原网格',t=>{
  const scene=new Scene(),room=createCompanions({scene,zone:'street'})
  const saved=phoneLens.active
  t.after(()=>{room.dispose();phoneLens.active=saved})
  const camera=lens(),state=streetPose({pos:[0,0],appearance:profile,y:.075},null,{right:'tea',action:'sip'})
  const update=(n=1,id=null,pair=0,buffer=screen)=>{
    for(let i=0;i<n;i++)room.update([{id:1,state}],.1,camera,id,pair,buffer)
    return scene.getObjectByName('同行 · 角色').children[0].geometry.drawRange.start>0
  }
  assert.ok(update(4))
  assert.ok(!update(1,1))
  assert.ok(update(4))
  phoneLens.active=true
  assert.ok(!update())
  phoneLens.active=false
  assert.ok(update(4))
  assert.ok(!update(1,null,1))
  assert.ok(update(4))
  room.setLabelsVisible(false)
  assert.ok(!update(5))
  room.setLabelsVisible(true)
  assert.ok(update(4))
  room.focus(1,screen,true)
  assert.ok(!update())
  assert.ok(update(4))
  assert.ok(!update(1,null,0,null))
  assert.ok(update(4))
  camera.rotation.y=Math.PI
  camera.updateMatrixWorld()
  assert.ok(!update())
  camera.rotation.y=0
  camera.updateMatrixWorld()
  assert.ok(!update(2))
  assert.ok(update())
  const roof=makeWalker(outfits[state.look],1)
  const g=roof.root.children[0].children[0].geometry
  assert.equal(g.drawRange.count,Infinity)
  assert.equal(g.index.count/3,58030)
  roof.dispose()
})
