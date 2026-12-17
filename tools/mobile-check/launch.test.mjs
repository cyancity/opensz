import assert from 'node:assert/strict'
import test from 'node:test'
import {advanceVehicleFrame, createVehicleState} from '../../src/drive/physics.js'
import {paddle, ARM_SECONDS} from '../../src/drive/transmission.js'
import {paddleStatus} from '../../src/drive/paddles.js'
import {gearLabel, readTach} from '../../src/sz3/motoring/Tach.js'
import {bindPaddleNotice} from '../../src/sz3/motoring/paddleNotice.js'
import {checkLaunch} from './launch.mjs'

// Feed the actual physics into the two independent instruments with a minimal
// DOM. Touch presentation is measured on the browser run, not simulated here.
function rig(hz, manual = false) {
  const v = createVehicleState({id:'gpt-992-gt3'}, 'car', 0, 0, 0)
  Object.assign(v, {driving:true, bound:1e4})
  const instruction = {}, charge = {}, progress = {}, output = {}
  const parts = {'[role=status]':instruction, '.sz-paddle-charge':charge, progress, output}
  const panel = {querySelector:key => parts[key]}
  const bar = {dataset:{}, querySelector:() => panel}
  const render = bindPaddleNotice(bar, v, true)
  let frames = 0
  function tick(throttle, brake, shift = false) {
    v.controls = {throttle, brake, steer:0, handbrake:false, shift}
    const ms = ++frames*1000/hz
    advanceVehicleFrame(v, 1/hz, null, null, ms, ms)
    render(true)
  }
  function sample() {
    const {speed, gear, launchDrive, launchHold, launchReady, throttle, brake, handbrake, engineRpm} = v
    return {speed, gear, launchDrive, launchHold, launchReady, throttle, brake, handbrake, engineRpm,
      travelM:Math.hypot(v.x,v.z), label:gearLabel(v), tach:readTach(v,{}).launch,
      badge:bar.dataset.ready, message:instruction.textContent, progress:progress.value,
      max:progress.max, readout:output.textContent, visible:!panel.hidden && !charge.hidden}
  }
  if(manual)paddle(v,-1)
  return {v,tick,sample}
}

function armed(hz, manual) {
  const {v,tick,sample} = rig(hz,manual)
  let hold
  for(let i=1;i<=2*hz;i++){
    tick(1,1)
    assert.equal(v.launchReady,i===2*hz,'wrong physical threshold at frame '+i)
    assert.equal(v.gear,1)
    assert.equal(v.speed,0)
    if(i===Math.ceil(1.25*hz))hold=sample()
  }
  const ready=sample()
  assert.match(paddleStatus(v,false),/W.*松.*S/)
  assert.doesNotMatch(paddleStatus(v,false),/Shift/i)
  return {v,tick,sample,hold,ready}
}

for (const hz of [15,30,60,120]) test('stationary GT3 requires two full seconds of both pedals at '+hz+' Hz',()=>{
  assert.equal(ARM_SECONDS,2)
  for(const manual of [false,true]){
    for(const release of ['brake','gas','both']){
      const {v,tick,sample,hold,ready}=armed(hz,manual)
      tick(+(release==='brake'),+(release==='gas'))
      if(release==='brake'){
        assert.ok(v.speed>0 && v.launchDrive>0)
        assert.equal(readTach(v,{}).launch,'go')
      }else{
        if(release==='gas'){
          for(let i=0;i<hz/2;i++)tick(0,1)
          assert.equal(v.speed,0)
          tick(0,0)
        }
        checkLaunch({hold,ready,released:sample()})
      }
    }
  }
})

test('pressing Shift while accelerating does not hold the vehicle or arm launch',()=>{
  const {v,tick}=rig(60)
  for(let i=0;i<130;i++){
    tick(1,0,true)
    assert.equal(v.brake,0)
    assert.equal(v.launchHold,0)
    assert.equal(v.launchReady,false)
    assert.equal(v.launchDrive,0)
  }
  assert.ok(v.speed>1)
})

test('mobile evidence rejects early badges, stale instructions and movement on cancellation',()=>{
  const {tick,sample,hold,ready}=armed(60)
  tick(0,0)
  const released=sample()
  checkLaunch({hold,ready,released})
  for(const bad of [{message:ready.message+' Shift'}, {launchHold:1.96}, {engineRpm:0},
    {gear:2}, {visible:false}, {progress:1.9}, {handbrake:true}, {travelM:.01}, {throttle:0}])
    assert.throws(()=>checkLaunch({hold,ready:{...ready,...bad},released}))
  assert.throws(()=>checkLaunch({hold:{...hold,progress:2,readout:'2.0 / 2 s'},ready,released}))
  assert.throws(()=>checkLaunch({hold,ready,released:{...released,launchDrive:1}}))
})
