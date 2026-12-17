// One optional drawing-buffer resize for an already scheduled camera frame.
// null means leave the buffer alone. A plan never grants permission to read it.
const positive = n => Number.isFinite(n) && n > 0

export function planPhotoFrame({
  kind, format, width, height, dpr, deviceMemory, pipeline,
  maxSide = 3072, pressure = false, msaa = false,
} = {}) {
  if (kind !== 'photo' || pressure || !['lite', 'off'].includes(pipeline)) return null
  if (format !== 'square' && format !== 'full') return null
  if (![width, height, dpr, maxSide].every(positive)) return null
  if (width * dpr < 1 || height * dpr < 1 || (format === 'square' && width > height)) return null

  // Budget the entire B+C input, including rows discarded by the square crop.
  // Unknown memory uses the small tier. Avoid stacking a large boost with MSAA.
  const gb = positive(deviceMemory) ? deviceMemory : 2
  if (gb <= 1) return null
  const tier = msaa ? 0 : gb >= 8 ? 2 : gb >= 4 ? 1 : 0
  const budget = [600_000, 1_250_000, 2_100_000][tier]
  const long = Math.max(width, height)
  const target = format === 'square' ? [512, 750, 960][tier] / width : 1280 / long
  const next = Math.min(target, 3, Math.min(3072, maxSide) / long,
    Math.sqrt(budget / (width * height)))
  // Skip marginal gains and never resize a larger live surface down.
  if (next < dpr * 1.125) return null
  const w = Math.floor(width * next), h = Math.floor(height * next)
  if (w <= Math.floor(width * dpr) || h <= Math.floor(height * dpr) || w * h > budget) return null
  return {dpr: next, width: w, height: h}
}

// Changing canvas.width after drawing can present a blank frame. Restore
// before the *next* drawing pass, and yield to an intervening DPR change.
export function raisePhotoFrame(gl,options){
  if(gl.xr?.isPresenting||gl.getRenderTarget()!==null||gl.getContext().isContextLost())return
  const base=gl.getPixelRatio()
  const plan=planPhotoFrame({...options,dpr:base,maxSide:gl.capabilities.maxTextureSize})
  if(!plan)return
  gl.setPixelRatio(plan.dpr)
  let pending=true
  return ()=>{
    if(!pending)return
    pending=false
    if(gl.getPixelRatio()===plan.dpr&&!gl.getContext().isContextLost())gl.setPixelRatio(base)
  }
}
