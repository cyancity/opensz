import assert from 'node:assert/strict'
import test from 'node:test'
import {createHash} from 'node:crypto'
import {BufferGeometry,Scene,Vector3} from 'three'
import {normalizeAppearance} from '../../avatar/appearance.js'
import {makeAvatar} from '../../avatar/character.js'
import {outfitById,outfits} from '../../avatar/lookbook.js'
import {poseNames,roofPose,streetPose} from '../pose.js'
import {createCompanions} from './index.js'
import {peerGeometry} from './peerGeometry.js'
import {makeWalker} from './walker.js'

const preset=outfitById('library')
const subject={look:preset.id}
const meshOf=walker=>walker.root.children[0].children[0]
function signature(g){
  const h=createHash('sha256')
  for(const a of [g.index,...Object.values(g.attributes)])h.update(a.array)
  return h.digest('hex')
}

test('30 种预设共享静态表面，所有索引与顶点属性逐字节等于独立造型',()=>{
  const pool=new Map(),borrow=peerGeometry(pool)
  for(const o of outfits){
    const p=normalizeAppearance({look:o.id})
    const own=makeAvatar(p,o.top),a=makeAvatar({look:o.id},o.top,borrow)
    const b=makeAvatar(p,o.top.toUpperCase(),peerGeometry(pool))
    const g=a.mesh.geometry
    assert.ok(b.mesh.geometry===g&&own.mesh.geometry!==g,o.id)
    assert.equal(signature(g),signature(own.mesh.geometry),o.id)
    assert.ok(a.mesh.skeleton!==b.mesh.skeleton&&a.mesh.material!==b.mesh.material)
    let disposed=0
    g.addEventListener('dispose',()=>disposed++)
    a.dispose();own.dispose();a.dispose()
    assert.equal(disposed,0)
    b.dispose();b.dispose()
    assert.equal(disposed,1)
    assert.equal(pool.size,0)
  }
})

test('归一化后的全部外观字段、上衣配色和场景池都隔离，个人改装不串色',()=>{
  const pool=new Map(),other=new Map(),borrow=peerGeometry(pool)
  const p=normalizeAppearance(subject),a=makeAvatar(p,preset.top,borrow)
  const changes={
    gender:'male',height:190,build:'athletic',skin:'#ffe6d7',hair:'bob',hairColor:'#abcabc',
    pants:'#cdb490',bag:false,pack:'sling',glasses:false,look:'study',details:false,
  }
  assert.deepEqual(Object.keys(changes).sort(),Object.keys(p).sort())
  for(const [key,value] of Object.entries(changes)){
    assert.notEqual(value,p[key])
    const actor=makeAvatar({...p,[key]:value},preset.top,borrow)
    assert.ok(actor.mesh.geometry!==a.mesh.geometry,key)
    actor.dispose()
  }
  const b=makeAvatar(p,'#aabbcc',borrow),c=makeAvatar(p,preset.top,peerGeometry(other))
  assert.notEqual(signature(b.mesh.geometry),signature(a.mesh.geometry))
  assert.ok(c.mesh.geometry!==a.mesh.geometry)
  a.dispose();b.dispose();c.dispose()
  assert.equal(pool.size+other.size,0)
})

// Minimal drawing stubs to exercise real Three.js portrait ownership,
// focus uniforms and blink callbacks. This test makes no visual assertions.
function paintContext(t){
  const oldDoc=globalThis.document,oldPath=globalThis.Path2D
  t.after(()=>{
    if(oldDoc===undefined)delete globalThis.document
    else globalThis.document=oldDoc
    if(oldPath===undefined)delete globalThis.Path2D
    else globalThis.Path2D=oldPath
  })
  const gradient=()=>({addColorStop(){}})
  const target={createLinearGradient:gradient,createRadialGradient:gradient}
  globalThis.document={createElement:()=>({
    getContext:()=>new Proxy(target,{get:(obj,k)=>obj[k]??(()=>{})}),
  })}
  globalThis.Path2D=class{}
  return target
}
function eyeUniforms(mesh){
  const shader={uniforms:{},fragmentShader:'#include <common>\n#include <map_fragment>'}
  mesh.material.onBeforeCompile(shader)
  return shader.uniforms
}

