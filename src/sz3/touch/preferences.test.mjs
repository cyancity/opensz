import test from 'node:test'
import assert from 'node:assert/strict'
import {cleanTouchSettings,touchDefaults,getTouchSettings,setTouchSettings,subscribeTouchSettings,resetTouchSettings,hasHaptics} from './preferences.js'
import {allowMotion,createTilt,motionAxis} from './motion.js'
import {useTouchDevice} from './device.js'

test('corrupt settings are bounded, separately saved guide flags are opt-out',t=>{
  assert.deepEqual(cleanTouchSettings(null),touchDefaults)
  assert.deepEqual(cleanTouchSettings({stickSize:2,buttonSize:.2,sensitivity:Infinity,opacity:'1',mirror:'false',steer:'abc'}),
    {...touchDefaults,stickSize:1.3,buttonSize:.6})
  const snapshots=[]
  const off=subscribeTouchSettings(()=>snapshots.push(getTouchSettings()))
  t.after(()=>{off();resetTouchSettings()})
  setTouchSettings({onboarding:false})
  assert.equal(getTouchSettings().contextTips,true)
  setTouchSettings({contextTips:false})
  assert.equal(getTouchSettings().onboarding,false)
  assert.equal(Object.isFrozen(getTouchSettings()),true)
  off()
  resetTouchSettings()
  assert.deepEqual(getTouchSettings(),touchDefaults)
  assert.equal(snapshots.length,2)
})

test('tablet and coarse devices stay touch capable, including tablets with paired pointers',()=>{
  assert.equal(useTouchDevice({coarse:true,points:0}),true)
  assert.equal(useTouchDevice({fine:true,hover:true,points:10,tablet:true}),true)
  assert.equal(useTouchDevice({fine:true,hover:true,points:10}),false)
  assert.equal(useTouchDevice({flag:'0',coarse:true,touched:true}),false)
  assert.equal(hasHaptics({userAgent:'iPhone',vibrate(){}}),false)
  assert.equal(hasHaptics({userAgent:'Android',vibrate(){}}),true)
})

test('motion permission failures never reject and permission is requested only on demand',async()=>{
  let asked=0
  const fake={DeviceMotionEvent:{requestPermission(){asked++;return 'granted'}}}
  assert.equal(await allowMotion({}),false)
  assert.equal(await allowMotion({...fake,isSecureContext:false}),false)
  assert.equal(asked,0)
  const result=allowMotion(fake)
  assert.equal(asked,1)
  assert.equal(await result,true)
  assert.equal(await allowMotion({DeviceMotionEvent:{requestPermission(){throw Error('unavailable')}}}),false)
  assert.equal(await allowMotion({DeviceMotionEvent:{requestPermission:async()=> 'denied'}}),false)
})

test('orientation, neutral calibration, noise rejection and recentering',()=>{
  assert.equal(motionAxis({x:0,y:0,z:0},0),null)
  assert.equal(motionAxis(null,90),null)
  assert.equal(motionAxis({x:-2,y:4},0),2)
  assert.equal(motionAxis({x:2,y:4},0,true),2)
  assert.ok(Math.abs(motionAxis({x:2,y:4},90)-4)<1e-6)
  assert.ok(Math.abs(motionAxis({x:2,y:4},270)+4)<1e-6)
  const tilt=createTilt()
  assert.equal(tilt.sample(.75),0)
  assert.equal(tilt.sample(.95),0)
  for(let i=0;i<16;i++)tilt.sample(7)
  assert.ok(tilt.sample(6)>.98)
  tilt.reset()
  assert.equal(tilt.sample(-3),0)
  assert.ok(tilt.sample(-9)<0)
})
