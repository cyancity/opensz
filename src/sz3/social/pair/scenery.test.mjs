import test from 'node:test'
import assert from 'node:assert/strict'
import {createScenery} from './scenery.js'

test('共享环境只在上车和下车通知，重复帧、异常跳变和停流不会产生高速风声',()=>{
  const s=createScenery(),changed=[]
  const off=s.subscribe(()=>changed.push(s.live()))
  const p={x:4,y:0,z:7,yaw:0,ms:0,stale:false}
  s.update(p)
  const first=s.read()
  for(let i=1;i<=30;i++)s.update({...p,x:p.x+i*.2,ms:i*100})
  assert.equal(first,s.read())
  assert.ok(Math.abs(first.speed-10)<.01)
  s.update({...p,x:10,ms:3000})
  assert.ok(Math.abs(first.speed-10)<.01)
  s.update({...p,x:10,ms:3000,stale:true})
  assert.equal(first.speed,0)
  s.update({...p,x:30,ms:3450})
  s.update({...p,x:50,ms:3470})
  assert.equal(first.speed,0)
  s.update(null)
  assert.equal(first.x,0)
  assert.equal(s.read(),null)
  s.update(null)
  off()
  s.update(p)
  assert.deepEqual(changed,[true,false])
})