test('同装同色两位同伴各自坐下、举杯、站立、眨眼、聚焦，退出后剩余一位可继续',t=>{
  const pool=new Map()
  paintContext(t)
  const a=makeWalker(preset,1,pool),b=makeWalker(preset,1,pool)
  t.after(()=>{a.dispose();b.dispose()})
  const x=meshOf(a),y=meshOf(b),g=x.geometry,bytes=signature(g)
  assert.ok(y.geometry===g)
  x.skeleton.computeBoneTexture()
  y.skeleton.computeBoneTexture()
  assert.ok(x.skeleton.boneTexture!==y.skeleton.boneTexture)
  assert.ok(x.skeleton.boneMatrices!==y.skeleton.boneMatrices)
  assert.ok(x.material.map.image!==y.material.map.image&&x.material.map!==y.material.map)
  assert.deepEqual([x.material.map.image.width,x.material.map.image.height],[512,768])
  for(let i=0;i<x.skeleton.bones.length;i++)assert.ok(x.skeleton.bones[i]!==y.skeleton.bones[i])
  const u=eyeUniforms(x),v=eyeUniforms(y)
  assert.ok(u.avatarBlink!==v.avatarBlink&&u.portraitDetail!==v.portraitDetail)
  const sitting=roofPose({x:-3.618,z:-.31,seat:{}},subject,{right:'tea',action:'sip'})
  const standing=roofPose({x:1,z:-.31},{...subject,height:192})
  b.frame(standing,poseNames[standing.pose],.03)
  for(let i=0;i<109;i++)a.frame(sitting,poseNames[sitting.pose],.03)
  assert.ok(u.avatarBlink.value>.94&&v.avatarBlink.value===0)
  a.focus({width:3840,height:2160},true)
  assert.equal(u.avatarBlink.value,0)
  assert.equal(u.portraitDetail.value.x,1/3)
  assert.equal(v.portraitDetail.value.x,0)
  const height=o=>o.root.getObjectByName('hips').getWorldPosition(new Vector3()).y
  assert.ok(height(a)<.7&&height(b)>.96)
  assert.ok(a.root.getObjectByName('随身物品').visible)
  assert.equal(b.root.getObjectByName('随身物品'),undefined)
  const released=[]
  for(const [i,item] of [g,x.material,x.material.map,y.material,y.material.map,
    x.skeleton.boneTexture,y.skeleton.boneTexture].entries()){
    item.addEventListener('dispose',()=>released.push(i))
  }
  a.dispose();a.dispose()
  assert.deepEqual(released.sort(),[1,2,5])
  for(let i=0;i<108;i++)b.frame(standing,poseNames[standing.pose],.03)
  assert.ok(v.avatarBlink.value>.94)
  assert.equal(signature(g),bytes)
  b.dispose()
  assert.deepEqual(released.sort(),[0,1,2,3,4,5,6])
  assert.equal(pool.size,0)
})

test('独立编辑器角色重新挂载后的骨纹理仍可释放',()=>{
  const actor=makeAvatar(subject)
  const {skeleton}=actor.mesh
  for(let mount=0;mount<2;mount++){
    skeleton.computeBoneTexture()
    let released=0
    skeleton.boneTexture.addEventListener('dispose',()=>released++)
    actor.dispose()
    assert.equal(released,1)
    assert.equal(skeleton.boneTexture,null)
  }
})

test('七人错峰加入、换装、登车、断网、重连和场景销毁后到达的帧保持引用有效',async t=>{
  const scene=new Scene(),room=createCompanions({scene,zone:'street'})
  t.after(()=>room.dispose())
  const members=Array.from({length:7},(_,i)=>({id:i+1,state:streetPose({
    appearance:{look:'library',height:150+i*7},pos:[-91+i*.25,-195.51],
  })}))
  const mesh=id=>scene.getObjectByName('同行 #'+id).getObjectByName('同行 · 角色').children[0]
  const draw=(peers,n=1)=>{for(let i=0;i<n;i++)room.update(peers,.1)}
  draw(members,7)
  const g=mesh(1).geometry
  let releases=0
  g.addEventListener('dispose',()=>releases++)
  assert.equal(room.subjects().length,7)
  for(const p of members)assert.ok(mesh(p.id).geometry===g)
  const others=members.slice(1)
  draw([{id:1,state:streetPose({pos:[0,0],look:'study'})},...others],4)
  assert.ok(mesh(1).geometry!==g)
  draw([{id:1,state:streetPose({pos:[0,0]},{id:'city-hatch'})},...others],4)
  assert.equal(room.subjects().length,6)
  draw(members,4)
  assert.ok(mesh(1).geometry===g)
  draw(members.map(p=>({...p,online:p.id===7})))
  assert.equal(releases,0)
  draw([])
  assert.equal(releases,1)
  draw(members,2)
  assert.ok(mesh(1).geometry!==g)
  let returned=0
  mesh(1).geometry.addEventListener('dispose',()=>returned++)
  const late=Promise.resolve().then(()=>draw(members,7))
  room.dispose();room.dispose()
  await late
  assert.equal(returned,1)
  assert.equal(scene.children.length,0)
  assert.deepEqual(room.subjects(),[])
})

test('失败的构建、销毁中再次进场与旧释放回调均不覆盖新实例',async()=>{
  const pool=new Map(),borrow=peerGeometry(pool)
  assert.throws(()=>borrow('a',()=>{throw new Error('cancelled')}),/cancelled/)
  assert.throws(()=>borrow('a',()=>Promise.resolve()),/completed/)
  assert.equal(pool.size,0)
  let calls=0,again
  const build=()=>{calls++;return new BufferGeometry()}
  const first=borrow('a',build),second=borrow('a',build)
  assert.equal(calls,1)
  first.geometry.addEventListener('dispose',()=>{again=borrow('a',build)})
  const late=Promise.resolve().then(first.release)
  first.release();second.release()
  await late
  assert.ok(again.geometry!==first.geometry)
  const current=borrow('a',build)
  assert.ok(current.geometry===again.geometry)
  assert.equal(calls,2)
  again.release();current.release()
  assert.equal(pool.size,0)
})

test('贴图生成和缩图异常不遗留引用，也不提前释放仍在场同伴的几何',t=>{
  const pool=new Map(),a=makeWalker(preset,1,pool)
  let releases=0
  meshOf(a).geometry.addEventListener('dispose',()=>releases++)
  const c=paintContext(t)
  c.drawImage=()=>{throw new Error('lost device')}
  assert.throws(()=>makeWalker(preset,1,pool),/lost device/)
  globalThis.document.createElement=()=>{throw new Error('no canvas')}
  assert.throws(()=>makeWalker(preset,1,pool),/no canvas/)
  assert.equal(releases,0)
  a.dispose()
  assert.equal(releases,1)
  assert.equal(pool.size,0)
})
