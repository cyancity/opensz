import test from 'node:test'
import assert from 'node:assert/strict'
import { Fog, FrontSide, LessDepth, PerspectiveCamera } from 'three'
import osm from '../../../sz/futian-osm.json' with {type:'json'}
import poi from '../../../sz/futian-poi.json' with {type:'json'}
import { distanceUnits } from '../../../perf/settings.js'
import { inBounds } from '../../../sz/futianGeometry.js'
import { resolveLandmarkHeights } from '../landmarkHeights.js'
import { horizonRows, createHorizonGeometry } from './horizonGeometry.js'
import { createHorizonMaterial, updateHorizonUniforms } from './horizonMaterial.js'

const rows = resolveLandmarkHeights(osm.buildings, poi.buildings)
  .filter(b => inBounds(b.p) && b.h >= 3 && b.n !== '皇庭广场')
const selected = horizonRows(osm.buildings, poi.buildings)
const { geometry, select } = createHorizonGeometry(selected)
const material = createHorizonMaterial()
const { position, surface } = geometry.attributes
const index = geometry.index
const camera = new PerspectiveCamera(66, 16/9, .045, 480)
const fog = new Fog('#fdebe0')
const ride = [-87.675, -194.595]

function view(x, z, tier, night = 0) {
  const reach = distanceUnits[tier]
  camera.far = reach + 24
  camera.position.set(x, .7, z)
  fog.far = reach * (1.05 - .25 * night)
  updateHorizonUniforms(material.uniforms, camera, fog, night, reach)
  const bands = material.uniforms.bands.value
  select(x, z, tier, bands.x)
  return bands
}

test('same OSM vertices, corrected tops, raised bases and L2 families as the tile source', () => {
  const chosen = new Set(selected.map(b => b.row))
  const support = new Set(rows.filter(b => b.h > 60 && b.parentIndex != null && b.parentIndex >= 0)
    .map(b => b.parentIndex))
  for (const b of rows) if (b.h > 60 || support.has(b.sourceIndex)) assert.ok(chosen.has(b))
  const valid = new Set(rows)
  let offset = 0
  for (const {row, walls, tower} of selected) {
    assert.ok(valid.has(row))
    assert.equal(tower, row.h > 60 || support.has(row.sourceIndex))
    const points = new Set(row.p.map(([x,z]) => [Math.fround(x*.2), Math.fround(z*.2)].join()))
    for (let end = offset + walls*4; offset < end; offset++) {
      assert.ok(points.has([position.getX(offset),position.getZ(offset)].join()))
      assert.equal(position.getY(offset), Math.fround((offset%4 < 2 ? row.baseM : row.h)*.2))
      assert.equal(surface.getY(offset), Math.fround(row.h*.2))
      assert.equal(surface.getZ(offset), +tower)
    }
  }
  assert.equal(position.count, offset)
  assert.ok(offset < 65535)
})

test('one indexed batch, whole wall pairs, conservative near rejection and tier budgets', () => {
  assert.deepEqual(geometry.groups, [])
  for (const tier of [0,1,2,3]) for (const [x,z] of [ride, [-687,-210], [0,-10], [427,-217], [800,-502]]) {
    const {x: near} = view(x,z,tier)
    const count = geometry.drawRange.count
    assert.ok(count > 0 && count/3 <= [12000,16000,20000,20000][tier])
    assert.equal(count%6, 0)
    for (let i=0; i<count; i+=6) {
      const a = index.getX(i)
      assert.ok(a%4 === 0 && a+3 < position.count)
      assert.equal(index.getX(i+4), a+3)
      // Front face winding points toward the eye, except for the travel margin.
      const u = position.getX(a), v = position.getZ(a)
      const dx = u-position.getX(a+1), dz = v-position.getZ(a+1)
      assert.ok((x-u)*dz - (z-v)*dx >= -4.3*Math.hypot(dx,dz))
    }
    assert.ok(near >= 62)
  }
})

test('a compact block cannot cover the near street or survive a teleport beyond the fade', () => {
  const small = selected.find(({row: {extent: e}}) => e.x1-e.x0 < 30 && e.z1-e.z0 < 30)
  const {geometry: sample, select: update} = createHorizonGeometry([small])
  const {x, z} = small.row.extent
  for (const sign of [-1,1]) {
    update(x/5,z/5,0,62)
    assert.equal(sample.drawRange.count,0)
    update(x/5+sign*130,z/5,0,62)
    assert.ok(sample.drawRange.count > 0)
    update(x/5+sign*130,z/5,3,181)
    assert.equal(sample.drawRange.count,0)
    update(x/5+sign*1800,z/5,3,181)
    assert.equal(sample.drawRange.count,0)
  }
  sample.dispose()
})

