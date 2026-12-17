// 程序贴图工厂：街道路面用共享数据贴图，其他用 canvas，模块级缓存幂等。
// 注意：不要在模块顶层执行 DOM 操作——所有贴图都在函数内懒生成（vite build 的 node 环境不会触发）。
// 通用约定：colorSpace = SRGBColorSpace，wrapS/wrapT = RepeatWrapping，anisotropy = 4。
import * as THREE from 'three'
import { STONE_REPEAT_M, surfaceTexture } from '../sz3/geo/surfaceTexture.js'
import { addWaterRipples } from './waterRipples.js'

// 确定性伪随机（mulberry32）：同 seed 结果稳定，跨 build 一致
export function seededRandom(seed) {
  let a = seed >>> 0
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
// 字符串/数字混合哈希 → uint32
function hashSeed(s) {
  const str = String(s)
  let h = 2166136261
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}

export function makeCanvas(w, h) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  return c
}

function finalize(canvas, { srgb = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas)
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = 4
  return tex
}

const cache = new Map()
function cached(key, make) {
  if (!cache.has(key)) cache.set(key, make())
  return cache.get(key)
}

// 分块道路和本地重建路网使用相同的 UV。宽度随道路变化，沿线一周期约 12 m。
export function asphaltTexture() {
  return cached('asphalt', () => surfaceTexture('asphalt',1,2.25))
}

// 原始人行道 UV 一周期横向 8 m、纵向 10 m。前景铺砖由 Street 覆盖。
export function sidewalkTexture() {
  return cached('sidewalk', () => surfaceTexture('stone',8/STONE_REPEAT_M,10/STONE_REPEAT_M))
}

// ---------- 3. 草地 ----------
// 512²，绿底 + 双色噪点 + 零星更深草簇点。repeat 平铺。
export function grassTexture() {
  return cached('grass', () => {
    const S = 512
    const c = makeCanvas(S, S)
    const ctx = c.getContext('2d')
    // 噪点将重写每个像素。直接生成不透明 RGBA，避免读取画布底色。
    const img = ctx.createImageData(S, S)
    const d = img.data
    const rnd = seededRandom(3301)
    // 双色噪点：在偏黄绿 #6f8c4e 与偏深绿 #4c6b3a 之间抖动
    const warm = [111, 140, 78], cool = [76, 107, 58]
    for (let i = 0; i < d.length; i += 4) {
      const t = rnd()
      d[i] = warm[0] * t + cool[0] * (1 - t) + (rnd() - 0.5) * 16
      d[i + 1] = warm[1] * t + cool[1] * (1 - t) + (rnd() - 0.5) * 16
      d[i + 2] = warm[2] * t + cool[2] * (1 - t) + (rnd() - 0.5) * 10
      d[i + 3] = 255
    }
    ctx.putImageData(img, 0, 0)
    // 零星更深草簇：小团点
    const rnd2 = seededRandom(8819)
    for (let k = 0; k < 260; k++) {
      const x = rnd2() * S, y = rnd2() * S, r = 2 + rnd2() * 5
      ctx.fillStyle = `rgba(52,78,40,${0.12 + rnd2() * 0.2})`
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill()
    }
    // 少量干黄斑
    for (let k = 0; k < 40; k++) {
      const x = rnd2() * S, y = rnd2() * S, r = 2 + rnd2() * 4
      ctx.fillStyle = `rgba(150,148,92,${0.08 + rnd2() * 0.12})`
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill()
    }
    return finalize(c)
  })
}

// ---------- 4. 水面波纹 ----------
// 512²，深蓝绿基底 + 多层正弦波纹高光条带。map 与 bumpMap 可共用同一张。
// 用法：map + bumpMap（bumpScale 0.05~0.1），offset.y 随时间微移做流动感。
export function waterTexture() {
  return cached('water', () => {
    const S = 512
    const c = makeCanvas(S, S)
    const ctx = c.getContext('2d')
    // 基底竖向渐变（深蓝绿）
    const g = ctx.createLinearGradient(0, 0, 0, S)
    g.addColorStop(0, '#1e4652')
    g.addColorStop(0.5, '#1a3f4e')
    g.addColorStop(1, '#17384a')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, S, S)
    const img = ctx.getImageData(0, 0, S, S)
    addWaterRipples(img.data, S)
    ctx.putImageData(img, 0, 0)
    // 细碎波光点
    const rnd = seededRandom(2205)
    for (let k = 0; k < 500; k++) {
      const x = rnd() * S, y = rnd() * S
      ctx.fillStyle = `rgba(200,230,235,${0.04 + rnd() * 0.1})`
      ctx.fillRect(x, y, 1 + rnd() * 3, 1)
    }
    return finalize(c)
  })
}

