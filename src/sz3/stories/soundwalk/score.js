// RMS of the three CC0 edits already in public/audio/field. Each character
// is round(35 * rms / maxRms) for a 100 ms window in base 36 (mono 32 kHz).
// Computed offline from decoded PCM. The same envelope works without sound.
const clips = {
  road: ['ba89aa9aacbaaa9999aa9acefhkhhgghkjnkkfgfefabbdfegijljkliihfeedcddhhigffjszzwnkigghfdcbcba9abbbdfiffeecab887876787989abdgkkkjigeddbbccccc7', .09062],
  'car-pass': ['233476666779adeghhijlpuzvtmda8655454545554444444433232110', .15289],
  birds: ['26606hlab25ewd58tfjd4adaf45huzxgc3ym9e1048oa8112n73k5jea46wed11id6026b7155hhiiwkfjdad6710jfg543qj912mb100', .05977],
}
export const lengths = { road: 13.65, 'car-pass': 5.69, birds: 10.50 }
export const endings = Object.freeze({
  rest: { title: '等一等', story: '车开走了。原来前面那棵树，一直有鸟在唱。' },
  echo: { title: '让车先走', story: '把一声啁啾带上车。下一站，也许有人会听见。' },
})

export function cutGuide(tick) {
  if (tick < 24) return '车还没经过，往右留一段'
  if (tick < 31) return '尾音还响，再往右一点'
  if (tick > 44) return '给下一声腾点空，往左挪'
  return ''
}
export function mixGuide(birds) {
  if (birds < 36) return '车声有点近，给鸟鸣多一点位置'
  if (birds > 66) return '街声快听不见了，往左调一点'
  return ''
}

// Times here are seconds. No waiting on random traffic or daytime-only calls.
// A gap is real silence within the mix. The live street is left untouched.
export function score({ stage, street, tree, cut, balance, ending }) {
  const layers = []
  const put = (key, start, length, offset, volume, fade) => {
    if (volume>0) layers.push({ key, start, end: start + length, offset, volume, fade })
  }
  const roadOffset = street ? 5.16 : .08
  const songOffset = tree ? 4.17 : .23
  const road = (at, duration, gain) => put('road', at, duration, roadOffset, gain, .30)
  const car = (at, duration, gain) => put('car-pass', at, duration, 0, gain, .16)
  const bird = (at, duration, gain) => put('birds', at, duration, songOffset, gain, .23)
  const fromRoad = street ? .61 : .41
  const nearTree = tree ? .85 : .77
  let duration
  if (stage === 'street') {
    duration = 5.6
    road(0, duration, .45)
    car(.15, 5.45, fromRoad)
  } else if (stage === 'shelter') {
    duration = 5.6
    road(0, duration, .21)
    bird(.26, 5.34, nearTree)
  } else if (stage === 'cut') {
    duration = 5.6
    road(0, cut / 10, .36)
    car(0, cut / 10, fromRoad)
  } else {
    const portion = balance / 100
    const low = .62 * (1 - portion)
    const high = nearTree * (.32 + .85 * portion)
    if (stage === 'mix') {
      duration = 6.4
      road(0, duration, low)
      car(.24, cut / 10, fromRoad * (1 - portion))
      bird(.85, 5.55, high)
    } else {
      duration = 12
      const quiet = ending !== 'echo'
      const streetStart = quiet ? 0 : 6.65
      const birdStart = quiet ? 6.65 : 0
      road(streetStart, 5.35, low)
      car(streetStart + .36, cut / 10, fromRoad * (.94 - portion * .4))
      bird(birdStart, 5.35, high)
      road(birdStart, 5.35, low * .27)
    }
  }
  return { duration, layers }
}

function envelope(layer, t) {
  if (t < layer.start || t >= layer.end) return 0
  const [samples, peak] = clips[layer.key]
  const bin = Math.floor((layer.offset + t - layer.start) * 10)
  const ramp = Math.min(1, (t - layer.start) / layer.fade, (layer.end - t) / layer.fade)
  return parseInt(samples[bin] || '0', 36) / 35 * peak * ramp * layer.volume
}

export function waveform(plan) {
  const count = Math.round(plan.duration * 10)
  return Array.from({ length: count }, (_, i) => {
    const t = (i + .5) / 10
    let city = 0, tree = 0
    for (const item of plan.layers) {
      const value = envelope(item, t)
      if (item.key === 'birds') tree += value
      else city += value
    }
    return { city, tree }
  })
}

export function caption(plan, t) {
  let birds = false, road = false, moving = ''
  for (const item of plan.layers) {
    if (t < item.start || t >= item.end) continue
    if (item.key === 'birds') birds = true
    if (item.key === 'road') road = true
    if (item.key === 'car-pass') {
      const time = t - item.start
      if (time > 3.1) continue
      moving = time < 1.95 ? '车声渐近' : time < 2.68 ? '从身边驶过' : '车声远去'
    }
  }
  if (moving) return birds ? moving + ' · 树上有鸟鸣' : moving
  return birds ? '鸟声从树梢传来' : road ? '远处的车流' : '空出一拍'
}
