import test from 'node:test'
import assert from 'node:assert/strict'
import {drive} from '../../drive/store.js'
import {getState,sz} from '../store.js'
import {assessOffense,isRestricted,restoreLaw} from '../order/law.js'
import {roadZ} from '../avenue/axis.js'
import {touch} from '../touch/input.js'
import {attachFootInput,keys,quick,RUN_SPEED,WALK_SPEED} from './useFootInput.js'
import {createWalker} from './walker.js'
import {resetMoves} from './traversal.js'

test('停驾下车后从停车点走跑跳和转向，打开轮盘或手机仍暂停移动',t=>{
  const state=getState(),walker=createWalker()
  const yaw={current:-Math.PI/2},pitch={current:0},dt=1/30
  const oldWindow=globalThis.window,oldDocument=globalThis.document
  globalThis.window=new EventTarget()
  globalThis.document=new EventTarget()
  const canvas=Object.assign(new EventTarget(),{style:{}})
  const detach=attachFootInput({
    gl:{domElement:canvas},spring:{reset(){},push(){}},
    moves:walker.moves,camYawRef:yaw,pitchRef:pitch
  })
  const key=(code,type='keydown')=>window.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),{code}))
  const law=state.law,panel=state.panel,scene={...sz},input={...touch}
  const {vehicle,mode}=drive
  t.after(()=>{
    detach()
    globalThis.window=oldWindow
    globalThis.document=oldDocument
    Object.assign(state,{law,panel})
    Object.assign(sz,scene)
    Object.assign(drive,{vehicle,mode})
    Object.assign(touch,input)
    delete keys.KeyW
    delete keys.Space
    quick.open=false
    resetMoves(walker.moves)
  })
  for(let i=0;i<3;i++)state.law=assessOffense(state,'pedestrian').law
  state.law=restoreLaw(state)
  assert.equal(isRestricted(state),true)
  const step=()=>walker.step(dt,yaw,pitch,.32)
  drive.mode='drive'
  drive.vehicle={kind:'car'}
  assert.equal(step(),null)
  const x=-91.55,z=roadZ(x,1)
  sz.pos=[x,z]
  drive.mode='walk'
  drive.vehicle=null
  key('KeyW')
  assert.equal(step().still,false)
  assert.ok(Math.abs(sz.pos[0]-x-WALK_SPEED*dt)<1e-6)
  assert.equal(sz.running,false)
  key('KeyW','keyup')
  touch.y=1
  touch.run=true
  step()
  assert.ok(Math.abs(sz.pos[0]-x-(WALK_SPEED+RUN_SPEED)*dt)<1e-6)
  assert.equal(sz.running,true)
  const stop=[...sz.pos]
  quick.open=true
  step()
  assert.deepEqual(sz.pos,stop)
  quick.open=false
  state.panel='phone'
  step()
  assert.deepEqual(sz.pos,stop)
  state.panel=null
  key('Space')
  key('Space','keyup')
  const {motion}=step()
  assert.ok(motion.air&&motion.height>0)
  touch.y=0
  touch.run=false
  for(let i=0;i<35;i++)step()
  assert.equal(motion.air,false)
  assert.ok(sz.pos[0]>stop[0]+1)
  const pointer={pointerId:1,button:0,buttons:1,pointerType:'mouse',clientX:0,clientY:0}
  canvas.dispatchEvent(Object.assign(new Event('pointerdown'),pointer))
  canvas.dispatchEvent(Object.assign(new Event('pointermove'),pointer,{clientX:30}))
  step()
  assert.notEqual(sz.viewYaw,-Math.PI/2)
  assert.equal(sz.viewYaw,yaw.current)
  assert.equal(isRestricted(state),true)
})
