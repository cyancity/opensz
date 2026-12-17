import test from 'node:test'
import assert from 'node:assert/strict'
import { setup,pose } from './circleFixture.mjs'
import { SIGNAL_PERIOD } from './roomRules.js'

for(const mode of ['direct','room'])test(mode+' 静止合影只在授权窗口内按固定间隔刷新',async t=>{
  const {c,tick,host,direct}=setup(t)
  const phone=mode==='room'?host():await direct()
  const packets=()=>phone.sent.filter(p=>p.op==='state').map(p=>p.state??p.value)
  const standing=pose({scene:'roof',x:0,z:0,pose:0,gesture:0})
  function push(gesture,repeat){
    const state={...standing,gesture}
    for(let i=0;i<repeat;i++){
      c.publish(state)
      tick(80)
    }
  }
  push(0,12)
  assert.equal(packets().length,1)
  for(const gesture of [18,22,23,27]){
    const n=packets().length
    push(gesture,12)
    const sent=packets().slice(n)
    assert.equal(sent.length,Math.ceil(12*80/SIGNAL_PERIOD))
    for(const p of sent)assert.deepEqual(p,{...standing,gesture})
  }
  const n=packets().length
  for(const gesture of [28,29,0])push(gesture,12)
  assert.equal(packets().length,n+3)
  for(let i=0;i<12;i++){c.publish({...standing,scene:'street',gesture:23});tick(80)}
  assert.equal(packets().length,n+4)
  c.leave()
  push(23,20)
  assert.equal(packets().length,n+4)
})
