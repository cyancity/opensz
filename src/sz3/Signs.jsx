// 来了就是深圳人 v3：沿街商铺招牌 + 深圳地铁出入口（sz 模式，替代 FutianUrban 旧版）。
// 数据驱动：有交互的商铺与地点共用入口。无实证的装饰门头只展示业态。
// 全部文字走一张 canvas 图集（无 drei <Html>）；招牌面片合并 1 个 draw call，
// 商铺与通用站口合计 5 批，会展中心 D 口结构和内灯另各 1 批。
// 模块级只做纯数据预处理（无 DOM）；canvas 图集与几何体在组件 useMemo 内懒构建并缓存。
import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { METRO_LAYOUT } from './collision/metroLayout.js'
import {buildExitDetail,drawExitBand,exitPanels,isExpoExit,metroCell} from './geo/metroDetail.js'
import { SHOP_LAYOUT, KIND_STYLE, shopWindow } from './geo/shopSigns.js'
import { drawWindow, WINDOW_ROWS } from './shopWindows.js'

// ---------- 文字图集（懒构建，浏览器运行时一次性） ----------
const AW = 4096, AH = 4096, CW = 512, CH = 128, PAD = 8
const COLS = AW / CW, CELL_MAX = COLS * (AH / CH - WINDOW_ROWS)
const FONT = '"Microsoft YaHei","PingFang SC","Noto Sans CJK SC","SimHei",sans-serif'

function drawCellText(ctx, x0, y0, main, sub, bg, fg) {
  ctx.fillStyle = bg
  ctx.fillRect(x0, y0, CW, CH)
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'
  ctx.lineWidth = 4
  ctx.strokeRect(x0 + 4, y0 + 4, CW - 8, CH - 8)
  ctx.fillStyle = fg
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  let fs = sub ? 58 : 76
  ctx.font = `bold ${fs}px ${FONT}`
  while (fs > 22 && ctx.measureText(main).width > CW - 44) {
    fs -= 4
    ctx.font = `bold ${fs}px ${FONT}`
  }
  ctx.fillText(main, x0 + CW / 2, y0 + (sub ? 52 : CH / 2 + 2))
  if (sub) {
    ctx.font = `600 24px ${FONT}`
    ctx.fillStyle = 'rgba(255,255,255,0.82)'
    ctx.fillText(String(sub).toUpperCase().slice(0, 34), x0 + CW / 2, y0 + 100)
  }
}

function drawMetroLogo(ctx, x0, y0) {
  // 整条深绿横幅；左 128×128 居中画深圳地铁风格标志（绿圆环 + 红色抽象 M 纽带）
  ctx.fillStyle = '#0a5c36'
  ctx.fillRect(x0, y0, CW, CH)
  const cx = x0 + 64, cy = y0 + 64, r = 48
  ctx.fillStyle = '#f2f5f2'
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = '#0a8a4a'
  ctx.lineWidth = 7
  ctx.beginPath(); ctx.arc(cx, cy, r - 5, 0, Math.PI * 2); ctx.stroke()
  ctx.strokeStyle = '#d42a2a'
  ctx.lineWidth = 9
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(cx - 22, cy + 18); ctx.lineTo(cx - 22, cy - 16); ctx.lineTo(cx, cy + 4)
  ctx.lineTo(cx + 22, cy - 16); ctx.lineTo(cx + 22, cy + 18)
  ctx.stroke()
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.font = `bold 52px ${FONT}`
  ctx.fillText('深圳地铁', x0 + 132, y0 + 50)
  ctx.font = `600 22px ${FONT}`
  ctx.fillStyle = 'rgba(255,255,255,0.75)'
  ctx.fillText('SHENZHEN METRO', x0 + 134, y0 + 92)
}

