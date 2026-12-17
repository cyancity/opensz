import test from 'node:test'
import assert from 'node:assert/strict'
import {roadZ} from '../avenue/axis.js'
import {motion} from '../contact.js'
import {getState,sz} from '../store.js'
import {attachFootInput,keys} from './useFootInput.js'
import {createWalker} from './walker.js'
import {resetMoves} from './traversal.js'

const start=-91.55
function setup(t,hz){
  const scene={...sz},state=getState(),panel=state.panel,savedKeys={...keys}
  const win=globalThis.window,doc=globalThis.document
  globalThis.window=new EventTarget()
  globalThis.document=new EventTarget()
  const {moves,step}=createWalker()
  const yaw={current:-Math.PI/2},pitch={current:0}
  sz.pos=[start,roadZ(start,1)]
  state.panel=null
  resetMoves(moves)
  const detach=attachFootInput({
    gl:{domElement:Object.assign(new EventTarget(),{style:{}})},spring:{reset(){}},
    moves,camYawRef:yaw,pitchRef:pitch
  })
  t.after(()=>{
    detach()
    resetMoves(moves)
    globalThis.window=win
    globalThis.document=doc
    state.panel=panel
    Object.assign(sz,scene)
    for(const k in keys)delete keys[k]
    Object.assign(keys,savedKeys)
  })
  function pressJump(){
    for(const type of ['keydown','keyup']){
      for(const code of ['ShiftLeft','KeyW','Space']){
        window.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),{code}))
      }
    }
  }
  const tick=()=>step(1/hz,yaw,pitch,.32)
  function interrupt(signal){
    if(signal==='phone')state.panel='phone'
    else if(signal==='hidden'){
      document.hidden=true
      document.dispatchEvent(new Event('visibilitychange'))
      document.hidden=false
    }else window.dispatchEvent(new Event(signal))
    tick()
    state.panel=null
  }
  return {moves,pressJump,tick,interrupt}
}

for(const hz of [30,60,120,144]){
  for(const signal of ['blur','hidden','pagehide','phone','sz-controls-release']){
    test(`${hz} Hz ${signal} 取消待起跳和落地缓存，保留已起跳的惯性`,t=>{
      const {moves,pressJump,tick,interrupt}=setup(t,hz)
      const origin=[...sz.pos]
      pressJump()
      assert.ok(motion.queued&&motion.launch)
      interrupt(signal)
      tick()
      assert.deepEqual(sz.pos,origin)
      assert.equal(motion.air,false)
      assert.equal(motion.height,0)
      assert.equal(motion.queued,false)
      assert.equal(motion.launch,null)

      // 同帧松开 W 和空格仍可起跳。100 ms 后清输入，再在落地前取消下一跳。
      pressJump()
      const early=Math.floor(.1*hz),late=Math.floor(.87*hz)
      for(let i=0;i<early;i++)tick()
      assert.ok(motion.air&&motion.up>0)
      interrupt(signal)
      for(let i=early+1;i<late;i++)tick()
      assert.ok(motion.air&&motion.up<0)
      pressJump()
      assert.ok(moves.queued>0)
      interrupt(signal)
      assert.equal(moves.queued,0)
      for(let i=late+1;i<1.2*hz;i++)tick()
      assert.equal(motion.air,false)
      assert.equal(motion.height,0)
      assert.ok(Math.abs((sz.pos[0]-start)*5-10.27206)<1e-5)
    })
  }
}
