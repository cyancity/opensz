import test from 'node:test'
import assert from 'node:assert/strict'
import {EngineSound} from '../audio/engine/EngineSound.js'
import {getEngineProfile} from '../audio/engine/profiles.js'

// Read the same gain targets that drive the real sample and synthesis bus.
// No device access or sample fetches. The existing mixer suite covers start,
// stop, loading and the rest of the Web Audio graph.
function channel(id){
  const levels=[],coast=[],synth=[]
  const engine=Object.assign(Object.create(EngineSound.prototype),{
    ctx:{currentTime:0},profile:getEngineProfile(id),running:true,
    _ignition:{gain:{setTargetAtTime:gain=>levels.push(gain)}},
    _prevGear:1,_smoothedRpm:0,_shiftTimer:0,
    _coastFx:{update:(_,throttle)=>coast.push(throttle)},
    fallback:{set:(rpm,throttle)=>synth.push([rpm,throttle])},
  })
  return {levels,coast,synth,update(hz,values){
    engine.ctx.currentTime+=1/hz
    engine.update({dt:1/hz,throttle:1,rpm:4000,gear:1,speed:0,...values})
  }}
}

test('软断油每秒约五次，抖动不伪造收油或降挡，松脚刹后恢复正常点火',()=>{
  for(const hz of [15,30,60,120]){
    const c=channel('gt3-arrow')
    for(let i=0;i<hz*2;i++)c.update(hz,{launchReady:true})
    const pulses=c.levels.filter((gain,i)=>gain<.55&&c.levels[i-1]>=.55).length
    assert.ok(pulses>=9&&pulses<=11,String(pulses))
    assert.equal(Math.min(...c.levels),.36)
    assert.equal(Math.max(...c.levels),1)
    assert.ok(c.coast.every(t=>t===1))
    assert.ok(c.synth.every(([rpm,t])=>rpm>0&&rpm<=4000&&t>=.36&&t<=1))
    c.update(hz,{launchReady:false,speed:2})
    assert.equal(c.levels.at(-1),1)
  }
})

test('冷启动提高燃油车起动阶段声部，电车不加冷机油门或断油声',()=>{
  for(const id of ['gt3-arrow','evija-ev']){
    const c=channel(id)
    c.update(60,{coldStart:1,throttle:0,rpm:id==='gt3-arrow'?2130:0})
    assert.equal(c.synth[0][1],id==='gt3-arrow'?.19:0)
    for(let i=0;i<60;i++)c.update(60,{launchReady:true,speed:id==='gt3-arrow'?5:0})
    assert.ok(c.levels.every(v=>v===1))
  }
})