function drawMetroCell(ctx, x0, y0, main, sub) {
  ctx.fillStyle = '#0e7a44'
  ctx.fillRect(x0, y0, CW, CH)
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'
  ctx.lineWidth = 4
  ctx.strokeRect(x0 + 4, y0 + 4, CW - 8, CH - 8)
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  let fs = sub ? 56 : 68
  ctx.font = `bold ${fs}px ${FONT}`
  while (fs > 22 && ctx.measureText(main).width > CW - 40) {
    fs -= 4
    ctx.font = `bold ${fs}px ${FONT}`
  }
  ctx.fillText(main, x0 + CW / 2, y0 + (sub ? 50 : CH / 2 + 2))
  if (sub) {
    ctx.font = `600 24px ${FONT}`
    ctx.fillStyle = 'rgba(255,255,255,0.85)'
    ctx.fillText(String(sub).toUpperCase().slice(0, 34), x0 + CW / 2, y0 + 98)
  }
}

// 图集状态：cellKey → 单元格索引；溢出时回退品类通用格（并记录，保证后续查询一致）
const ATLAS = { tex: null, map: new Map(), windows: new Map(), count: 0, ctx: null }
function cellXY(i) {
  return [(i % COLS) * CW, Math.floor(i / COLS) * CH]
}
function allocCell(key, draw, fallbackKey) {
  if (ATLAS.map.has(key)) return ATLAS.map.get(key)
  if (ATLAS.count >= CELL_MAX) {
    const fb = (fallbackKey && ATLAS.map.has(fallbackKey)) ? ATLAS.map.get(fallbackKey) : (ATLAS.map.get('__logo__') ?? 0)
    ATLAS.map.set(key, fb)
    return fb
  }
  const i = ATLAS.count++
  ATLAS.map.set(key, i)
  const [x0, y0] = cellXY(i)
  draw(ATLAS.ctx, x0, y0)
  return i
}
function cellUV(i, inset = PAD) {
  const x0 = (i % COLS) * CW, y0 = Math.floor(i / COLS) * CH
  return {
    u0: (x0 + inset) / AW, u1: (x0 + CW - inset) / AW,
    v0: 1 - (y0 + CH - inset) / AH, v1: 1 - (y0 + inset) / AH,
  }
}
// 方形徽标子区域（取单元格左端 128×128 方块）
function cellUVSquare(i) {
  const x0 = (i % COLS) * CW, y0 = Math.floor(i / COLS) * CH
  return {
    u0: (x0 + PAD) / AW, u1: (x0 + CH - PAD) / AW,
    v0: 1 - (y0 + CH - PAD) / AH, v1: 1 - (y0 + PAD) / AH,
  }
}
function ensureAtlas() {
  if (ATLAS.tex) return ATLAS.tex
  const canvas = document.createElement('canvas')
  canvas.width = AW; canvas.height = AH
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#101418'
  ctx.fillRect(0, 0, AW, AH)
  ATLAS.ctx = ctx

  // 固定格：地铁标志
  allocCell('__logo__', (c, x0, y0) => drawMetroLogo(c, x0, y0))
  // 品类通用兜底格
  for (const [k, [bg, en, label]] of Object.entries(KIND_STYLE)) {
    allocCell('__cat__' + k, (c, x0, y0) => drawCellText(c, x0, y0, label, en, bg, '#ffffff'))
  }
  // 商铺招牌格（同名同色的真实/填充招牌自动复用）
  for (const s of SHOP_LAYOUT) {
    allocCell('shop:' + s.name + '|' + s.bg, (c, x0, y0) => drawCellText(c, x0, y0, s.name, s.en, s.bg, '#ffffff'), '__cat__' + s.kk)
    if (s.locId) ATLAS.windows.set(s.locId,drawWindow(ctx,s,shopWindow(s).height,AW,AH,CW,CH,PAD))
  }
  // 地铁站名格 + 出口字母格
  const stNames = new Set(), exNames = new Set()
  for (const m of METRO_LAYOUT) { stNames.add(m.station + '|' + m.en); exNames.add(m.exit) }
  for (const key of stNames) {
    const [nm, en] = key.split('|')
    allocCell('mst:' + key, (c, x0, y0) => drawMetroCell(c, x0, y0, nm + '站', en || 'METRO STATION'))
  }
  for (const ex of exNames) {
    allocCell('mex:' + ex, (c, x0, y0) => drawMetroCell(c, x0, y0, ex + ' 出口', 'EXIT ' + ex))
  }
  const expo=METRO_LAYOUT.find(isExpoExit)
  if(expo)for(const kind of ['lintel','pylon']){
    allocCell(metroCell(kind),(ctx,x,y)=>drawExitBand(ctx,x,y,CW,CH,PAD,kind,expo,drawMetroLogo,FONT))
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.anisotropy = 4
  tex.needsUpdate = true
  ATLAS.tex = tex
  return tex
}

// ---------- 几何构建 ----------
function geomBase() {
  return { pos: [], nrm: [], uv: [], idx: [], n: 0 }
}
// 追加一个矩形面片：中心 c，右向量 r，上向量 u，法线 n，半宽 hw 半高 hh
function quad(g, cx, cy, cz, rx, ry, rz, ux, uy, uz, nx, ny, nz, hw, hh, uv) {
  const { pos, nrm, uv: uvs, idx } = g
  const base = g.n
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    pos.push(cx + rx * hw * sx + ux * hh * sy, cy + ry * hw * sx + uy * hh * sy, cz + rz * hw * sx + uz * hh * sy)
    nrm.push(nx, ny, nz)
  }
  uvs.push(uv.u0, uv.v0, uv.u1, uv.v0, uv.u1, uv.v1, uv.u0, uv.v1)
  idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
  g.n += 4
}
function bakeGeom(g) {
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.nrm, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2))
  geo.setIndex(g.idx)
  return geo
}
// 盒子/圆柱（深色背板/框架/雨棚结构用，无 uv 需求）
function boxGeo(list, w, h, d, x, y, z, yaw = 0) {
  const g = new THREE.BoxGeometry(w, h, d)
  const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z)
  g.applyMatrix4(m)
  list.push(g)
}
function cylGeo(list, rT, rB, h, seg, x, y, z) {
  const g = new THREE.CylinderGeometry(rT, rB, h, seg)
  g.translate(x, y, z)
  list.push(g)
}
// 局部坐标 → 世界（绕 yaw 旋转 + 平移）；局部 +z 朝道路
const loc2w = (x, z, yaw, lx, lz) => [
  x + Math.cos(yaw) * lx + Math.sin(yaw) * lz,
  z - Math.sin(yaw) * lx + Math.cos(yaw) * lz,
]