// ---------- 5. 玻璃幕墙立面 ----------
// 256×512，竖向窗框网格 cols 列 + floors 层楼层线；每格玻璃蓝灰渐变、顶部天空反光渐亮；
// litRatio 比例窗格随机点亮（暖黄/冷白，夜景亮灯点缀）。seed 确定性。
// 用法：楼体侧面 map，repeat 按面宽/层数比例设置；tint 为玻璃基调色。
export function facadeTexture({ seed = 1, floors = 20, cols = 8, litRatio = 0.35, tint = '#8fb4d8' } = {}) {
  const key = `facade:${seed}:${floors}:${cols}:${litRatio}:${tint}`
  return cached(key, () => {
    const W = 256, H = 512
    const c = makeCanvas(W, H)
    const ctx = c.getContext('2d')
    const rnd = seededRandom(hashSeed(seed) || 1)
    const tintC = new THREE.Color(tint)
    const cw = W / cols, ch = H / floors
    // 整面底色（窗框色，深灰蓝铝框）
    ctx.fillStyle = '#2b343d'
    ctx.fillRect(0, 0, W, H)
    for (let f = 0; f < floors; f++) {
      for (let col = 0; col < cols; col++) {
        const x = col * cw, y = f * ch
        const padX = Math.max(1.5, cw * 0.08), padY = Math.max(1.5, ch * 0.14)
        const gx = x + padX, gy = y + padY, gw = cw - padX * 2, gh = ch - padY * 2
        const lit = rnd() < litRatio
        if (lit) {
          // 亮灯窗：暖黄为主，少数冷白
          const warm = rnd() < 0.72
          const lg = ctx.createLinearGradient(gx, gy, gx, gy + gh)
          if (warm) {
            lg.addColorStop(0, '#ffd98a')
            lg.addColorStop(1, '#e8a84e')
          } else {
            lg.addColorStop(0, '#eaf2f8')
            lg.addColorStop(1, '#b9cfdd')
          }
          ctx.fillStyle = lg
          ctx.fillRect(gx, gy, gw, gh)
          // 窗内简化遮挡（窗帘/百叶暗带）
          if (rnd() < 0.4) {
            ctx.fillStyle = 'rgba(90,70,40,0.35)'
            ctx.fillRect(gx, gy, gw, gh * (0.25 + rnd() * 0.3))
          }
        } else {
          // 玻璃：蓝灰竖向渐变 + 顶部（低楼层行=y小处为建筑顶部方向）天空反光渐亮
          // 注意 v=0 是楼顶：行号 f 越小越靠近顶部，反光越强
          const skyBoost = 1 - f / floors
          const base = tintC.clone()
          const top = base.clone().lerp(new THREE.Color('#dceaf5'), 0.25 + skyBoost * 0.4)
          const bot = base.clone().multiplyScalar(0.55 + skyBoost * 0.15)
          const lg = ctx.createLinearGradient(gx, gy, gx, gy + gh)
          lg.addColorStop(0, `#${top.getHexString()}`)
          lg.addColorStop(1, `#${bot.getHexString()}`)
          ctx.fillStyle = lg
          ctx.fillRect(gx, gy, gw, gh)
          // 每格轻微明度差
          ctx.fillStyle = `rgba(0,0,0,${rnd() * 0.12})`
          ctx.fillRect(gx, gy, gw, gh)
        }
      }
    }
    // 楼层线（水平结构缝）
    ctx.fillStyle = 'rgba(20,26,32,0.55)'
    for (let f = 0; f <= floors; f++) ctx.fillRect(0, f * ch - 1, W, 2)
    // 竖向框梃
    ctx.fillStyle = 'rgba(20,26,32,0.4)'
    for (let col = 0; col <= cols; col++) ctx.fillRect(col * cw - 1, 0, 2, H)
    return finalize(c)
  })
}

