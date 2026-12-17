import {afterEach,test} from 'node:test'
import assert from 'node:assert/strict'
import {drive} from '../../drive/store.js'
import {roadZ} from '../avenue/axis.js'
import {makeAvatar} from '../avatar/character.js'
import {advanceWalker,radius} from '../collision/move.js'
import {registerBox,supportAt} from '../collision/world.js'
import {canLift,EDGE_GRACE,GRAVITY,isPhotoJumpBlocked,jump,motion,resetMotion} from '../contact.js'
import {phoneLens} from '../hand/state.js'
import {getState,sz} from '../store.js'
import {beginSlide,newMoves,queueLift,tryLift} from './slide.js'
import {advanceOnFoot,gesturePose,resetMoves} from './traversal.js'
import {attachFootInput,keys,RUN_SPEED,WALK_SPEED} from './useFootInput.js'
import {createWalker} from './walker.js'

const originX=-91.55,originZ=roadZ(originX,1),eye=.32
const flight=2*1.27/GRAVITY
const peakHeight=1.27**2/(2*GRAVITY)
const moves=newMoves()
const near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,`${a} vs ${b}`)

afterEach(()=>resetMoves(moves))

function advanceFor(seconds,fps,step){
  for(let i=0;i/fps<seconds-1e-10;i++)step(Math.min(1/fps,seconds-i/fps))
}

function runJump(fps,{vx=0,vz=0,airIx=0,airIz=0,duration=flight}={}){
  resetMotion()
  const pos=[originX,originZ]
  let peak=0
  jump(vx,vz)
  advanceFor(duration,fps,dt=>{
    advanceWalker(pos,airIx*dt,airIz*dt,dt)
    if(motion.height>peak)peak=motion.height
  })
  return {dx:pos[0]-originX,dz:pos[1]-originZ,peak,air:motion.air,land:motion.land}
}

test('惯性跳：跑跳距离大于走跳和立定跳，立定跳留在原地',()=>{
  const stand=runJump(60,{vx:0,duration:1.2})
  const walk=runJump(60,{vx:WALK_SPEED,duration:1.2})
  const run=runJump(60,{vx:RUN_SPEED,duration:1.2})
  near(stand.dx,0)
  near(stand.dz,0)
  near(walk.dx,WALK_SPEED*flight)
  near(run.dx,RUN_SPEED*flight)
  assert.ok(run.dx>walk.dx*2&&walk.dx>stand.dx)
  near(stand.peak,peakHeight,1e-4)
  near(run.peak,peakHeight,1e-4)
})

test('空中控制受限：侧移约为地面 20–30%，反打不能空中掉头，30/60 Hz 空中微调落点一致',()=>{
  const groundDist=RUN_SPEED*flight
  const side30=runJump(30,{vx:RUN_SPEED,airIz:RUN_SPEED,duration:flight})
  const side60=runJump(60,{vx:RUN_SPEED,airIz:RUN_SPEED,duration:flight})
  const sideRatio=side60.dz/groundDist
  assert.ok(sideRatio>=.2&&sideRatio<=.3,`空中侧移占比 ${(sideRatio*100).toFixed(1)}%`)
  near(side30.dx,side60.dx,1e-5)
  near(side30.dz,side60.dz,1e-5)
  near(side30.peak,side60.peak,1e-4)

  const rev30=runJump(30,{vx:RUN_SPEED,airIx:-RUN_SPEED,duration:flight})
  const rev60=runJump(60,{vx:RUN_SPEED,airIx:-RUN_SPEED,duration:flight})
  assert.ok(rev60.dx>groundDist*.5&&rev60.dx<groundDist)
  near(rev30.dx,rev60.dx,1e-5)
  // 空中反打在落地前仍保持前进速度，不会瞬间反向。
  resetMotion()
  const pos=[originX,originZ]
  jump(RUN_SPEED,0)
  advanceFor(flight-.02,60,dt=>advanceWalker(pos,-RUN_SPEED*dt,0,dt))
  assert.ok(motion.air&&motion.airX>.5)
})

test('落地缓冲：着地触发屈膝缓冲并平滑恢复，30/60 Hz 同步一致且再次起跳立即清零',()=>{
  const actor=makeAvatar({gender:'female',height:166})
  try{
    actor.pose(1/60,0,false,{air:false,land:0})
    const restHip=actor.rig.joints.hips.position.y
    const sampleAt=fps=>{
      resetMotion()
      const pos=[originX,originZ]
      jump(RUN_SPEED,0)
      advanceFor(1,fps,dt=>advanceWalker(pos,0,0,dt))
      const afterLand=motion.land
      advanceFor(.2,fps,dt=>advanceWalker(pos,0,0,dt))
      return {afterLand,settled:motion.land}
    }
    const r30=sampleAt(30),r60=sampleAt(60)
    assert.ok(r60.afterLand>.08&&r60.afterLand<.16)
    near(r30.afterLand,r60.afterLand,1e-6)
    assert.equal(r30.settled,0)
    assert.equal(r60.settled,0)

    actor.pose(1/60,0,false,{air:false,land:r60.afterLand})
    assert.ok(actor.rig.joints.hips.position.y<restHip-1.5)

    // 缓冲期间再次起跳，立即退出落地屈膝态。
    resetMotion()
    const pos=[originX,originZ]
    jump(0,0)
    advanceFor(1,60,dt=>advanceWalker(pos,0,0,dt))
    assert.ok(motion.land>0)
    jump(0,0)
    advanceWalker(pos,0,0,1/60)
    assert.equal(motion.air,true)
    assert.equal(motion.land,0)
  }finally{actor.dispose()}
})