test('turning and small movements do not rebuild the index or translate any facade', () => {
  view(...ride,3)
  const version = index.version
  const original = position.array.slice()
  camera.rotateY(Math.PI)
  view(ride[0]+1,ride[1],3)
  assert.equal(index.version, version)
  view(ride[0]+10,ride[1],3)
  assert.equal(index.version, version+1)
  assert.deepEqual(position.array, original)
})

test('progressive day/night bands and independent depth state leave scene controls intact', () => {
  assert.equal(material.side, FrontSide)
  assert.equal(material.fog, false)
  assert.equal(material.depthTest && material.depthWrite, true)
  assert.equal(material.depthFunc, LessDepth)
  assert.ok(material.polygonOffset && material.polygonOffsetUnits < 0)
  for (const tier of [0,1,2,3]) for (const night of [0,.4,1]) {
    fog.color.set(night === 1 ? '#100b22' : '#fdebe0')
    const b = view(...ride,tier,night)
    assert.ok(b.x >= 62 && b.x <= b.z && b.x < b.y && b.y <= b.w && b.z < b.w)
    assert.ok(b.w < camera.far)
    const u = material.uniforms
    assert.equal(u.night.value, night)
    assert.ok(u.haze.value.equals(fog.color))
    assert.notEqual(u.haze.value, fog.color)
    assert.equal(camera.far, distanceUnits[tier]+24)
  }
})

test('depth compression joins the perspective projection and preserves ordering beyond the far plane', () => {
  for (const tier of [0,1,2,3]) {
    view(...ride,tier)
    camera.updateProjectionMatrix()
    const m = camera.projectionMatrix.elements
    const {x: k, y: a, z: b} = material.uniforms.compression.value
    const projected = d => (m[14] - m[10]*d) / d
    const remap = d => 1 - a / (d-b)
    assert.ok(Math.abs(remap(k)-projected(k)) < 1e-12)
    assert.ok(Math.abs(a/(k-b)**2 + m[14]/(k*k)) < 1e-12)
    let prev = remap(k)
    for (const d of [camera.far,500,750,950,1550]) {
      const depth = Math.fround(remap(d))
      assert.ok(depth > prev && depth < 1)
      prev = depth
    }
  }
})

// Project actual front-facing edges onto a narrow street-level cone. Each bin
// records the highest visible roof slope, without a browser or a GPU.
function street(x,z,direction,tier) {
  const bands = view(x,z,tier)
  const slopes = new Float32Array(81)
  for (let i=0; i<geometry.drawRange.count; i+=6) {
    const a = index.getX(i)
    const u = (position.getX(a)-x)*direction, v = position.getZ(a)-z
    const s = (position.getX(a+1)-x)*direction, t = position.getZ(a+1)-z
    const start = surface.getZ(a) ? bands.w : bands.y
    if (Math.min(u,s) < start || Math.max(u,s) > 950 || direction*(t*u-v*s) <= 0) continue
    const left = Math.min(v/u,t/s), right = Math.max(v/u,t/s)
    const top = (surface.getY(a)-.7)/Math.max(u,s)
    for (let j=Math.max(0,Math.ceil(left*200+40)); j<=Math.min(80,right*200+40); j++)
      slopes[j] = Math.max(slopes[j],top)
  }
  return slopes
}

test('Futian bike east, Shennan east and west toward Nanshan have real distant relief', () => {
  for (const tier of [0,3]) for (const [x,z,dir] of [[...ride,1],[100,-207,1],[...ride,-1]]) {
    const profile = street(x,z,dir,tier)
    assert.ok(profile.filter(h => h > .004).length >= 70)
    assert.ok(profile[40] > (dir > 0 ? .075 : .02))
    assert.ok(Math.max(...profile) - Math.min(...profile) > .06)
    // The central ray from the bicycle sees the 329 m 汉国中心,
    // beyond even the highest quality camera's normal clipping distance.
    if (x === ride[0] && dir > 0) assert.ok(profile[40] > .12 && profile[40] < .14)
  }
})
