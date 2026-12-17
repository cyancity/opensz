// 山姆停车场原有的随机序列。逐像素铺底完成后，车位与车色继续用同一序列。
const STEP = 0x6d2b79f5
function sample(seed) {
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

function continueSequence(seed) {
  return () => {
    seed = (seed + STEP) | 0
    return sample(seed)
  }
}

export function paintParkingAsphalt(ctx, width, height) {
  // 旧底色为不透明 #33373c，直接写进一份 sRGB ImageData，避免 GPU 清底和同步读回。
  const image = ctx.createImageData(width, height)
  const data = image.data
  let seed = 9182
  for (let i = 0, end = data.length; i < end; i += 4) {
    seed = (seed + STEP) | 0
    const n = (sample(seed) - .5) * .14 * 255
    data[i] = 51 + n * .9
    data[i + 1] = 55 + n * .95
    data[i + 2] = 60 + n
    data[i + 3] = 255
  }
  ctx.putImageData(image, 0, 0)
  return continueSequence(seed)
}
