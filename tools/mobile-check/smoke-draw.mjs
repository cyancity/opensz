import assert from 'node:assert/strict'

// Serialized by addInitScript. Observe only two draws per checkpoint to keep
// synchronous GL reads out of normal frames. VehicleSmoke uses non-indexed
// POINTS with a vec2 parameters attribute and a float screen uniform.
export function installDrawReader(win = window) {
  const proto = win.WebGL2RenderingContext?.prototype
  if (!proto || win.__mobileDraw) return
  const original = proto.drawArrays
  let pending = false
  const samples = []
  win.__mobileDraw = {
    begin() { samples.length = 0; pending = true },
    read() { return samples.slice() },
  }
  proto.drawArrays = function (mode, first, count) {
    const result = original.apply(this, arguments)
    if (!pending || mode !== this.POINTS || count <= 0 || !this.canvas.isConnected) return result
    const program = this.getParameter(this.CURRENT_PROGRAM)
    if (!program) return result
    const params = this.getAttribLocation(program, 'parameters')
    // ImpactParticles also has "screen" and "parameters", but binds three
    // components per point. Only accept the smoke buffer's two-component VAO.
    if (params < 0 || this.getVertexAttrib(params, this.VERTEX_ATTRIB_ARRAY_SIZE) !== 2) return result
    const location = this.getUniformLocation(program, 'screen')
    if (location === null) return result
    samples.push({
      screen: this.getUniform(program, location),
      bufferHeight: this.drawingBufferHeight,
      count,
    })
    if (samples.length === 2) pending = false
    return result
  }
}

export function checkDraw({ state, probe, draws }, id, level, parked = false) {
  assert.equal(state.driving, !parked)
  if (!parked) assert.equal(state.wear, 100 - level)
  assert.equal(probe.tier, 0)
  assert.equal(probe.effects, 0)
  const v = probe.vehicle
  assert.equal(v.id, id, 'trial car changed')
  assert.equal(v.condition, level)
  const [mode, min] = { 50: ['grey', 10], 30: ['black', 20], 0: ['dense', 30] }[level]
  assert.equal(v.smoke, mode)
  assert.ok(Number.isInteger(v.particles) && v.particles >= min, 'missing smoke particles')
  assert.ok(v.opacity >= .45 && v.opacity <= 1, 'smoke alpha')
  if (parked) assert.ok(v.ring > 0 && v.ring < 1, 'missing repair ring')
  assert.equal(draws?.length, 2, 'missing fresh WebGL smoke draws')
  for (const { count, screen, bufferHeight } of draws) {
    assert.ok(count >= v.particles, 'short WebGL point batch')
    assert.ok(Number.isInteger(bufferHeight) && bufferHeight > 0, 'invalid drawing buffer')
    assert.equal(screen, bufferHeight, 'VehicleSmoke GPU screen uniform')
  }
  return { level, parked, mode, particles: v.particles, ...draws[1] }
}

export async function captureSmoke(page, id, level, parked = false) {
  // Arm after reaching each target. Never accept a cached healthy/previous
  // frame, including the last driving frame immediately before leaving.
  await page.evaluate(() => window.__mobileDraw.begin())
  await page.waitForFunction(() => window.__mobileDraw.read().length === 2, null, { polling: 100 })
  const evidence = await page.evaluate(() => ({
    state: window.__cityQA.read(),
    probe: window.__cityQA.p0.read(),
    draws: window.__mobileDraw.read(),
  }))
  return checkDraw(evidence, id, level, parked)
}
