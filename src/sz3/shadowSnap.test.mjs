import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { snapDirectionalShadow, shadowMapResolution } from './shadowSnap.js'

function projectOriginToTexels(light, mapSize) {
  light.updateMatrixWorld(true)
  light.target.updateMatrixWorld(true)
  light.shadow.updateMatrices(light)
  const origin = new THREE.Vector3(0, 0, 0).applyMatrix4(light.shadow.matrix)
  // shadow.matrix 将世界坐标直接映射到 [0, 1] UV，乘以 mapSize 即阴影纹素坐标
  return { x: origin.x * mapSize, y: origin.y * mapSize }
}

function makeLight(mapSize = 1536, extent = 60) {
  const light = new THREE.DirectionalLight('#fff2d8', 2.8)
  light.castShadow = true
  light.shadow.mapSize.set(mapSize, mapSize)
  light.shadow.camera.left = -extent
  light.shadow.camera.right = extent
  light.shadow.camera.top = extent
  light.shadow.camera.bottom = -extent
  light.shadow.camera.near = 1
  light.shadow.camera.far = 240
  light.shadow.camera.updateProjectionMatrix()
  return light
}

test('相机/玩家移动亚纹素及任意距离时，阴影相机投影后的世界原点偏移恒为纹素整数倍', () => {
  const mapSize = 1536
  const extent = 60
  const light = makeLight(mapSize, extent)
  const offsets = [
    new THREE.Vector3(38.2, 24.5, 11.4),  // 上午斜阳
    new THREE.Vector3(12.0, 68.0, 18.0),  // 午后高阳
    new THREE.Vector3(-42.5, 13.0, 14.2), // 黄昏低斜阳
    new THREE.Vector3(0.0, 72.0, 0.01),   // 接近天顶
  ]

  const baseCenter = new THREE.Vector3(-79.7, 0, -189.2)
  const moves = [
    [0.001, 0.002],
    [0.015, -0.023],
    [0.039, 0.039], // 约半纹素（1 纹素 = 120/1536 = 0.078125）
    [0.078, 0.001], // 刚跨一纹素
    [0.531, -0.847],
    [4.123, 2.789],
    [-18.4, 31.6],
  ]

  for (const lightOffset of offsets) {
    snapDirectionalShadow(
      baseCenter, lightOffset, extent * 2, extent * 2, mapSize, mapSize,
      light.target.position, light.position,
    )
    const refTexel = projectOriginToTexels(light, mapSize)

    for (const [dx, dz] of moves) {
      const moved = new THREE.Vector3(baseCenter.x + dx, 0, baseCenter.z + dz)
      const info = snapDirectionalShadow(
        moved, lightOffset, extent * 2, extent * 2, mapSize, mapSize,
        light.target.position, light.position,
      )
      const curTexel = projectOriginToTexels(light, mapSize)
      const diffX = curTexel.x - refTexel.x
      const diffY = curTexel.y - refTexel.y
      assert.ok(
        Math.abs(diffX - Math.round(diffX)) < 1e-4,
        `X 偏移非整数纹素: diffX=${diffX}, offset=${lightOffset.toArray()}, move=${[dx, dz]}`,
      )
      assert.ok(
        Math.abs(diffY - Math.round(diffY)) < 1e-4,
        `Y 偏移非整数纹素: diffY=${diffY}, offset=${lightOffset.toArray()}, move=${[dx, dz]}`,
      )
      // 对齐后目标点不会远离玩家中心超过半个纹素体对角线
      const dist = light.target.position.distanceTo(moved)
      const maxDrift = Math.hypot(info.texelW, info.texelH, info.texelW) * 0.5 + 1e-6
      assert.ok(dist <= maxDrift, `对齐漂移过大: ${dist} > ${maxDrift}`)
    }
  }
})

test('微小亚纹素抖动落在同一纹素格内时，光源与目标位置完全不变（零重绘抖动）', () => {
  const light = makeLight(1536, 60)
  const lightOffset = new THREE.Vector3(30, 40, 12)
  const center = new THREE.Vector3(-91.55, 0, -195.51)

  const p0 = new THREE.Vector3(), t0 = new THREE.Vector3()
  snapDirectionalShadow(center, lightOffset, 120, 120, 1536, 1536, t0, p0)
  // 围绕已对齐的目标点做 < 0.25 纹素扰动
  const p1 = new THREE.Vector3(), t1 = new THREE.Vector3()
  const tiny = new THREE.Vector3(t0.x + 0.008, t0.y, t0.z - 0.008)
  snapDirectionalShadow(tiny, lightOffset, 120, 120, 1536, 1536, t1, p1)

  assert.ok(t0.distanceTo(t1) < 1e-9, '同格内亚纹素移动目标应保持完全静止')
  assert.ok(p0.distanceTo(p1) < 1e-9, '同格内亚纹素移动光源应保持完全静止')
})

test('shadowMapResolution 按画质降级，手机低档 1024，桌面保持 1536 不盲目翻倍', () => {
  assert.equal(shadowMapResolution(0), 512)
  assert.equal(shadowMapResolution(1), 1024)
  assert.equal(shadowMapResolution(2), 1536)
  assert.equal(shadowMapResolution(3), 1536)
  assert.equal(shadowMapResolution(99), 1536)
  assert.equal(shadowMapResolution(-1), 512)
})
