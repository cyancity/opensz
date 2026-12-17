// 方向光阴影纹素对齐（texel snapping）与画质分档分辨率，消除镜头/玩家移动时的阴影抖动（shadow swimming）。

const MAP_SIZES = [512, 1024, 1536, 1536]

/**
 * 按阴影画质档位返回阴影贴图分辨率：
 * 0 关（512 占位），1 手机/低档降级到 1024，2/3 桌面保持 1536，不盲目翻倍。
 */
export function shadowMapResolution(shadowTier) {
  const idx = Math.max(0, Math.min(MAP_SIZES.length - 1, Math.round(shadowTier ?? 2)))
  return MAP_SIZES[idx]
}

/**
 * 将方向光投影中心按阴影贴图世界空间纹素步长对齐到光源正交基。
 * 当 center 在世界空间做任意亚纹素或跨纹素移动时，世界原点投影到阴影贴图中的偏移始终为整数纹素。
 */
export function snapDirectionalShadow(
  center,
  lightOffset,
  frustumWidth,
  frustumHeight,
  mapWidth,
  mapHeight,
  outTarget,
  outPosition,
) {
  const ox = lightOffset.x
  const oy = lightOffset.y
  const oz = lightOffset.z
  const len = Math.hypot(ox, oy, oz) || 1
  // 与 Three.js Matrix4.lookAt(eye, target, up) 相同的右手正交基 (R, U, F)
  const fx = ox / len
  const fy = oy / len
  const fz = oz / len

  // worldUp 默认 (0, 1, 0)，正午近垂直时退化到 (0, 0, 1)
  const nearZenith = Math.abs(fy) > 0.999
  const upx = 0
  const upy = nearZenith ? 0 : 1
  const upz = nearZenith ? 1 : 0

  // R = normalize(cross(worldUp, F))
  let rx = upy * fz - upz * fy
  let ry = upz * fx - upx * fz
  let rz = upx * fy - upy * fx
  const rLen = Math.hypot(rx, ry, rz) || 1
  rx /= rLen; ry /= rLen; rz /= rLen

  // U = cross(F, R)
  const ux = fy * rz - fz * ry
  const uy = fz * rx - fx * rz
  const uz = fx * ry - fy * rx

  const texelW = frustumWidth / Math.max(1, mapWidth)
  const texelH = frustumHeight / Math.max(1, mapHeight)

  const cx = center.x
  const cy = center.y
  const cz = center.z

  const gridU = Math.round((cx * rx + cy * ry + cz * rz) / texelW)
  const gridV = Math.round((cx * ux + cy * uy + cz * uz) / texelH)
  const gridW = Math.round((cx * fx + cy * fy + cz * fz) / texelW)

  const u = gridU * texelW
  const v = gridV * texelH
  const w = gridW * texelW

  const tx = u * rx + v * ux + w * fx
  const ty = u * ry + v * uy + w * fy
  const tz = u * rz + v * uz + w * fz

  outTarget.set(tx, ty, tz)
  outPosition.set(tx + ox, ty + oy, tz + oz)
  return { texelW, texelH, gridU, gridV, gridW }
}
