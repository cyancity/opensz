import test from 'node:test'
import assert from 'node:assert/strict'
import {createVehicleState} from '../../../drive/physics.js'
import {streetFloorAt} from '../../geo/streetFloor.js'
import {sweepAt, solidAt} from '../../collision/world.js'
import {roadZ} from '../../avenue/axis.js'
import {trialBays} from '../../avenue/parkingBays.js'
import {createReverseGuide} from './mesh.js'

function active(p = {x:0,z:0,yaw:0}) {
  const model = {id:p.modelId ?? p.id ?? 'city-hatch'}
  const vehicle = createVehicleState(model, 'car', p.x*5, p.z*5, p.yaw)
  return {mode:'drive',vehicle:Object.assign(vehicle,{driving:true,gear:-1})}
}

function eachDrawnVertex({geometry}, inspect) {
  const pos = geometry.attributes.position
  for (let i = 0; i < geometry.drawRange.count; i++) {
    const n = geometry.index.array[i]
    const x = pos.getX(n), y = pos.getY(n), z = pos.getZ(n)
    assert.ok(Number.isFinite(x+y+z))
    inspect(x,y,z)
  }
}

test('one reusable depth-tested mesh, no hidden floor queries, immediate hide and resource disposal', () => {
  let samples = 0, freedGeometry = 0, freedMaterial = 0
  const guide = createReverseGuide(() => { samples++; return .06 }, () => 1)
  const {mesh} = guide
  const {geometry:g, material:m} = mesh
  g.addEventListener('dispose', () => freedGeometry++)
  m.addEventListener('dispose', () => freedMaterial++)
  assert.equal(mesh.visible,false)
  assert.ok(m.depthTest && !m.depthWrite && m.forceSinglePass && !m.toneMapped)
  assert.equal(g.attributes.color.itemSize,4)
  const pos = g.attributes.position.array
  assert.ok(pos.byteLength + g.attributes.color.array.byteLength + g.index.array.byteLength < 32768)
  const state = active()
  guide.update(state)
  assert.ok(mesh.visible && samples > 0)
  assert.ok(g.drawRange.count/3 <= 800 && g.drawRange.count > 0)
  const uploaded = g.attributes.position.version
  samples = 0
  for (const next of [{...state,photoActive:true},{mode:'walk'},active()]) {
    if (next.vehicle !== state.vehicle && next.vehicle) next.vehicle.gear = 1
    guide.update(next)
    assert.equal(mesh.visible,false)
  }
  assert.equal(samples,0)
  assert.equal(g.attributes.position.version,uploaded)
  const replacement = active(trialBays[1])
  guide.update(replacement)
  assert.ok(mesh.visible)
  assert.equal(mesh.geometry.attributes.position.array,pos)
  assert.equal(mesh.material,m)
  guide.dispose()
  assert.deepEqual([mesh.visible,freedGeometry,freedMaterial],[false,1,1])
})

test('the strip follows sloped paving and stops before an abrupt kerb or a thin static obstruction', () => {
  const slope = (x,z) => .1 + z*.03
  const surface = (x,z) => z < -.76 ? .17 : slope(x,z)
  const guide = createReverseGuide(surface,(x,z,a,b,r) => x > 0 && b-r < -.61 ? .3 : 1)
  guide.update(active())
  let left = 0, right = 0
  eachDrawnVertex(guide.mesh,(x,y,z) => {
    assert.ok(Math.abs(y-slope(x,z)-.0075) < .0002)
    if (x>0) left = Math.min(left,z)
    else right = Math.min(right,z)
  })
  assert.ok(left > -.61 && left < -.55)
  assert.ok(right > -.76 && right < -.71)
  guide.dispose()
})

test('Futian trial bays stay readable, Shennan median occludes an increasingly short path', () => {
  const guide = createReverseGuide(streetFloorAt,sweepAt)
  const {mesh} = guide
  for (const p of trialBays) {
    const state = active(p)
    for (const a of [-.42,0,.42]) {
      state.vehicle.wheelAngle = a
      guide.update(state)
      assert.ok(mesh.visible,p.id)
      assert.equal(mesh.geometry.drawRange.count,mesh.geometry.index.count,p.id)
    }
  }
  const x = -130
  let previous = mesh.geometry.index.count
  for (const gap of [.8,1,1.2,1.4]) {
    guide.update(active({x,z:roadZ(x,1)-gap,yaw:0}))
    const count = mesh.geometry.drawRange.count
    assert.ok(count < previous)
    eachDrawnVertex(mesh,(x,y,z) => {
      assert.ok(y > streetFloorAt(x,z))
      assert.equal(!!solidAt(x,z,0),false)
    })
    previous = count
  }
  assert.equal(mesh.visible,false)
  guide.dispose()
})
