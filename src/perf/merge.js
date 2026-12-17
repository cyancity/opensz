// src/perf/merge.js
// 静态网格合并 / 冻结 / 共享资源 / 实例化工具。
// 目标:降低 draw call,全地图 < 300。
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const _m4 = new THREE.Matrix4()

// ---------------------------------------------------------------------------
// 内部辅助
// ---------------------------------------------------------------------------

function clearMorphs(geo) {
  geo.morphAttributes = {}
  geo.morphTargetsRelative = false
}

// 从已变换的克隆几何体中按 group 抽取子几何体。
// indexed 情形共享 attribute(只读,mergeGeometries 不会修改),只拷贝 index 切片;
// non-indexed 情形拷贝 attribute 切片。
function extractGroup(geo, group) {
  const g = new THREE.BufferGeometry()
  if (geo.index) {
    for (const name of Object.keys(geo.attributes)) {
      g.setAttribute(name, geo.attributes[name])
    }
    const idx = geo.index.array.slice(group.start, group.start + group.count)
    g.setIndex(new THREE.BufferAttribute(idx, 1))
  } else {
    for (const name of Object.keys(geo.attributes)) {
      const attr = geo.attributes[name]
      const is = attr.itemSize
      const arr = attr.array.slice(group.start * is, (group.start + group.count) * is)
      g.setAttribute(name, new THREE.BufferAttribute(arr, is))
    }
  }
  return g
}

// 统一一个 bucket 内所有几何体的 attribute 集合与 index 形态:
// - 只保留所有几何体共有的 attribute
// - 若混入非 indexed 几何体,全部转 non-indexed
// 返回可交给 mergeGeometries 的数组;新增的转换副本推入 disposables。
function normalizeBucket(entries, disposables) {
  let shared = null
  for (const e of entries) {
    const keys = Object.keys(e.geo.attributes)
    shared = shared === null ? keys : shared.filter((n) => keys.includes(n))
  }
  if (!shared || !shared.includes('position')) return null

  const anyNonIndexed = entries.some((e) => !e.geo.index)
  const out = []
  for (const e of entries) {
    let geo = e.geo
    if (anyNonIndexed && geo.index) {
      geo = geo.toNonIndexed()
      disposables.push(geo)
    }
    for (const k of Object.keys(geo.attributes)) {
      if (!shared.includes(k)) geo.deleteAttribute(k)
    }
    geo.clearGroups()
    out.push(geo)
  }
  return out
}

// ---------------------------------------------------------------------------
// mergeStatic
// ---------------------------------------------------------------------------

/**
 * 把 group 下所有静态 mesh 按材质分桶合并成少量大 mesh。
 *
 * 跳过:InstancedMesh、SkinnedMesh、visible=false、userData.noMerge、无几何体的节点。
 * 世界矩阵相对于 group 烘焙进顶点(乘 group.matrixWorld 的逆),
 * 因此把返回的 group 放到原 group 相同的父节点、并拷贝原 group 的
 * position/quaternion/scale 即可还原世界位置。
 *
 * @param {THREE.Object3D} group
 * @param {{ keepRaycast?: boolean }} [opts] keepRaycast=false 时合并结果不响应 raycast(省 CPU)
 * @returns {{ group: THREE.Group, stats: { before: number, after: number, skipped: number } }}
 */
