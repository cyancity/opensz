import * as T from 'three'

// One shared sRGB atlas. Rectangles are in canvas pixels (top left origin).
// The shader offsets the route and plate rectangles per vehicle.
export const ART = {
  plate: [0, 0, 256, 64], route: [256, 0, 768, 96],
  bus: [256, 192, 768, 160], taxi: [256, 352, 320, 96],
  roof: [576, 352, 192, 96], windshield: [768, 352, 256, 96],
  alloy: [256, 448, 256, 256], hub: [512, 448, 256, 256],
  leftDoor: [768, 448, 128, 512], rightDoor: [896, 448, 128, 512],
  window: [256, 704, 512, 256],
}

export function makeAtlas() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const c = canvas.getContext('2d')
  const fill = (color, x, y, w, h) => {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  const label = (text, color, size, cx, cy, max) => {
    c.fillStyle = color
    c.font = 'bold ' + size + 'px "Microsoft YaHei", "PingFang SC", sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(text, cx, cy, max)
  }
  const gradient = (...colors) => {
    const g = c.createLinearGradient(0, 0, 0, 1)
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
    return g
  }
  const shade = (x, y, w, h, ...colors) => {
    c.save()
    c.translate(x, y)
    c.scale(w, h)
    fill(gradient(...colors), 0, 0, 1, 1)
    c.restore()
  }
  fill('white', 0, 0, 1024, 1024)
  for (let i = 0; i < 16; i++) {
    const y = i * 64
    const suffix = String((31865 + i * 17171) % 100000).padStart(5, '0')
    if (i < 12) shade(0, y, 256, 64, '#f2fff1', '#54dc72')
    else fill('#2458bc', 0, y, 256, 64)
    c.strokeStyle = i < 12 ? '#15352a' : '#f6fbff'
    c.lineWidth = 2
    c.strokeRect(5, y + 5, 246, 54)
    label('粤B·' + (i < 12 ? 'D' : '') + suffix, c.strokeStyle, 42, 128, y + 34, 224)
  }
  for (let i = 0; i < 2; i++) {
    fill('#0f141a', 256, i * 96, 768, 96)
    label('深南快线    ' + (i ? '香蜜湖方向' : '市民中心方向'), '#ffb137', 68, 640, i * 96 + 51, 710)
  }
  // White route ribbon and two sweeping curves below the bus windows.
  fill('#f4fbfc', 256, 192, 768, 160)
  for (const [j, color] of ['#56ceaa', '#0487a6'].entries()) {
    c.fillStyle = color
    c.beginPath()
    c.moveTo(256, 334 + 10 * j)
    c.bezierCurveTo(530, 354, 770, 212 + 25 * j, 1024, 205 + 35 * j)
    c.lineTo(1024, 352)
    c.lineTo(256, 352)
    c.fill()
  }
  label('深圳公交', '#135578', 48, 414, 242, 270)
  label('SHENZHEN BUS', '#4085a0', 20, 414, 286, 245)
  fill('#eefbfc', 256, 352, 320, 96)
  label('深圳出租', '#006b91', 52, 416, 403, 275)
  fill('#052f36', 576, 352, 192, 96)
  label('的士', '#5af6b7', 66, 672, 403, 166)
  // Radial wheel decals spin in the vertex shader. The tyre is actual geometry.
  const disk = (r, color) => {
    c.fillStyle = color
    c.beginPath()
    c.arc(0, 0, r, 0, Math.PI * 2)
    c.fill()
  }
  for (let i = 0; i < 2; i++) {
    c.save()
    c.translate(384 + i * 256, 576)
    fill('#161b22', -128, -128, 256, 256)
    disk(119, '#d4dbe5')
    disk(112, '#4b5360')
    disk(105, i ? '#abb5be' : '#181c24')
    disk(81, i ? '#d6ddeb' : '#434b52')
    disk(74, i ? '#7c8793' : '#383e46')
    for (let j = 0; j < 10; j++) {
      c.rotate(Math.PI / 5)
      if (i) {
        c.save()
        c.translate(0, -91)
        disk(10, '#202731')
        c.translate(0, 34)
        disk(7, '#f4f7ff')
        c.restore()
      } else {
        fill('#8793a3', -12, -116, 20, 98)
        fill('#dde7ef', -3, -116, 11, 98)
      }
    }
    disk(i ? 41 : 31, '#d7e0e7')
    disk(i ? 36 : 25, '#344155')
    disk(12, '#97a7b9')
    c.restore()
  }
  fill('#131c25', ...ART.leftDoor)
  fill('#131c25', ...ART.rightDoor)
  for (let i = 0; i < 2; i++) {
    const x = 781 + 122 * i
    shade(x, 464, 106, 431, '#5b8497', '#183047', '#112334')
    fill('#788999', x, 636, 106, 4)
    fill('#df9d32', x + (i ? 14 : 86), 648, 6, 204)
    fill('#d7b14c', x, 880, 106, 4)
  }
  shade(...ART.window, '#31546b', '#547387', '#192e40', '#132132')
  for (let i = 0; i < 3; i++) {
    const x = 341 + i * 170
    fill('#cd983573', x, 704, 4, 256)
    fill('#e9f1f59c', x - 51, 717, 103, 5)
    c.save()
    c.translate(x - 18, 883 + i % 2 * 14)
    disk(21, '#132332bf')
    c.scale(1, 1.7)
    c.translate(0, 44)
    disk(37, '#102436')
    c.restore()
  }
  // Retain a white swatch for untextured geometry along the bottom.
  fill('#ffffff', 256, 960, 768, 64)
  c.save()
  c.translate(768, 352)
  shade(0, 0, 256, 96, '#305066', '#638398', '#293f51', '#172533')
  fill('#0c1f30ba', 0, 0, 256, 11)
  fill('#0b1823cf', 0, 81, 256, 15)
  for (const x of [59, 197]) {
    c.fillStyle = '#18293985'
    c.beginPath()
    c.roundRect(x - 19, 46, 38, 36, 11)
    c.fill()
    c.beginPath()
    c.roundRect(x - 33, 71, 66, 22, 9)
    c.fill()
  }
  fill('#172533', 125, 9, 7, 13)
  fill('#172533', 111, 20, 35, 8)
  c.restore()

  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
