import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {CARS} from '../../cars/registry.js'
import {specFor, advancePowertrain} from '../../drive/powertrain.js'
import {newTransmission} from '../../drive/transmission.js'
import {buildMoto} from '../../drive/motoModel.js'
import {createExhaust, exhaustTips, sampleExhaust} from './exhaust.js'

const counts = {
  'city-hatch':1, 'city-crossover':0, 'gpt-evija':0, 'gpt-992-gt3':2,
  'gpt-m4-f82':4, 'gpt-emira':2, 'gpt-964-rs':1, 'gpt-aventador-svj':2, 'gpt-revuelto':4,
}
for (const model of CARS) test(model.id+' 尾管匹配街景网格', () => {
  const tips = exhaustTips({spec:specFor(model)})
  assert.equal(tips?.length ?? 0, counts[model.id])
  if (!tips) return
  const group = model.build(T)
  const box = new T.Box3().setFromObject(group)
  const length = box.max.z - box.min.z
  // Guard against Vehicle.jsx normalising the model or correcting its floor.
  assert.ok(length >= 3 && length <= 6 && Math.abs(box.min.y) <= .02, String(box.min.y))
  for (const {x,y,z,radius} of tips) {
    const ray = new T.Raycaster(new T.Vector3(x,y,-3), new T.Vector3(0,0,1))
    const hits = ray.intersectObject(group)
    const hit = hits[0]
    assert.ok(hit, 'missing rear surface')
    if (model.id === 'city-hatch') {
      assert.ok(hit.point.z >= z && hit.point.z-z < .05, String(hit.point.z))
      continue
    }
    const gt3 = model.id === 'gpt-992-gt3'
    // GT3 has a carbon base .026 m behind the lip and a black end cap
    // recessed .030 m. The other models use a flush black disc.
    assert.ok(Math.abs(hit.point.z - z - (gt3 ? .026 : 0)) < .002, String(hit.point.z))
    const cap = gt3 ? hits.find(h => h.object.material.color.getHex() === 0x0c1015) : hit
    assert.ok(Math.abs(cap.point.z - z - (gt3 ? .03 : 0)) < .002)
    const mesh = cap.object
    assert.equal(mesh.material.color.getHex(), 0x0c1015)
    const attr = mesh.geometry.attributes.position
    const p = new T.Vector3()
    for (let i=0; i<attr.count; i++) {
      p.fromBufferAttribute(attr,i).applyMatrix4(mesh.matrixWorld)
      assert.ok(Math.abs(Math.hypot(p.x-x,p.y-y)-radius) < .00001)
    }
  }
})

test('街车摩托消音筒、试驾别名和改色槽', () => {
  const [tip] = exhaustTips({kind:'moto',spec:specFor(null,'moto')})
  const group = buildMoto(T)
  group.updateMatrixWorld(true)
  const ray = new T.Raycaster(new T.Vector3(tip.x,tip.y,-2), new T.Vector3(0,0,1))
  const hit = ray.intersectObject(group)[0]
  assert.ok(Math.abs(hit.point.z-tip.z)<.001)
  assert.equal(hit.object.geometry.parameters.radiusTop, tip.radius)
  const variant = (id,sound) => exhaustTips({spec:specFor({id,sound})})
  assert.equal(variant('trial-mintian','fit-spoon'),variant('city-hatch'))
  assert.equal(variant('trial-central','modely-ev'),null)
  assert.equal(variant('mod-test','gt3-arrow'),variant('gpt-992-gt3'))
})

function vehicle(id='gpt-992-gt3') {
  const spec = specFor({id})
  return {spec, ...newTransmission(spec), driving:true, group:{visible:true}, condition:100,
    gear:1, shiftLeft:0, brake:0,
    speed:0, engineRpm:spec.idle, throttle:0}
}

test('冷车白气逐渐减弱，热车怠速保留，下车、驾驶席、暂停、故障与纯电无输出', () => {
  const out = createExhaust(), v = vehicle()
  for (let i=0; i<5; i++) advancePowertrain(v,.05)
  assert.ok(v.engineRpm > v.spec.idle*1.25)
  assert.ok(sampleExhaust(out,v,false))
  const cold = out.vapour
  v.throttle = .5
  assert.ok(sampleExhaust(out,v,false))
  v.throttle = 0
  for (let i=0; i<80; i++) advancePowertrain(v,.05)
  assert.equal(sampleExhaust(out,v,true),false)
  assert.ok(sampleExhaust(out,v,false))
  assert.ok(out.vapour>0 && out.vapour<cold)
  assert.equal(sampleExhaust(out,{...v,throttle:.5},false),false)
  for (const disabled of [null, vehicle('city-crossover'), {...v,paused:true},
    {...v,driving:false}, {...v,condition:0}, {...v,group:{visible:false}}]) {
    assert.equal(sampleExhaust(out,disabled,false),false)
    assert.equal(out.vapour+out.flash,0)
  }
})