let SHOP_CACHE = null
function buildShopMeshes() {
  if (SHOP_CACHE) return SHOP_CACHE
  ensureAtlas()
  const faces = geomBase()
  const backs = []
  const catDefault = ATLAS.map.get('__cat__default') ?? 0
  for (const s of SHOP_LAYOUT) {
    const sin = Math.sin(s.yaw), cos = Math.cos(s.yaw)
    // 外法线即面片朝向（局部 +z 旋转后 = 法线方向）
    const nx = sin, nz = cos
    const rx = cos, rz = -sin // 局部 +x 旋转后的世界向量（面内右方向，文字不镜像）
    // 背板前表面在 +.05u，文字仅外移 1cm，斜看不再有悬空的第二块牌。
    const cx = s.x + nx * .052, cz = s.z + nz * .052
    const ci = ATLAS.map.get('shop:' + s.name + '|' + s.bg) ?? catDefault
    quad(faces, cx, s.yc, cz, rx, 0, rz, 0, 1, 0, nx, 0, nz, s.w / 2, s.h / 2, cellUV(ci))
    // 深色背板：比面片大一圈，半嵌墙（墙面在 0，板心内退 0.03，板厚 0.16 → 出墙 0.05）
    const bx = s.x - nx * 0.03, bz = s.z - nz * 0.03
    if (!s.locId) {
      boxGeo(backs, s.w + 0.1, s.h + 0.1, 0.16, bx, s.yc, bz, s.yaw)
      boxGeo(backs, s.w * 0.7, 0.05, 0.22, s.x + nx * 0.02, s.yc + s.h / 2 + 0.07, s.z + nz * 0.02, s.yaw)
    }
    if (s.locId) {
      // 实体店灯箱采用贴墙窄边框，底边接住门楣，不叠加原来突出的黑色挑檐。
      boxGeo(backs,s.w+.028,s.h+.048,.16,bx,s.yc-.012,bz,s.yaw)
      const {base,height:h}=shopWindow(s),cy=base+h/2
      const uv=ATLAS.windows.get(s.locId)
      quad(faces,s.x-nx*.036,cy,s.z-nz*.036,rx,0,rz,0,1,0,nx,0,nz,s.w/2,h/2,uv)
      for (const t of [-s.w/2,-.20,.20,s.w/2]) {
        boxGeo(backs,.014,h,.052,s.x+rx*t-nx*.032,cy,s.z+rz*t-nz*.032,s.yaw)
      }
    }
  }
  const faceGeo = bakeGeom(faces)
  const backGeo = mergeGeometries(backs, false)
  backs.forEach((g) => g.dispose())
  const signMat = new THREE.MeshStandardMaterial({
    map: ATLAS.tex, emissiveMap: ATLAS.tex, emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.32, roughness: 0.55, metalness: 0.05,
  })
  const backMat = new THREE.MeshStandardMaterial({ color: '#22262b', roughness: 0.6, metalness: 0.35 })
  const faceMesh = new THREE.Mesh(faceGeo, signMat)
  const backMesh = new THREE.Mesh(backGeo, backMat)
  for (const m of [faceMesh, backMesh]) {
    m.castShadow = false
    m.receiveShadow = true
    m.matrixAutoUpdate = false
    m.updateMatrix()
  }
  SHOP_CACHE = { faceMesh, backMesh }
  return SHOP_CACHE
}

