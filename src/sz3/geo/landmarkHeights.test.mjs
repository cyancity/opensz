import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { Box3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import osm from '../../sz/futian-osm.json' with { type: 'json' }
import poi from '../../sz/futian-poi.json' with { type: 'json' }
import { GLB_LANDMARKS, resolveLandmarkHeights } from './landmarkHeights.js'
import { PART_FOOTPRINTS } from './landmarkParts.js'

const originals = JSON.stringify([osm.buildings, poi.buildings])
const rows = resolveLandmarkHeights(osm.buildings, poi.buildings)
const at = i => rows.find(b => b.sourceIndex === i)
const way = id => rows.find(b => b.wayId === id)

test('the collision and rendering callers share one result, with stable OSM provenance', () => {
  assert.equal(resolveLandmarkHeights(osm.buildings, poi.buildings), rows)
  assert.equal(JSON.stringify([osm.buildings, poi.buildings]), originals)
  const seen = new Set()
  for (const b of rows) {
    assert.ok(b.h > b.baseM && b.baseM >= 0 && Number.isFinite(b.h))
    assert.ok(b.extent.area > 0)
    if (b.sourceIndex < 0) assert.equal(b.wayId, 612997283)
    else assert.ok(osm.buildings[b.sourceIndex])
    if (b.wayId) {
      assert.ok(!seen.has(b.wayId), 'duplicate way ' + b.wayId)
      seen.add(b.wayId)
    }
    if (b.role === 'tower') {
      const parent = at(b.parentIndex)
      assert.equal(parent.role, 'podium')
      assert.ok(b.h > parent.h)
      assert.ok(b.baseM >= parent.h || parent.baseM > 0)
    }
  }
  for (const [, id] of PART_FOOTPRINTS) {
    if (id !== 775171564) assert.ok(seen.has(id), 'missing part ' + id)
  }
})

test('nearby POI heights, dissimilar footprints and maximum part heights cannot inflate an annex', () => {
  const p = [[0,0], [10,0], [10,10], [0,10], [0,0]]
  const b = [{ p, n: '裙房' }]
  const q = { id: 1, x: 4, z: 4, a: 100, h: 230, src: 'height' }
  for (const patch of [{ x: 32 }, { a: 500 }, { name: '主塔' }, { part: true }, { src: 'part' }]) {
    const [base] = resolveLandmarkHeights(b, [{ ...q, ...patch }])
    assert.equal(base.precision, 'area')
    assert.ok(base.h < 20)
  }
  assert.equal(resolveLandmarkHeights(b, [q])[0].h, 230)
  assert.equal(resolveLandmarkHeights([{ p, h: 12 }], [q])[0].h, 12)
})

test('the two towers at Star River share a base without a second facade below 18 metres', () => {
  assert.equal(at(4).role, 'podium')
  assert.equal(at(4).h, 18)
  assert.equal(at(4).precision, 'podium-estimate')
  for (const [base, child, top] of [[4,130,100], [4,131,100], [5,45,200.5], [39,42,180], [49,128,230.9]]) {
    assert.equal(at(child).baseM, at(base).h)
    assert.equal(at(child).parentIndex, base)
    assert.equal(at(child).h, top)
    assert.equal(at(child).p, osm.buildings[child].p)
  }
  for (const i of [153, 154]) assert.ok(at(i).h < 25)
  assert.equal(at(81).h, 280)
  assert.equal(at(82).h, 250)
})

test('restored footprints keep original podium levels and official heights only on tower sections', () => {
  for (const [id, parent, low, high] of [
    [237818421,26,14.4,216], [237818422,28,14.4,218], [612997284,93,18,249.88],
  ]) {
    const tower = way(id)
    assert.equal(tower.parentIndex, parent)
    assert.equal(tower.h, high)
    assert.equal(tower.baseM, low)
    assert.equal(at(parent).h, low)
    assert.ok(tower.extent.area < at(parent).extent.area)
  }
  const south = rows.filter(b => b.sourceIndex === 120)
  assert.deepEqual(south.map(b => b.h).sort((a,b) => a-b), [196,266,266,286])
  assert.equal(south.filter(b => b.crown).length, 1)
  assert.equal(way(1253254379).h, 208)
  assert.equal(way(612997286).h, 375.6)
  assert.equal(way(529086136).h, 245.8)
  assert.equal(way(529086136).baseM, 0)
  assert.equal(at(1686).baseM, 36)
  assert.equal(at(1686).h, 64)
})

test('modelled landmarks and underground passages have no extra procedural copy', () => {
  for (const i of [0,80,1328,1332,2043,163,164,165,166,277,278,2044]) assert.equal(at(i), undefined)
})

async function glb(path) {
  const file = await readFile(new URL(path, import.meta.url))
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(
    file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '')
  return scene
}
const bounds = node => new Box3().setFromObject(node, true)

test('landmark height metadata agrees with actual GLB meshes in metres', async () => {
  for (const {file, heightM} of GLB_LANDMARKS) {
    const box = bounds(await glb('../../../public/sz/glb/' + file))
    assert.ok(Math.abs(box.max.y - heightM) < 0.01, file)
    assert.ok(Math.abs(box.min.y) < 0.01, file)
  }
})

test('the 60 m high addition is registered to every original roof vertex and reaches the mechanical box', async () => {
  const expo = await glb('../../../public/sz/glb/expo.glb')
  const insert = await glb('./expo-ridge.glb')
  const { min, max } = bounds(insert)
  assert.equal(max.y, 60)
  assert.ok(min.x >= -271.5 && max.x <= 271.5)
  assert.ok(min.z >= -141 && max.z <= 141)
  const mech = bounds(expo.getObjectByName('mech'))
  const roof = expo.getObjectByName('roof').geometry.attributes.position
  const top = new Map()
  const key = (pos, i) => pos.getX(i) + '/' + pos.getZ(i)
  for (let i = 0; i < roof.count; i++) {
    // Blender's solidify modifier moves underside vertices along the normals.
    if (!Number.isInteger(roof.getX(i) / 5.625) || !Number.isInteger(roof.getZ(i) / 14)) continue
    const point = key(roof, i)
    top.set(point, Math.max(top.get(point) ?? 0, roof.getY(i)))
  }
  assert.equal(top.size, 97 * 21)
  let meshes = 0, overlaps = false
  insert.traverse(node => {
    if (!node.isMesh) return
    meshes++
    assert.ok(['RidgeShell','RidgeGlass','RidgeLamps'].includes(node.name))
    const pos = node.geometry.attributes.position
    assert.ok(pos.array.every(Number.isFinite))
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
      if (Math.abs(x) > 180 && Math.abs(z) > 27 && y > 47 && y < mech.max.y) overlaps = true
      const point = key(pos, i)
      if (Math.abs(top.get(point) + 0.14 - y) < 1e-4) top.delete(point)
    }
  })
  assert.equal(meshes, 3)
  assert.ok(overlaps)
  assert.equal(top.size, 0)
})