export function mergeStatic(group, { keepRaycast = false } = {}) {
  group.updateWorldMatrix(true, true)
  const invRoot = new THREE.Matrix4().copy(group.matrixWorld).invert()

  /** @type {Map<THREE.Material, {geo: THREE.BufferGeometry, castShadow: boolean, receiveShadow: boolean}[]>} */
  const buckets = new Map()
  const disposables = []
  let before = 0
  let skipped = 0

  const push = (mat, geo, mesh) => {
    let arr = buckets.get(mat)
    if (!arr) {
      arr = []
      buckets.set(mat, arr)
    }
    // 每条 entry 独立记录 shadow 标志,合并时 OR 聚合
    arr.push({ geo, castShadow: !!mesh.castShadow, receiveShadow: !!mesh.receiveShadow })
  }

  group.traverse((obj) => {
    if (!obj.isMesh) return
    // noMerge 沿祖先链生效:会动的/要单独交互的子树在任意父级打上标记即可整棵跳过
    let noMerge = false
    for (let p = obj; p && p !== group.parent; p = p.parent) {
      if (p.userData?.noMerge) {
        noMerge = true
        break
      }
    }
    if (obj.isInstancedMesh || obj.isSkinnedMesh || !obj.visible || noMerge || !obj.geometry) {
      skipped++
      return
    }
    before++
    _m4.copy(invRoot).multiply(obj.matrixWorld)

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
    const groups = obj.geometry.groups

    if (Array.isArray(obj.material) && groups && groups.length > 0) {
      // 多材质:克隆一次、变换一次,再按 group 抽取(共享 attribute,不重复变换)
      const clone = obj.geometry.clone()
      clearMorphs(clone)
      clone.applyMatrix4(_m4)
      disposables.push(clone)
      for (const g of groups) {
        const mat = obj.material[g.materialIndex] ?? obj.material[0]
        if (!mat) continue
        const sub = extractGroup(clone, g)
        disposables.push(sub)
        push(mat, sub, obj)
      }
    } else {
      const clone = obj.geometry.clone()
      clearMorphs(clone)
      clone.applyMatrix4(_m4)
      disposables.push(clone)
      push(mats[0], clone, obj)
    }
  })

  const out = new THREE.Group()
  out.name = (group.name || 'static') + '__merged'
  let after = 0

  for (const [mat, entries] of buckets) {
    const geos = normalizeBucket(entries, disposables)
    if (!geos || geos.length === 0) continue
    const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false)
    if (!merged) {
      console.warn('[perf/mergeStatic] mergeGeometries 失败,材质:', mat?.name || mat?.type)
      continue
    }
    if (geos.length === 1) {
      // 单几何体直接复用,但它本来就是临时克隆,从 disposables 中移除防止误 dispose
      const i = disposables.indexOf(merged)
      if (i >= 0) disposables.splice(i, 1)
    }
    const mesh = new THREE.Mesh(merged, mat)
    mesh.castShadow = entries.some((e) => e.castShadow)
    mesh.receiveShadow = entries.some((e) => e.receiveShadow)
    mesh.matrixAutoUpdate = false
    mesh.updateMatrix()
    if (!keepRaycast) mesh.raycast = () => {}
    mesh.name = `merged_${mat?.name || mat?.type || 'mat'}_${after}`
    out.add(mesh)
    after++
  }

  for (const d of disposables) d.dispose()

  out.matrixAutoUpdate = false
  out.updateMatrix()

  return { group: out, stats: { before, after, skipped } }
}

// ---------------------------------------------------------------------------
// freezeStatic
// ---------------------------------------------------------------------------

/**
 * 冻结一个永不动弹的子树:先 updateMatrix(),再关掉 matrixAutoUpdate,
 * 省的每帧矩阵重算。根节点额外关 matrixWorldAutoUpdate。
 * 注意:只对永远不动的子树使用;若其父节点会移动,不要关 matrixWorldAutoUpdate,
 * 可以传 { shallowRoot: true } 只关 matrixAutoUpdate。
 *
 * @param {THREE.Object3D} object
 * @param {{ keepMatrixWorldAutoUpdate?: boolean }} [opts]
 */
export function freezeStatic(object, { keepMatrixWorldAutoUpdate = false } = {}) {
  object.traverse((obj) => {
    obj.updateMatrix()
    obj.matrixAutoUpdate = false
  })
  if (!keepMatrixWorldAutoUpdate) {
    // matrixWorldAutoUpdate=false 表示该子树的 matrixWorld 不再随父级更新,
    // 仅在整棵子树(含祖先链)静止时安全。
    object.matrixWorldAutoUpdate = false
  }
  return object
}

// ---------------------------------------------------------------------------
// 共享材质 / 几何体缓存
// ---------------------------------------------------------------------------

const materialCache = new Map()
const geometryCache = new Map()

/**
 * 全局共享材质缓存:同一 key 只创建一次,跨组件复用(相同材质是合并分桶的前提)。
 * @param {string} key
 * @param {() => THREE.Material} factory
 */
export function sharedMaterial(key, factory) {
  let m = materialCache.get(key)
  if (!m) {
    m = factory()
    if (!m.name) m.name = `shared_${key}`
    materialCache.set(key, m)
  }
  return m
}

/**
 * 全局共享几何体缓存:同一 key 只创建一次。
 * @param {string} key
 * @param {() => THREE.BufferGeometry} factory
 */
export function sharedGeometry(key, factory) {
  let g = geometryCache.get(key)
  if (!g) {
    g = factory()
    geometryCache.set(key, g)
  }
  return g
}

// ---------------------------------------------------------------------------
// toInstanced
// ---------------------------------------------------------------------------

/**
 * 把一组共享 geometry+material 的 mesh 合并为一个 InstancedMesh。
 * 世界矩阵原样写入 instance 矩阵(调用方把返回值加在场景根附近即可)。
 *
 * @param {THREE.Mesh[]} meshes 必须全部共享同一 geometry 与 material
 * @returns {THREE.InstancedMesh}
 */
export function toInstanced(meshes) {
  if (!meshes.length) throw new Error('[perf/toInstanced] 空数组')
  const first = meshes[0]
  const inst = new THREE.InstancedMesh(first.geometry, first.material, meshes.length)
  for (let i = 0; i < meshes.length; i++) {
    const m = meshes[i]
    m.updateWorldMatrix(true, false)
    inst.setMatrixAt(i, m.matrixWorld)
  }
  inst.instanceMatrix.needsUpdate = true
  inst.castShadow = meshes.some((m) => m.castShadow)
  inst.receiveShadow = meshes.some((m) => m.receiveShadow)
  inst.matrixAutoUpdate = false
  inst.updateMatrix()
  return inst
}
