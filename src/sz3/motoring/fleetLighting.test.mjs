import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import {transformSync} from 'rolldown/experimental'
import {createElement} from 'react'
import {createRoot, extend} from '@react-three/fiber'
import * as THREE from 'three'
import {drive} from '../../drive/store.js'
import {CARS} from '../../cars/registry.js'
import {buildMoto} from '../../drive/motoModel.js'
import {bindLamps,setLamps} from './lamps.js'

test('所有街车与驾驶摩托的原灯罩支持昼夜和刹车，汽车另有倒车灯',()=>{
  for(const model of [...CARS,{id:'moto',build:buildMoto}]){
    const lamps=bindLamps(model.build(THREE))
    assert.equal(lamps.head.emissiveIntensity,0,model.id)
    setLamps({lamps},1)
    const tail=lamps.tail.emissiveIntensity
    assert.ok(lamps.head.emissiveIntensity>.9&&tail>.9)
    setLamps({lamps,brake:1},1)
    assert.ok(lamps.tail.emissiveIntensity>tail)
    setLamps({lamps,gear:-1},1)
    if(model.id!=='moto')assert.ok(lamps.reverse.visible)
    setLamps({lamps},0)
    assert.equal(lamps.tail.emissiveIntensity,0)
  }
})

// Keep SzDrive, showLocalFleet and the entire exhaust path real. Replace the
// street, input and car meshes so a frame needs neither a map nor a GL context.
async function loadStreet() {
  const stubs = new Map([
    ['../store.js', 'export const sz={pos:[0,0]}, getState=()=>sz'],
    ['../contact.js', 'export const motion={}'],
    ['./access.js', 'export function summon(){} export function doors(){}'],
    ['./useDriver.js', 'export const useDriver=()=>({}), takeDoorInput=()=>false, parkIfRestricted=()=>{}'],
    ['./useFleet.js', `
      import {drive} from '../../drive/store.js'
      export const useFleet=()=>({vehicles:drive.vehicles})
    `],
    ['../../drive/Vehicle.jsx', `
      import {createElement} from 'react'
      export default ({state})=>createElement('primitive',{object:state.group})
    `],
    ['./VehicleEffects.jsx', 'export default ()=>null'],
    ['../collision/fixtures.js', 'export const bridgeHeightAt=()=>0'],
    ['../avenue/axis.js', 'export const avenueHeight=()=>0'],
    ['../geo/streetFloor.js', 'export const streetFloorAt=()=>0'],
  ].map(([path, source])=>[new URL(path, import.meta.url).href, source]))
  const hooks = registerHooks({load(url, context, next) {
    let source = stubs.get(url)
    if (source == null && url.endsWith('.jsx')) {
      source = transformSync(url, readFileSync(new URL(url), 'utf8'), {
        sourceType:'module', define:{'import.meta.env.DEV':'false'},
      }).code
    }
    return source == null ? next(url, context) : {format:'module', shortCircuit:true, source}
  }})
  try {
    const {default:SzDrive} = await import('../SzDrive.jsx')
    const {sz} = await import('../store.js')
    return {SzDrive, sz}
  } finally {
    hooks.deregister()
  }
}

function visibleLights(scene) {
  const lights = []
  scene.traverseVisible(object=>{ if (object.isLight) lights.push(object) })
  return lights
}

test('步行、上车回火、副驾观景和返回街头始终保留同一盏尾气点光', async t=>{
  const {SzDrive, sz} = await loadStreet()
  const ctx = {state:'running', currentTime:0}
  const backfire = {at:1, duration:.12}
  const car = {
    id:'local', group:new THREE.Group(), x:0, z:0, yaw:0, condition:100,
    spec:{id:'gpt-992-gt3', idle:800}, speed:0, engineRpm:800, throttle:0,
    driving:false, _snd:{ctx, _coastFx:{backfire}},
  }
  const before = {...drive}
  t.after(()=>Object.assign(drive, before))
  Object.assign(drive, {player:{pos:{}}, vehicles:[{state:car, circle:{}}]})

  extend(THREE)
  const canvas = {width:320, height:180}
  const gl = {domElement:canvas, setPixelRatio(){}, setSize(){}, render(){}}
  const root = createRoot(canvas)
  t.after(()=>root.unmount())
  await root.configure({gl, size:canvas, dpr:1, frameloop:'never'})
  const {scene, advance} = root.render(createElement(SzDrive)).getState()

  const fleet = car.group.parent
  assert.ok(fleet?.isGroup, '车辆必须挂在本地车队父组下')
  const initial = visibleLights(scene)
  assert.equal(initial.length, 1)
  const [light] = initial
  assert.ok(light?.isPointLight)
  assert.equal(light.intensity, 0)
  assert.ok(light.parent !== fleet && light.parent.parent === fleet.parent,
    '尾气组应与车队同级，不能继承车队的隐藏状态')

  // A zero-power light still counts towards the shader program's light set.
  function frame(time, fleetVisible=true) {
    ctx.currentTime = time
    advance(time)
    assert.equal(fleet.visible, fleetVisible)
    const lights = visibleLights(scene)
    assert.equal(lights.length, 1, '切换驾驶状态不能增减可见灯数')
    assert.ok(lights[0] === light, '回火必须复用原灯')
    return light.intensity
  }

  assert.equal(frame(0), 0)
  drive.vehicle = car
  drive.mode = 'drive'
  car.driving = true
  assert.equal(frame(.9), 0, '怠速白气不点亮回火点光')
  const peak = frame(1)
  assert.ok(peak > 0)
  const fading = frame(1.08)
  assert.ok(fading > 0 && fading < peak)
  assert.equal(frame(1.13), 0, '音频回火事件结束后点光熄灭')

  // Reuse the engine's event slot and dismount mid-flash. Even a stale
  // driving vehicle must not leak light while the player is walking.
  backfire.at = 2
  assert.ok(frame(2) > 0)
  drive.mode = 'walk'
  assert.equal(frame(2.01), 0)
  drive.vehicle = null
  car.driving = false
  sz.panel = 'scenic'
  assert.equal(frame(2.02, false), 0)
  sz.panel = null
  assert.equal(frame(2.2), 0)
})
