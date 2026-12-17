import test from 'node:test'
import assert from 'node:assert/strict'
import {walkable} from '../../maps/streetGrid.js'
import {SPAWN, nearestLocation} from '../../sz3/locations.js'
import {solidAt, sweepAt} from '../../sz3/collision/world.js'
import {avenueHeight, WALK_Y, onAvenue} from '../../sz3/avenue/axis.js'
import {METERS_PER_U, inSceneBounds} from '../../sz3/geo/scale.js'
import {project} from '../session.js'
import work from './futian.json' with {type:'json'}
import {normalizeActivity} from './schema.js'

test('福田站到益田路口前，整段走人行道，四个站点无地点抢键', () => {
  const anchor = {x:-91.55, z:-195.51, yaw:0}
  assert.deepEqual(SPAWN,[anchor.x,anchor.z])
  assert.equal(METERS_PER_U,5)
  const {steps} = normalizeActivity(work).missions[0]
  assert.equal(steps.length,4)
  let a = anchor
  for (const step of steps) {
    const b = project(step,anchor)
    const length = Math.hypot(b.x-a.x,b.z-a.z)*METERS_PER_U
    assert.ok(length > 5.6 && b.x > a.x)
    assert.equal(sweepAt(a.x,a.z,b.x,b.z,.1),1)
    assert.ok(!solidAt(b.x,b.z,.2))
    assert.ok(!nearestLocation(b.x,b.z,3.5**2))
    const samples = Math.ceil(length / .25)
    for (let i=0;i<=samples;i++) {
      const x=a.x+(b.x-a.x)*i/samples, z=a.z+(b.z-a.z)*i/samples
      assert.ok(inSceneBounds(x,z) && walkable(x,z))
      assert.ok(!onAvenue(x,z,.1))
      assert.equal(avenueHeight(x,z),WALK_Y)
    }
    a = b
  }
})