test('边缘宽限：走出台沿窗口内可跳、窗口外不可跳，且 30/60 Hz 高度与距离一致',t=>{
  const ledgeH=.09
  t.after(registerBox({x:originX,z:originZ,w:.26,d:.26,height:ledgeH}))
  function walkOffAndJump(fps,delay){
    resetMoves(moves)
    const pos=[originX,originZ]
    jump(0,0)
    advanceFor(1,fps,dt=>advanceWalker(pos,0,0,dt))
    near(motion.height,ledgeH)
    const stride=Math.min(.01,1/fps)
    for(let i=0;i*stride<1&&supportAt(...pos,radius,ledgeH)>0;i++){
      advanceWalker(pos,stride,0,stride)
    }
    assert.equal(supportAt(...pos,radius,ledgeH),0)
    advanceFor(delay,fps,dt=>advanceWalker(pos,dt,0,dt))
    assert.ok(motion.air&&motion.up<0)
    const startX=pos[0],canBefore=canLift()
    queueLift(moves,0,0)
    const jumped=tryLift(moves,canBefore,jump)
    let peak=motion.height
    advanceFor(1.2,fps,dt=>{
      advanceWalker(pos,0,0,dt)
      if(motion.height>peak)peak=motion.height
    })
    return {canBefore,jumped,peak,dx:pos[0]-startX}
  }
  assert.ok(EDGE_GRACE>=.1&&EDGE_GRACE<=.15)
  const in30=walkOffAndJump(30,.1),in60=walkOffAndJump(60,.1)
  assert.equal(in30.canBefore,true)
  assert.equal(in30.jumped,true)
  assert.equal(in60.jumped,true)
  assert.ok(in60.peak>ledgeH+.2)
  near(in30.peak,in60.peak,2e-3)
  near(in30.dx,in60.dx,1e-4)

  const out30=walkOffAndJump(30,.14),out60=walkOffAndJump(60,.14)
  assert.equal(out30.canBefore,false)
  assert.equal(out30.jumped,false)
  assert.equal(out60.jumped,false)
  assert.ok(out60.peak<ledgeH)
})

test('跳跃缓冲：落地前 0.09 s 按空格自动连跳，0.15 s 过期，30/60 Hz 行为一致',()=>{
  function testBuffer(fps,early){
    resetMoves(moves)
    const pos=[originX,originZ]
    const frame=dt=>advanceOnFoot(pos,moves,dt,0,0,false,false,0,eye)
    jump(0,0)
    advanceFor(flight-early,fps,frame)
    assert.ok(motion.air&&motion.up<0)
    queueLift(moves,RUN_SPEED,0)
    assert.equal(tryLift(moves,canLift(),jump),false)
    let relaunched=false,peak=0
    for(let i=0;i<Math.ceil((early+1.2)*fps);i++){
      frame(1/fps)
      if(motion.up>0)relaunched=true
      if(relaunched&&motion.height>peak)peak=motion.height
    }
    return {relaunched,peak,dx:pos[0]-originX}
  }
  const hit30=testBuffer(30,.09),hit60=testBuffer(60,.09)
  assert.equal(hit30.relaunched,true)
  assert.equal(hit60.relaunched,true)
  near(hit30.dx,RUN_SPEED*flight,1e-5)
  near(hit60.dx,RUN_SPEED*flight,1e-5)
  near(hit30.peak,hit60.peak,2e-3)

  const miss30=testBuffer(30,.15),miss60=testBuffer(60,.15)
  assert.equal(miss30.relaunched,false)
  assert.equal(miss60.relaunched,false)
  near(miss30.dx,0)
  near(miss60.dx,0)
})