// ---------- 6. 屋顶 ----------
// 512²，浅灰混凝土 + 女儿墙阴影边 + 少量设备方块色斑。repeat 平铺或单张铺满屋顶。
export function roofTexture() {
  return cached('roof', () => {
    const S = 512
    const c = makeCanvas(S, S)
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#9aa0a4'
    ctx.fillRect(0, 0, S, S)
    // 混凝土细噪
    const img = ctx.getImageData(0, 0, S, S)
    const d = img.data
    const rnd = seededRandom(6151)
    for (let i = 0; i < d.length; i += 4) {
      const n = (rnd() - 0.5) * 14
      d[i] += n; d[i + 1] += n; d[i + 2] += n
    }
    ctx.putImageData(img, 0, 0)
    // 女儿墙阴影边：四周一圈暗带
    ctx.strokeStyle = 'rgba(40,44,48,0.5)'
    ctx.lineWidth = 14
    ctx.strokeRect(7, 7, S - 14, S - 14)
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'
    ctx.lineWidth = 3
    ctx.strokeRect(15, 15, S - 30, S - 30)
    // 设备方块色斑（空调机组/水箱/机房）
    const rnd2 = seededRandom(7723)
    for (let k = 0; k < 9; k++) {
      const w = 18 + rnd2() * 46, h = 14 + rnd2() * 36
      const x = 30 + rnd2() * (S - 60 - w), y = 30 + rnd2() * (S - 60 - h)
      const shade = 120 + rnd2() * 60
      ctx.fillStyle = `rgb(${shade | 0},${(shade + 4) | 0},${(shade + 8) | 0})`
      ctx.fillRect(x, y, w, h)
      // 设备顶面亮一点 + 一侧阴影
      ctx.fillStyle = 'rgba(255,255,255,0.15)'
      ctx.fillRect(x, y, w, 3)
      ctx.fillStyle = 'rgba(0,0,0,0.22)'
      ctx.fillRect(x, y + h, w + 4, 4)
    }
    // 几条防水层分格缝
    ctx.strokeStyle = 'rgba(60,64,68,0.3)'
    ctx.lineWidth = 2
    for (let k = 1; k < 4; k++) {
      ctx.beginPath(); ctx.moveTo((S / 4) * k, 16); ctx.lineTo((S / 4) * k, S - 16); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(16, (S / 4) * k); ctx.lineTo(S - 16, (S / 4) * k); ctx.stroke()
    }
    return finalize(c)
  })
}

// ---------- 7. 中文招牌 ----------
// 横向文字牌：主文字居中大字 + 可选 sub 副标题小字在下。返回 CanvasTexture（含透明 padding 无，整牌铺满）。
// 用法：plane/box 表面 map。w/h 为像素尺寸（默认 256×64）。
export function signTexture(text, { w = 256, h = 64, bg = '#1a3a6b', fg = '#ffffff', font, sub } = {}) {
  const key = `sign:${text}:${w}:${h}:${bg}:${fg}:${font || ''}:${sub || ''}`
  return cached(key, () => {
    const c = makeCanvas(w, h)
    const ctx = c.getContext('2d')
    // 底板 + 细微竖向渐变（哑光金属/烤漆感）
    const g = ctx.createLinearGradient(0, 0, 0, h)
    const bgc = new THREE.Color(bg)
    g.addColorStop(0, `#${bgc.clone().multiplyScalar(1.12).getHexString()}`)
    g.addColorStop(1, `#${bgc.clone().multiplyScalar(0.86).getHexString()}`)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
    // 内描边细线（牌框感）
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'
    ctx.lineWidth = 2
    ctx.strokeRect(2, 2, w - 4, h - 4)
    // 主文字
    const mainSize = sub ? Math.floor(h * 0.5) : Math.floor(h * 0.58)
    ctx.fillStyle = fg
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = font || `bold ${mainSize}px "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif`
    // 超长文字收缩
    let fs = mainSize
    while (ctx.measureText(text).width > w * 0.86 && fs > 8) {
      fs -= 2
      ctx.font = font || `bold ${fs}px "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif`
    }
    ctx.fillText(text, w / 2, sub ? h * 0.36 : h * 0.52)
    if (sub) {
      ctx.font = `${Math.floor(h * 0.22)}px "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif`
      ctx.globalAlpha = 0.9
      ctx.fillText(sub, w / 2, h * 0.76)
      ctx.globalAlpha = 1
    }
    return finalize(c)
  })
}
