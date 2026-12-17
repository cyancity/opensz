import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,ShaderLib,Vector4} from 'three'
import {makeCrowd,walkerStyle,walkerMaterial,walkerUniforms} from '../crowd.js'
import {conversation} from './conversation.js'
import {voicePose,mouthAt} from './voicePose.js'

const listener={pos:[0,0],stepFloor:.075}
const quality={traffic:0,distance:0,effects:0}
function actor(z=-1.58){
  return {x:0,y:.075,z,yaw:0,style:walkerStyle(1,()=>.5,'bay'),placed:true,
    paused:true,speed:.29,generation:8,chat:.8}
}
function cameraFor(aspect=390/844){
  const camera=new PerspectiveCamera(72,aspect,.014,380)
  camera.position.set(0,.366,0)
  return camera
}
function compiled(material){
  const shader={...ShaderLib[material.isMeshStandardMaterial?'standard':'lambert'],uniforms:{}}
  material.onBeforeCompile(shader)
  return shader
}

test('挤在镜头前的 12 人仍给 8 米交谈者一个近景名额，身后与离场不抢座',t=>{
  const samples=[]
  const crowd=makeCrowd(13,(i,g,now)=>{samples.push([i,g,now]);return .68})
  t.after(()=>crowd.dispose())
  const nearer=Array.from({length:12},(_,i)=>({...actor(-.39-i*.09),chat:0}))
  const speaker=actor()
  speaker.style.extra=2
  const rows=nearer.concat(speaker)
  const close=crowd.group.children[4]
  const {iGait}=close.geometry.attributes
  const {uStreetCue}=compiled(close.material).uniforms
  function focused(){
    for(let i=0;i<close.count;i++)if(iGait.getW(i)>=4)return i
    return -1
  }
  for(const aspect of [390/844,844/390,16/9]){
    const camera=cameraFor(aspect)
    for(const traffic of [0,1,2,3]){
      const frame=(time,player=listener)=>crowd.update(rows,rows.length,camera,{...quality,traffic},time,player)
      samples.length=0
      frame(1)
      assert.equal(close.count,[2,4,7,10][traffic])
      const i=focused()
      assert.ok(i>=0)
      assert.ok(Math.abs(close.instanceMatrix.array[16*i+14]-speaker.z)<1e-5)
      assert.equal(iGait.getW(i),6)
      assert.equal(uStreetCue.value.w,.68)
      assert.deepEqual(samples[0].slice(0,2),[12,8])
      assert.ok(Number.isFinite(samples[0][2]))
      const version=iGait.version
      for(let j=1;j<=50;j++)frame(1+j/30)
      assert.equal(iGait.version,version,'表情更新不重传整批装饰和步态')
      assert.equal(samples.length,51)
      frame(3,null)
      assert.equal(focused(),-1)
      assert.deepEqual(uStreetCue.value.toArray(),[0,0,0,0])
      speaker.z=.52
      frame(3.1)
      assert.equal(focused(),-1)
      assert.equal(close.count,[2,4,7,10][traffic])
      speaker.z=-1.58
      speaker.down=1
      frame(3.2)
      assert.equal(focused(),-1)
      speaker.down=0
      speaker.chat=0
      frame(3.3)
      assert.equal(focused(),-1)
      assert.equal(samples.length,51)
      speaker.chat=.8
    }
  }
})

test('视线随身高与朝向，眨眼和轻点头只在当前会话内，减少动态效果保留朗读',()=>{
  const cue=new Vector4(0,0,0,0),motion={matches:false}
  const n=actor(-.3)
  n.style.scale=1
  n.style.phase=0
  const tick=conversation(cue,()=>.42,motion)
  n.yaw=.39
  tick(n,3,0,listener,150)
  tick(n,3,.1,listener,150)
  assert.ok(cue.x>0&&cue.y<0)
  tick(n,3,.2,listener,200)
  assert.ok(cue.x<0)
  assert.equal(cue.z,0)
  tick(n,3,.4475,listener,180)
  assert.ok(cue.z>.99)
  tick(n,3,.6,listener,180)
  assert.equal(cue.z,0)
  motion.matches=true
  tick(n,3,.61,listener,180)
  assert.deepEqual(cue.toArray(),[0,0,0,.42])
  motion.matches=false
  n.yaw=0
  n.generation++
  tick(n,3,.62,listener)
  tick(n,3,1.01,listener)
  assert.ok(cue.x>.02&&cue.x<.07)
  tick(null,-1,1.02,listener)
  assert.deepEqual(cue.toArray(),[0,0,0,0])
})

test('没有发声就不开口，回收同槽换代、按下静音和转到合影立即收口',()=>{
  const cue=new Vector4(0,0,0,0),n=actor()
  let clock=200
  const tick=conversation(cue,(slot,generation)=>mouthAt(slot,generation,clock))
  tick(n,3,1,listener)
  assert.equal(cue.w,0)
  const line=voicePose('3',8,()=>clock)()
  clock+=98
  tick(n,3,1.1,listener)
  assert.ok(cue.w>.3)
  n.generation++
  tick(n,3,1.2,listener)
  assert.equal(cue.w,0)
  const next=voicePose(3,9,()=>clock)()
  line.stop()
  clock+=98
  tick(n,3,1.3,listener)
  assert.ok(cue.w>.3)
  tick(n,3,1.31,null)
  assert.deepEqual(cue.toArray(),[0,0,0,0])
  next.stop()
  tick(n,3,1.4,listener)
  assert.equal(cue.w,0)
})

test('仅近景实例启用脸部 UV，眼镜帽子与回礼保持，独立模型与中远景无表情采样',t=>{
  const crowd=makeCrowd(1,()=>.24)
  const stand=walkerMaterial(walkerUniforms())
  t.after(()=>{crowd.dispose();stand.map?.dispose();stand.dispose()})
  const [far,,mid,,near]=crowd.group.children
  const shader=compiled(near.material)
  assert.match(shader.vertexShader,/vStreetFace=\(aSlot==6\./)
  assert.match(shader.vertexShader,/accessories=mod\(iGait.w,4\.\)/)
  assert.match(shader.fragmentShader,/vStreetFace>\.5/)
  assert.equal(shader.fragmentShader.match(/texture2D\(map,streetUv\)/g).length,1)
  for(const m of [far.material,mid.material,stand])assert.doesNotMatch(compiled(m).fragmentShader,/vStreetFace/)
  const n=actor(-.8),camera=cameraFor()
  n.answer=1
  n.wave=.7
  for(let extra=0;extra<=3;extra++){
    n.style.extra=extra
    for(const chat of [.8,0]){
      n.chat=chat
      crowd.update([n],1,camera,quality,.5,listener)
      const gait=near.geometry.attributes.iGait
      assert.equal(gait.getW(0),extra+(chat?4:0))
      assert.ok(Math.abs(gait.getY(0)+1.7)<1e-6)
    }
  }
})