test('滑铲与滑跳：奔跑触发滑铲、滑铲中按空格继承滑铲速度且 30/60 Hz 一致',()=>{
  assert.equal(beginSlide(moves,WALK_SPEED,0,false,false),false)
  function simSlideJump(fps){
    resetMoves(moves)
    const pos=[originX,originZ]
    const step=(dt,vx=0)=>advanceOnFoot(pos,moves,dt,vx*dt,0,false,vx===RUN_SPEED,-Math.PI/2,eye)
    advanceFor(.1,fps,dt=>step(dt,RUN_SPEED))
    assert.ok(beginSlide(moves,RUN_SPEED,0,true,false))
    advanceFor(.25,fps,dt=>step(dt,0))
    const slideSpeed=moves.speed
    assert.ok(slideSpeed>1.5&&slideSpeed<RUN_SPEED)
    queueLift(moves,0,0)
    assert.ok(tryLift(moves,canLift(),jump))
    const takeoff=pos[0]
    let sawPose=false,peak=0
    advanceFor(1.2,fps,dt=>{
      step(dt,0)
      if(motion.air&&gesturePose.slideJump>.5)sawPose=true
      if(motion.height>peak)peak=motion.height
    })
    return {slideSpeed,jumpDist:pos[0]-takeoff,peak,sawPose}
  }
  const s30=simSlideJump(30),s60=simSlideJump(60)
  assert.ok(s30.sawPose&&s60.sawPose)
  near(s30.slideSpeed,s60.slideSpeed,1e-6)
  near(s30.jumpDist,s30.slideSpeed*flight,1e-5)
  near(s30.jumpDist,s60.jumpDist,1e-5)
  near(s30.peak,s60.peak,2e-3)
})

test('拍照模式屏蔽跳跃与滑铲：P 键纯取景和 B 键手机相机均释放空格给快门，退出后恢复',t=>{
  const saved={
    window:globalThis.window,document:globalThis.document,
    photoActive:drive.photoActive,mode:drive.mode,vehicle:drive.vehicle,
    lens:phoneLens.active,panel:getState().panel,scene:{...sz},keys:{...keys},
  }
  const classes=new Set()
  const win=globalThis.window=new EventTarget()
  globalThis.document=Object.assign(new EventTarget(),{
    body:{classList:{add:c=>classes.add(c),remove:c=>classes.delete(c),contains:c=>classes.has(c)}},
  })
  const walker=createWalker(),yaw={current:-Math.PI/2},pitch={current:0}
  const detach=attachFootInput({
    gl:{domElement:Object.assign(new EventTarget(),{style:{}})},spring:{reset(){},push(){}},
    moves:walker.moves,camYawRef:yaw,pitchRef:pitch,
  })
  t.after(()=>{
    detach()
    walker.dispose()
    resetMoves(walker.moves)
    drive.photoActive=saved.photoActive
    drive.mode=saved.mode
    drive.vehicle=saved.vehicle
    phoneLens.active=saved.lens
    getState().panel=saved.panel
    Object.assign(sz,saved.scene)
    for(const k in keys)delete keys[k]
    Object.assign(keys,saved.keys)
    globalThis.window=saved.window
    globalThis.document=saved.document
  })
  drive.mode='walk';drive.vehicle=null;drive.photoActive=false;phoneLens.active=false
  getState().panel=null
  sz.pos=[originX,originZ]
  const tick=()=>walker.step(1/60,yaw,pitch,eye)
  const key=(code,type='keydown')=>{
    const e=Object.assign(new Event(type,{cancelable:true}),{code})
    win.dispatchEvent(e)
    return e.defaultPrevented
  }
  tick()

  for(const [name,enter,leave] of [
    ['drive.photoActive',()=>{drive.photoActive=true},()=>{drive.photoActive=false}],
    ['phoneLens.active',()=>{phoneLens.active=true},()=>{phoneLens.active=false}],
    ['body.photo-mode',()=>{classes.add('photo-mode')},()=>{classes.delete('photo-mode')}],
  ]){
    // 先在空中缓存一次跳跃，进入拍照模式后应立即取消，不得误跳。
    queueLift(walker.moves,RUN_SPEED,0)
    enter()
    assert.equal(isPhotoJumpBlocked(),true,name)
    tick()
    assert.equal(walker.moves.queued,0,name)
    assert.equal(key('Space'),false,name+' 空格留给快门')
    assert.equal(keys.Space,undefined,name)
    assert.equal(motion.queued,false,name)
    assert.equal(walker.moves.queued,0,name)
    key('ShiftLeft');key('KeyW')
    assert.equal(key('KeyC'),false,name+' C 键不触发滑铲')
    assert.equal(walker.moves.speed,0,name)
    key('KeyC','keyup');key('KeyW','keyup');key('ShiftLeft','keyup')
    key('Space','keyup')
    delete keys.Space
    jump(RUN_SPEED,0)
    assert.equal(motion.queued,false,name+' 直接调用 jump 也应屏蔽')
    leave()
    assert.equal(isPhotoJumpBlocked(),false,name)
  }

  // 退出拍照模式后正常恢复跳跃。
  assert.equal(key('Space'),true)
  assert.equal(motion.queued,true)
  key('Space','keyup')
  tick()
  assert.equal(motion.air,true)
  assert.ok(motion.height>0)
})
