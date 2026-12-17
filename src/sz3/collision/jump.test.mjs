import {test,afterEach} from 'node:test'
import assert from 'node:assert/strict'
import {jump,motion,resetMotion,GRAVITY} from '../contact.js'
import {advanceWalker,radius} from './move.js'
import {roadZ} from '../avenue/axis.js'
import {registerBox} from './world.js'
const x=-91.55,z=roadZ(x,1)
afterEach(resetMotion)

test('松开 W 和空格后保留起跳速度，10–400 FPS 的落点一致',()=>{
  for(const fps of [10,20,30,60,100,200,400])for(const speed of [1,2.2]){
    resetMotion()
    const pos=[x,z],dt=1/fps
    jump(speed,0)
    for(let i=0;i<fps*2;i++){
      advanceWalker(pos,0,0,dt)
      if(i===Math.floor(fps*.3)){
        assert.ok(motion.air&&motion.height>.2)
        assert.ok(pos[0]>x+speed*.29)
        jump(-speed,0)
        assert.equal(motion.queued,false)
      }
    }
    assert.ok(!motion.air&&motion.height===0)
    assert.ok(Math.abs(pos[0]-x-speed*2*1.27/GRAVITY)<1e-6,JSON.stringify({fps,speed,pos}))
    assert.equal(pos[1],z)
  }
})
test('空中反打和横移只能渐进修正，不能掉头或叠加加速',()=>{
  const pos=[x,z]
  jump(2.2,0)
  for(let i=0;i<20;i++){
    advanceWalker(pos,-.025,.025,1/60)
    assert.ok(motion.airX>1.55)
    assert.ok(Math.hypot(motion.airX,motion.airZ)<=2.200001)
  }
  assert.ok(motion.airZ>0)
  resetMotion()
  assert.equal(motion.airX+motion.airZ,0)
})
test('空中撞墙停止水平推进，垂直方向继续下落且不能穿墙',()=>{
  const pos=[x,z],remove=registerBox({x:x+.45,z,w:.1,d:4,height:4})
  try{
    jump(2.2,0)
    for(let i=0;i<20;i++)advanceWalker(pos,0,0,.1)
    assert.ok(Math.abs(pos[0]-x-.4+radius)<.001)
    assert.equal(motion.height,0)
    assert.equal(motion.air,false)
  }finally{remove()}
})
test('原地跳释放后不漂移，可从空中有限起步',()=>{
  const pos=[x,z]
  jump(0,0)
  for(let i=0;i<5;i++)advanceWalker(pos,0,0,.05)
  assert.deepEqual(pos,[x,z])
  advanceWalker(pos,.05,0,.05)
  assert.ok(pos[0]>x&&pos[0]<x+.01)
})