// 立牌/雨棚字带排布：[徽标][站名][出口] 横向三段
const BAND_PARTS = [
  { off: -0.44, w: 0.13, kind: 'logo' },
  { off: -0.065, w: 0.56, kind: 'station' },
  { off: 0.395, w: 0.17, kind: 'exit' },
]

let METRO_CACHE = null
function buildMetroMeshes() {
  if (METRO_CACHE) return METRO_CACHE
  ensureAtlas()
  const faces = geomBase()
  const darks = []
  const glasses = []
  let entrance=null,lights=null
  const logoIdx = ATLAS.map.get('__logo__') ?? 0
  const logoUV = cellUVSquare(logoIdx)
  const uvFor = (m, kind) => {
    if (kind === 'logo') return logoUV
    const key = kind === 'station' ? 'mst:' + m.station + '|' + m.en : 'mex:' + m.exit
    const i = ATLAS.map.get(key)
    return i === undefined ? null : cellUV(i)
  }
  for (const m of METRO_LAYOUT) {
    const { x, z, yaw, ground=.075, boardSide=1 } = m
    const sin = Math.sin(yaw), cos = Math.cos(yaw)
    if(isExpoExit(m)){
      const detail=buildExitDetail(m)
      glasses.push(detail.glass)
      entrance=new THREE.Mesh(detail.shell,new THREE.MeshStandardMaterial({
        vertexColors:true,roughness:.56,metalness:.19,
      }))
      lights=new THREE.Mesh(detail.lights,new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false}))
      entrance.name='会展中心站 D 口 · 站亭'
      lights.name='会展中心站 D 口 · 内照明'
      for(const p of exitPanels(m)){
        const [px,pz]=loc2w(x,z,yaw,p.x,p.z)
        const c=Math.cos(yaw+p.turn),s=Math.sin(yaw+p.turn)
        const uv=cellUV(ATLAS.map.get(metroCell(p.kind)))
        quad(faces,px,ground+p.y,pz,c,0,-s,0,1,0,s,0,c,p.w/2,p.h/2,uv)
      }
      continue
    }
    // --- 结构（局部 +z 朝道路）---
    // 踏步黑洞（地下入口感）
    boxGeo(darks, 1.16, 0.05, 0.72, x, ground+.01, z, yaw)
    // 玻璃围合盒 1.2 宽 × 0.55 高 × 0.8 深（低雨棚亭）
    {
      const g = new THREE.BoxGeometry(1.2, 0.55, 0.8)
      const mm = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, ground + 0.275, z)
      g.applyMatrix4(mm)
      glasses.push(g)
    }
    // 顶部深色压顶（略大一圈，挑檐感）
    boxGeo(darks, 1.26, 0.07, 0.86, x, ground + 0.55 + 0.035, z, yaw)
    // 两侧金属立柱（前角）
    for (const sd of [-1, 1]) {
      const [cx2, cz2] = loc2w(x, z, yaw, sd * 0.57, 0.37)
      boxGeo(darks, 0.06, 0.55, 0.06, cx2, ground + 0.275, cz2, yaw)
    }
    // --- 雨棚前脸字带 ---
    {
      const cy = ground+.425, ch = 0.15
      for (const part of BAND_PARTS) {
        const uv = uvFor(m, part.kind)
        if (!uv) continue
        const [wx, wz] = loc2w(x, z, yaw, part.off, 0.425)
        quad(faces, wx, cy, wz, cos, 0, -sin, 0, 1, 0, sin, 0, cos, part.w / 2, ch / 2, uv)
      }
    }
    // --- 立牌柱 + 牌面 + 双面字 ---
    {
      const [px, pz] = loc2w(x, z, yaw, boardSide*.95, 0.5)
      cylGeo(darks, 0.03, 0.03, 0.85, 6, px, ground + 0.425, pz)
      const py = ground+.745
      // 牌面箱：面朝 ±x 局部（顺人行道方向可读），长轴沿局部 z
      boxGeo(darks, 0.05, 0.38, 1.16, px, py, pz, yaw)
      const nxx = cos, nzz = -sin // 局部 +x 的世界向量
      for (const side of [1, -1]) {
        const fx2 = px + nxx * side * 0.028, fz2 = pz + nzz * side * 0.028
        // 面内"右"向量（从外侧看文字不镜像）：right = up × n
        const rx = -sin * side, rz = -cos * side
        for (const part of BAND_PARTS) {
          const uv = uvFor(m, part.kind)
          if (!uv) continue
          const ox = fx2 + rx * part.off, oz = fz2 + rz * part.off
          quad(faces, ox, py, oz, rx, 0, rz, 0, 1, 0, nxx * side, 0, nzz * side, part.w / 2, 0.16, uv)
        }
      }
    }
  }
  const faceGeo = bakeGeom(faces)
  const darkGeo = mergeGeometries(darks, false)
  darks.forEach((g) => g.dispose())
  const glassGeo = glasses.length ? mergeGeometries(glasses, false) : null
  glasses.forEach((g) => g.dispose())
  const signMat = new THREE.MeshStandardMaterial({
    map: ATLAS.tex, emissiveMap: ATLAS.tex, emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.32, roughness: 0.55, metalness: 0.05,
  })
  const darkMat = new THREE.MeshStandardMaterial({ color: '#3c434a', roughness: 0.45, metalness: 0.6 })
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#a8d0e0', transparent: true, opacity: 0.5, roughness: 0.15, metalness: 0.2,
  })
  const faceMesh = new THREE.Mesh(faceGeo, signMat)
  const darkMesh = new THREE.Mesh(darkGeo, darkMat)
  const glassMesh = glassGeo ? new THREE.Mesh(glassGeo, glassMat) : null
  for (const mm of [faceMesh, darkMesh, glassMesh, entrance, lights]) {
    if (!mm) continue
    mm.castShadow = false
    mm.receiveShadow = mm!==lights
    mm.matrixAutoUpdate = false
    mm.updateMatrix()
  }
  METRO_CACHE = { faceMesh, darkMesh, glassMesh, entrance, lights }
  return METRO_CACHE
}

// ---------- 组件 ----------
export function ShopSigns() {
  const meshes = useMemo(() => buildShopMeshes(), [])
  if (!meshes) return null
  return (
    <group>
      <primitive object={meshes.faceMesh} />
      <primitive object={meshes.backMesh} />
    </group>
  )
}

export function MetroEntrances() {
  const meshes = useMemo(() => buildMetroMeshes(), [])
  if (!meshes) return null
  return (
    <group>
      {meshes.glassMesh && <primitive object={meshes.glassMesh} />}
      {meshes.entrance && <primitive object={meshes.entrance} />}
      {meshes.lights && <primitive object={meshes.lights} />}
      <primitive object={meshes.darkMesh} />
      <primitive object={meshes.faceMesh} />
    </group>
  )
}

export function StreetSigns() {
  return (
    <group>
      <ShopSigns />
      <MetroEntrances />
    </group>
  )
}

export default StreetSigns

// 统计（纯数据，构建期安全）
export const SIGN_STATS = {
  shops: SHOP_LAYOUT.length,
  metros: METRO_LAYOUT.length,
}
