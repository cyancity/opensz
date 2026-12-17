// Vehicle builds street models in metres, +Z forward. Match the rear fascia
// curvature in vehicleKit.face and the black bore depth in models/gpt.
function outlets(rear, bow, depth, y, radius, ...xs) {
  return xs.map(x => ({x, y, z: rear - depth + bow*x*x, radius}))
}
const pipes = {
  // No separate pipe mesh on the hatch. Tuck one under the lower valance.
  'city-hatch': outlets(-2, .14, .02, .152, .041, -.48),
  'gpt-992-gt3': outlets(-2.276, .185, .062, .216, .0413, -.075, .075),
  'gpt-m4-f82': outlets(-2.302, .111, .063, .183, .03969, -.371, -.259, .259, .371),
  'gpt-964-rs': outlets(-2.116, .202, .063, .201, .04212, -.508),
  'gpt-emira': outlets(-2.2, .17, .063, .22, .05022, -.486, .486),
  'gpt-aventador-svj': outlets(-2.4, .15, .063, .599, .05022, -.166, .166),
  // Two hexagonal surrounds, two cylindrical outlets inside each.
  'gpt-revuelto': outlets(-2.42, .16, .074, .559, .041, -.236, -.128, .128, .236),
}
const muffler = [{x:.15, y:.343, z:-.898, radius:.048}]

export function exhaustTips(v) {
  if (!v?.spec || v.spec.electric) return null
  if (v.kind === 'moto') return muffler // Vehicle uses buildMoto for every bike.
  // spec.id resolves street duplicates and workshop paint variants.
  return pipes[v.spec.id] ?? null
}

export function createExhaust() {
  return {
    tips:null, flash:0, vapour:0, elapsed:0, phase:0, serial:0,
    lightX:0, lightY:0, lightZ:0,
  }
}

// The renderer runs after Vehicle.update. Use its exact engine instance and
// Web Audio clock so a missed frame, restart or seat change can't replay a pop.
export function sampleExhaust(out, v, inside) {
  out.flash = out.vapour = out.elapsed = out.phase = out.serial = 0
  if (inside || !v?.driving || v.paused || !v.group?.visible ||
      !(v.condition > 0) || !(v.engineRpm > 0)) return false
  const tips = exhaustTips(v)
  if (!tips) return false

  const sound = v._snd
  const event = sound?._coastFx?.backfire
  if (event?.duration > 0 && sound.ctx?.state === 'running') {
    const now = sound.ctx.currentTime
    if (now >= event.at && now < event.at + event.duration) {
      out.elapsed = now - event.at
      out.phase = out.elapsed / event.duration
      out.serial = event.serial || 0
      out.flash = (1 - out.phase*out.phase) * (.91 + .09*Math.cos(out.elapsed*139))
    }
  }
  if (!out.flash) {
    // Use the same start-up envelope as the clutch and engine audio.
    const cold = v.coldStart || 0
    const idle = v.throttle < .12 && (v.engineRpm < v.spec.idle*1.25 || cold > 0)
    out.vapour = ((idle ? .16 : 0) + .19*cold) / (1 + .24*Math.abs(v.speed))
    if (out.vapour < .025) return false
  }
  if (out.tips !== tips) {
    out.tips = tips
    out.lightX = (tips[0].x + tips[tips.length-1].x)*.5
    out.lightY = tips[0].y
    out.lightZ = tips[0].z - .18
  }
  return true
}
