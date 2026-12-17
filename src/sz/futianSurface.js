import * as THREE from 'three'
import * as texApi from './tex.js'

// 贴图不可用时由各图层保留原有纯色材质。
function texOf(name, ...args) {
  try {
    const fn = texApi[name]
    if (typeof fn !== 'function') return null
    const t = fn(...args)
    if (!t || !t.isTexture) return null
    return t
  } catch {
    return null
  }
}
// 克隆贴图并开重复包裹（缓存原图不动，避免影响其他使用方）
export function tilingTex(name, ...args) {
  const t = texOf(name, ...args)
  if (!t) return null
  const c = t.clone()
  c.wrapS = c.wrapT = THREE.RepeatWrapping
  c.needsUpdate = true
  return c
}

export { Y } from '../sz3/geo/surfaceLevels.js'
export const FLAT_MAT_OPTS = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }
