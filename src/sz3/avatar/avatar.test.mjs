import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { makeAvatar } from './character.js'
import { avatarScale, eyeHeight } from './appearance.js'

test('adult rig is one indexed draw with finite attributes and normalised skin weights',()=>{
  for (const [gender,hair] of [['female','bob'],['male','crop'],['female','pony'],['male','part']]){
    const actor=makeAvatar({gender,hair,glasses:true,bag:true})
    const {geometry:g,skeleton}=actor.mesh
    assert.ok(g.index && g.index.count/3<65000)
    assert.equal(g.groups.length,0)
    assert.ok(!Array.isArray(actor.mesh.material))
    for(const attr of Object.values(g.attributes)){
      assert.equal(attr.count,g.attributes.position.count)
      assert.ok(attr.array.every(Number.isFinite))
    }
    assert.ok(g.attributes.skinIndex.array.every(value=>value<skeleton.bones.length))
    for(let i=0;i<g.attributes.skinWeight.count;i++){
      const w=g.attributes.skinWeight
      assert.ok(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)<.00001)
    }
    actor.dispose()
  }
})

test('feet remain planted through a walking cycle, running has flight and jumping tucks both feet',()=>{
  const actor=makeAvatar({gender:'female',height:166})
  const mesh=actor.mesh, pos=mesh.geometry.attributes.position
  const feet=[], v=new T.Vector3()
  for(let i=0;i<pos.count;i++) if (pos.getY(i)<1.6) feet.push(i)
  const ground=()=>{
    mesh.updateMatrixWorld(true)
    let floor=Infinity
    for(const i of feet){
      v.fromBufferAttribute(pos,i)
      mesh.applyBoneTransform(i,v)
      floor=Math.min(floor,v.y)
    }
    return floor
  }
  assert.ok(Math.abs(ground())<.3)
  for(let i=0;i<100;i++){
    actor.pose(1/60,1.5,false,null)
    assert.ok(Math.abs(ground())<.6)
  }
  let contact=false,flight=false
  for(let i=0;i<90;i++){
    actor.pose(1/60,6,true,null)
    const y=ground()
    assert.ok(y>-.4)
    if(y<.25)contact=true
    if(y>2.5)flight=true
  }
  assert.ok(contact&&flight)
  for(let i=0;i<18;i++)actor.pose(1/60,1,false,{air:true})
  assert.ok(ground()>4)
  const eye=mesh.skeleton.getBoneByName('eyes')
  const bind=eye.position.y+154
  for (const height of [150,166,180,200]) assert.ok(Math.abs(eyeHeight({height})-bind*avatarScale({height}))<.00001)
  actor.dispose()
})
