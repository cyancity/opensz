import {BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage,
  Mesh, MeshBasicMaterial, Sphere} from 'three'
import {U_PER_METER as U} from '../../geo/scale.js'
import {ROAD_Y} from '../../avenue/axis.js'
import {createPrediction, guideOpacity, predictRear, STEPS} from './prediction.js'

// Each stroke is a narrow bright line with a fading ink edge on both sides.
// The two paths and their scale marks share one depth-tested draw call.
const PROFILE = [-.047, -.034, -.022, .022, .034, .047]
const EDGE = new Color(0x103446)
const LINE = new Color(0x9eebff)
const MARK = new Color(0xe6faff)
const TICK = 5 // five 10 cm segments
const MAX_STROKES = 2 * (STEPS + Math.floor(STEPS/TICK))
const RADIUS = .047 * U
const ROW = PROFILE.length
const INDICES = (ROW - 1) * 6
const FADE = i => Math.min(1, i/1.5, (STEPS - i)/7)

// Keep the guide just above lane paint. Z testing remains enabled so that
// vehicles, kerbs, shrubs and the player's bumper can occlude the guide.
const surface = h => h + (h === ROAD_Y ? .0115 : .0075)
const discontinuous = (h, last) => !Number.isFinite(h) || Math.abs(h - last) > .06*U

function makeStrips() {
  const geometry = new BufferGeometry()
  const indices = new Uint16Array(MAX_STROKES * INDICES)
  let j = 0
  for (let segment = 0; segment < MAX_STROKES; segment++) {
    for (let k = 0; k < ROW - 1; k++) {
      const a = segment*2*ROW + k
      indices[j++] = a
      indices[j++] = a + ROW
      indices[j++] = a + 1
      indices[j++] = a + 1
      indices[j++] = a + ROW
      indices[j++] = a + ROW + 1
    }
  }
  const vertices = MAX_STROKES * 2*ROW
  geometry.setIndex(new BufferAttribute(indices, 1))
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices*3), 3).setUsage(DynamicDrawUsage))
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(vertices*4), 4).setUsage(DynamicDrawUsage))
  geometry.setDrawRange(0, 0)
  geometry.boundingSphere = new Sphere(undefined, 2)
  return geometry
}

function row(buffers, x, h, z, nx, nz, alpha, paint, grade=0) {
  const {position,color} = buffers
  for (let i = 0; i < ROW; i++) {
    const d = PROFILE[i] * U
    const core = i === 2 || i === 3
    const ink = core ? paint : EDGE
    const a = core ? .98 : i === 1 || i === 4 ? .77 : 0
    const k = buffers.cursor++
    position.setXYZ(k, x + nx*d, surface(h) + grade*d, z + nz*d)
    color.setXYZW(k, ink.r, ink.g, ink.b, a*alpha)
  }
}

function rail(b, t, floorAt, sweep) {
  let px = t.startX, pz = t.startZ, ph = floorAt(px,pz), pnx = 0, pnz = 0
  for (let i = 0; i <= STEPS; i++) {
    const x = t.x[i], z = t.z[i], h = floorAt(x,z)
    // Trim only where the real static sweep or sampled floor breaks the line.
    // This is a scale, not a clearance test of the vehicle body.
    if (discontinuous(h,ph) || sweep(px,pz,x,z,RADIUS) < 1) break
    const a = Math.max(0,i-1), c = Math.min(STEPS,i+1)
    const dx = t.x[c] - t.x[a], dz = t.z[c] - t.z[a]
    const len = Math.hypot(dx,dz)
    if (!(len > 1e-6)) break
    const nx = -dz/len, nz = dx/len
    if (i) {
      row(b, px,ph,pz,pnx,pnz,FADE(i-1), LINE)
      row(b, x,h,z,nx,nz,FADE(i), LINE)
      if (i % TICK === 0) {
        const d = -t.side * (i % (TICK*2) ? .135 : .22) * U
        const tx = x + d*nx, tz = z + d*nz, th = floorAt(tx,tz)
        if (!discontinuous(th,h) && sweep(x,z,tx,tz,RADIUS) >= 1) {
          // A transverse mark spans a short distance along the slope too.
          const grade = Math.max(-.15, Math.min(.15,(h-ph)/Math.hypot(x-px,z-pz))) * .78
          row(b, x,h,z,nz*.78,-nx*.78,FADE(i), MARK,grade)
          row(b, tx,th,tz,nz*.78,-nx*.78,FADE(i), MARK,grade)
        }
      }
    }
    px = x
    pz = z
    ph = h
    pnx = nx
    pnz = nz
  }
}

export function createReverseGuide(floorAt, sweep) {
  const path = createPrediction()
  const geometry = makeStrips()
  const material = new MeshBasicMaterial({
    vertexColors:true, transparent:true, depthTest:true, depthWrite:false,
    side:DoubleSide, toneMapped:false, fog:false,
    polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1,
  })
  material.forceSinglePass = true
  const mesh = new Mesh(geometry, material)
  mesh.name = 'reverse-wheel-guide'
  mesh.visible = false
  mesh.raycast = () => {}
  mesh.renderOrder = 5
  const b = {position:geometry.attributes.position, color:geometry.attributes.color, cursor:0}
  function update(drive) {
    mesh.visible = false
    const opacity = guideOpacity(drive)
    if (!opacity) return
    const v = drive.vehicle
    predictRear(path, v)
    b.cursor = 0
    rail(b, path.left, floorAt, sweep)
    rail(b, path.right, floorAt, sweep)
    geometry.setDrawRange(0, (b.cursor/(2*ROW))*INDICES)
    if (!b.cursor) return
    geometry.boundingSphere.center.set(v.x*U, v.groundY || 0, v.z*U)
    b.position.needsUpdate = b.color.needsUpdate = true
    material.opacity = opacity
    mesh.visible = true
  }
  function dispose() {
    mesh.visible = false
    geometry.dispose()
    material.dispose()
  }
  return {mesh, update, dispose}
}
