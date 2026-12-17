import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera, Vector3} from 'three'
import {createDriveFocus, stepDriveFocus} from '../../driveFocus.js'
import {responsiveFov} from '../../touch/fov.js'
import {createVehicleState, stepVehicle} from '../../../drive/physics.js'
import {VEHICLE_SPECS} from '../../../drive/powertrain.js'
import {createPrediction, guideOpacity, predictRear, STEP_M, STEPS} from './prediction.js'

const cars = Object.values(VEHICLE_SPECS).filter(p => !p.bike)
const make = (spec=cars[0], yaw=0) => Object.assign(createVehicleState(spec,'car',7,11,yaw), {
  driving:true, gear:-1,
})

test('reverse starts on the bumper plane at the measured rear track width', () => {
  const path = createPrediction()
  for (const spec of cars) {
    const v = make(spec, Math.PI/2)
    v.rearWheelWorld = [{lx:-.73,lz:-1.19}, {lx:.71,lz:-1.19}]
    predictRear(path, v)
    assert.ok(Math.abs(path.overhang - (spec.length/2 - 1.19)) < 1e-10)
    for (const rail of [path.left,path.right]) {
      const lateral = rail === path.left ? .71 : -.73
      assert.ok(Math.abs(rail.x[0]*5 - v.x + spec.length/2) < 1e-9)
      assert.ok(Math.abs(rail.z[STEPS]*5 - v.z + lateral) < 1e-9)
      assert.ok(Math.abs((rail.x[0]-rail.x[STEPS])*5 - STEPS*STEP_M) < 1e-9)
    }
  }
})

test('steering at rest bends toward the driver’s left/right and leaves the real car untouched', () => {
  const path = createPrediction()
  for (const sign of [1,-1,0]) {
    const v = make()
    v.wheelAngle = v.steer = sign*.49
    const frozen = structuredClone(v)
    predictRear(path, v)
    const x = .5*(path.left.x[STEPS]+path.right.x[STEPS])*5 - v.x
    assert.ok(sign ? sign*x > 1 : Math.abs(x) < 1e-8)
    assert.deepEqual(v, frozen)
  }
})

// Sample the real vehicle step at matched travel distances, independently
// interpolating its rear pivots instead of deriving another turning radius.
function compare(steer, spec, yaw, speed, accelerate) {
  const v = make(spec,yaw)
  v.wheelAngle = v.steer = steer
  v.speed = -speed
  v.vx = -speed*Math.sin(yaw)
  v.vz = -speed*Math.cos(yaw)
  const input = v.controls = {brake:accelerate ? 1 : 1e-7, steer:0}
  function advance() {
    // Invert the game's speed-sensitive rack to hold the front wheel angle.
    input.steer = steer / (.55 - .43 * Math.abs(v.speed) / 30)
    stepVehicle(v,1/90,[])
  }
  if (speed || accelerate) advance()
  const path = predictRear(createPrediction(),v)
  let travel = 0, i = 0, worst = 0, close = 0
  for (let step = 0; step < 1200 && i <= STEPS; step++) {
    const {x,z,yaw,speed} = v
    // When stationary in R, ease to a slow crawl, then hold that speed.
    if (!accelerate) input.brake = speed > -.5 ? 1 : 1e-7
    advance()
    const d = Math.hypot(v.x-x,v.z-z)
    while (i <= STEPS && travel+d >= path.overhang + i*STEP_M) {
      const f = (path.overhang + i*STEP_M - travel) / d
      for (const t of [path.left,path.right]) {
        const x0 = x+t.lx*Math.cos(yaw)+t.lz*Math.sin(yaw)
        const z0 = z-t.lx*Math.sin(yaw)+t.lz*Math.cos(yaw)
        const x1 = v.x+t.lx*Math.cos(v.yaw)+t.lz*Math.sin(v.yaw)
        const z1 = v.z-t.lx*Math.sin(v.yaw)+t.lz*Math.cos(v.yaw)
        const error = Math.hypot(x0+(x1-x0)*f-t.x[i]*5, z0+(z1-z0)*f-t.z[i]*5)
        worst = Math.max(worst,error)
        if (i*STEP_M <= 1) close = Math.max(close,error)
      }
      i++
    }
    travel += d
  }
  assert.equal(i,STEPS+1)
  const context = JSON.stringify({car:spec.id,steer,yaw,speed,accelerate,worst,close})
  assert.ok(worst < .045 && close < .022,context)
}

test('both rear tyres match car physics for each wheelbase, yaw wrap, crawl and held reverse', () => {
  for (const spec of cars) for (const angle of [-.46,0,.46]) {
    const yaw = Math.sign(angle) * (-Math.PI+.04)
    compare(angle,spec,yaw,0,false)
    compare(angle,spec,yaw,1.2,false)
    compare(angle,spec,.31,0,true)
    compare(angle,spec,yaw,2.5,true)
  }
})

test('only a live, slow reverse or stationary R is eligible, with a soft speed cut-off', () => {
  const state = {vehicle:make(), mode:'drive', carView:'near'}
  const opacity = (props, car) => guideOpacity({...state,...props,vehicle:{...state.vehicle,...car}})
  assert.equal(guideOpacity(null),0)
  assert.equal(guideOpacity({...state,vehicle:null}),0)
  assert.equal(opacity({carView:'far'}),1)
  assert.equal(opacity({}, {gear:1,speed:-1}),1)
  assert.equal(opacity({}, {speed:-3.5}),1)
  assert.ok(opacity({}, {speed:-4}) > opacity({}, {speed:-4.5}))
  for (const props of [{mode:'walk'}, {photoActive:true}, {carView:'seat'}]) assert.equal(opacity(props),0)
  for (const v of [{speed:.01}, {speed:-5}, {speed:-9}, {gear:1}, {driving:false}, {kind:'moto'},
    {condition:0}, {autoDriving:true}, {paused:true}, {y:1}]) assert.equal(opacity({},v),0)
})

test('first half-metre marks fit real near and far chase views on desktop and both phone orientations', () => {
  const path = createPrediction()
  for (const spec of Object.values(VEHICLE_SPECS)) {
    if (spec.bike) continue
    const v = make(spec,-3)
    v.speed = -1.1
    for (const angle of [-.48,.48]) for (const far of [true,false]) {
      v.wheelAngle = angle
      predictRear(path,v)
      const f = stepDriveFocus(createDriveFocus(),v,1/60,far,false,()=>false,()=>1)
      for (const [w,h,touch] of [[375,812,true],[844,390,true],[1440,900,false]]) {
        const cam = new PerspectiveCamera(responsiveFov(f.fov,w/h,touch),w/h,.01,1200)
        cam.position.set(f.x,f.y,f.z)
        cam.lookAt(f.lookX,f.lookY,f.lookZ)
        cam.updateMatrixWorld()
        for (const rail of [path.left,path.right]) {
          let seen = 0
          for (let i = 2; i < STEPS; i++) {
            const p = new Vector3(rail.x[i],.0075,rail.z[i]).project(cam)
            const visible = Math.abs(p.x)<1 && Math.abs(p.y)<1 && Math.abs(p.z)<1
            if (i === 5) assert.ok(visible,spec.id)
            if (visible) seen++
          }
          assert.ok(seen >= (far ? 25 : 7),spec.id)
        }
      }
    }
  }
})
