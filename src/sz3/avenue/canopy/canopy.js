import * as T from 'three'
import { banyanGeometry } from './banyan.js'

// Match the trunk batches in perf/streetVisibility. Units here are 5 m.
const viewRange = [54,85,133,212]
const levels = ['far','middle','near']
const spec = [
  { middle:0, near:0, midCount:0, nearCount:0 },
  { middle:0, near:0, midCount:0, nearCount:0 },
  { middle:22, near:6, midCount:48, nearCount:8 },
  { middle:34, near:10, midCount:96, nearCount:16 },
]

// Preserve both placements, including the independent Avenue trunk height.
// Small variations in spread and leaf colour are keyed to position, never list order.
function placements(street, avenue, pavingY) {
  const data = []
  const transform = new T.Object3D()
  const light = new T.Color('#699950'), dark = new T.Color('#497747')
  function add(x,y,z,yaw,w,h,d,c) {
    const spread = Math.sin(x*37.21+z*17.73)
    transform.position.set(x,y,z)
    transform.rotation.set(0,yaw,0)
    transform.scale.set(w*(1+.069*spread),h,d*(1-.057*spread))
    transform.updateMatrix()
    // Tint around white to retain the shared vertex palette, including wood.
    c.setRGB(.71+2*c.r,.72+.96*c.g,.67+3.8*c.b)
    data.push({ x,y,z, matrix:transform.matrix.clone(), tint:c, lod:0, distance:0 })
  }
  for (const { x,z,s,ry,tint } of street) {
    add(x,pavingY+1.12*s,z,ry,s,s,s,dark.clone().lerp(light,tint))
  }
  for (const { x,z,k,yaw,palm,color } of avenue) {
    if (!palm) add(x,1.61,z,yaw,1.25*k,1.38*k,1.29*k,new T.Color(color))
  }
  return data
}

function makeBatch(level, geometry, capacity) {
  const material = new T.MeshLambertMaterial({ vertexColors:true })
  const mesh = new T.InstancedMesh(geometry,material,capacity)
  mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(capacity*3),3)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.instanceColor.setUsage(T.DynamicDrawUsage)
  mesh.name = 'Banyan/' + level
  mesh.matrixAutoUpdate = mesh.frustumCulled = false
  mesh.castShadow = mesh.receiveShadow = true
  mesh.raycast = () => {}
  mesh.count = 0
  return mesh
}

function upload(attribute, count) {
  attribute.clearUpdateRanges()
  attribute.addUpdateRange(0,count*attribute.itemSize)
  attribute.needsUpdate = true
}

// Supply either layout or both. No filterByView on this group: it already
// compacts visible trees into mutually exclusive instance prefixes.
export function createCanopy({ street=[], avenue=[], pavingY } = {}) {
  if (street.length && !Number.isFinite(pavingY)) throw new TypeError('street requires Y.paving')
  const group = new T.Group()
  const trees = placements(street,avenue,pavingY)
  const batches = [null,null,null]
  // Geometry.dispose releases renderer buffers. Keep the compact CPU arrays
  // for the next turn of the camera, scoped to the lifetime of this group.
  const shapes = []
  const capacities = [trees.length,spec[3].midCount,spec[3].nearCount]
  const visible = [], close = []
  let lastX, lastY, lastZ, lastYaw, lastFov, lastRange, lastTier

  function release(index) {
    const mesh = batches[index]
    if (!mesh) return
    group.remove(mesh)
    mesh.dispose()
    mesh.geometry.dispose()
    mesh.material.dispose()
    batches[index] = null
  }

  function update(camera, { tier=0, distance=tier } = {}) {
    const range = viewRange[distance] ?? viewRange[0]
    const budget = spec[tier] ?? spec[0]
    const {x,y,z} = camera.position, q = camera.quaternion
    const yaw = Math.atan2(-2*(q.x*q.z+q.w*q.y),2*(q.x*q.x+q.y*q.y)-1)
    const halfFov = Math.atan(Math.tan(camera.fov*Math.PI/360)*camera.aspect)
    if (lastRange===range && lastTier===tier && lastFov===halfFov &&
        (lastX-x)**2+(lastZ-z)**2<2.25 && Math.abs(lastYaw-yaw)<.095 &&
        (!budget.middle || Math.abs(lastY-y)<1)) return
    lastX=x; lastY=y; lastZ=z; lastYaw=yaw
    lastFov=halfFov; lastRange=range; lastTier=tier
    const fx = Math.sin(yaw), fz = Math.cos(yaw), cone = Math.cos(halfFov+.25)
    visible.length = close.length = 0
    for (const t of trees) {
      const dx=t.x-x, dz=t.z-z, d2=dx*dx+dz*dz
      if (d2>range*range || (d2>625 && dx*fx+dz*fz<Math.sqrt(d2)*cone-12)) {
        t.lod = 0
        continue
      }
      visible.push(t)
      if (!budget.middle) {
        t.lod = 0
        continue
      }
      const outer = budget.middle + (t.lod ? 1.5 : 0)
      // Same shadow buffer as the trunk. Keep a two-unit margin at the
      // sides of the view before falling back to the cheapest silhouette.
      const depth = dx*fx+dz*fz
      t.distance = d2+(t.y-y)**2
      if (t.distance<outer*outer && depth>=Math.sqrt(d2)*cone-2) close.push(t)
      else t.lod = 0
    }
    // Only sort the short list. Prefer existing close detail at a tie.
    close.sort((a,b)=>(a.distance-a.lod)-(b.distance-b.lod))
    let near=0, middle=0
    for (const t of close) {
      const inner = budget.near + (t.lod===2 ? 1 : 0)
      if (t.distance<inner*inner && near<budget.nearCount) {
        t.lod=2
        near++
      } else if (middle<budget.midCount) {
        t.lod=1
        middle++
      } else t.lod=0
    }
    for (const mesh of batches) if (mesh) mesh.count=0
    for (const t of visible) {
      const i = t.lod
      if (!batches[i]) {
        const capacity = Math.min(trees.length,capacities[i])
        shapes[i] ??= banyanGeometry(levels[i])
        batches[i] = makeBatch(levels[i],shapes[i],capacity)
        group.add(batches[i])
      }
      const mesh = batches[i]
      mesh.setMatrixAt(mesh.count,t.matrix)
      mesh.setColorAt(mesh.count,t.tint)
      mesh.count++
    }
    for (let i=0; i<batches.length; i++) {
      const mesh = batches[i]
      if (!mesh) continue
      if (!mesh.count) release(i)
      else {
        upload(mesh.instanceMatrix,mesh.count)
        upload(mesh.instanceColor,mesh.count)
      }
    }
  }

  function dispose() {
    for (let i=0; i<batches.length; i++) release(i)
    shapes.length = 0
    lastRange = undefined // safe on a React development cleanup/remount
  }
  return { group, update, dispose }
}
