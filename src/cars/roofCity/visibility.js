import * as T from 'three'

// The garage camera is in roof coordinates, while all street geometry lives in
// the rotated block at y = -24. Keep one local-space frustum for all batches.
const shellDistance = [108, 132, 164, Infinity]
const detailDistance = [54, 83, 129, Infinity]
const treeDistance = [64, 93, 142, Infinity]
const trafficDistance = [78, 119, 165, Infinity]
const carDetail = [35, 57, 94, Infinity]
const pedestrianDistance = [49, 77, 119, Infinity]
const square = n => n*n
const level = n => n === 0 || n === 1 || n === 2 ? n : 3

// The CPU array is sized for every actor in the district. The GPU only
// needs the tightly packed portion being drawn this frame.
export function uploadPrefix(attribute,count) {
  // An invisible street batch may already have an upload queued. Keep its
  // longest dirty prefix until WebGL consumes the range on the next draw.
  const queued = attribute.updateRanges[0], size = count*attribute.itemSize
  if (queued) queued.count=Math.max(queued.count,size)
  else attribute.addUpdateRange(0,size)
  attribute.needsUpdate=true
}

export class DistrictView {
  constructor(matrix, settings={}) {
    this.local = matrix.clone().invert()
    this.world = matrix
    this.frustum = new T.Frustum()
    this.clip = new T.Matrix4()
    this.eye = new T.Vector3()
    this.last = new T.Vector3(Infinity,0,0)
    this.rotation = new T.Quaternion()
    this.static = []
    this.textures = []
    this.active = false
    this.configure(settings)
  }

  configure(settings) {
    this.distance = level(settings.distance)
    this.traffic = level(settings.traffic)
    this.effects = level(settings.effects)
    this.visibleRange = square(trafficDistance[this.traffic])
    this.walkRange = square(pedestrianDistance[this.traffic])
    this.fullRange = square(carDetail[this.traffic])
    for (let i=0;i<this.textures.length;i++) this.textures[i]()
  }

  // Rebuild the two large maps only when the distance preset actually
  // changes. The previous GPU allocation is released before the next upload.
  texture(material, generate) {
    let level=-1
    const assign=()=>{
      if (level===this.distance) return
      level=this.distance
      material.map?.dispose()
      material.map=generate(level)
    }
    this.textures.push(assign)
    assign()
  }

  update(camera, settings) {
    const changed = this.distance !== level(settings.distance) ||
      this.traffic !== level(settings.traffic) || this.effects !== level(settings.effects)
    if (changed) this.configure(settings)
    if (!camera) return false
    this.eye.copy(camera.position).applyMatrix4(this.local)
    const m = camera.projectionMatrix.elements
    this.fullRange = square(carDetail[this.traffic] * T.MathUtils.clamp(m[5]/1.73, 1, 2.5))
    // A 3 m guard band is larger than the maximum motion between refreshes,
    // including rotation at the far edge of the diorama. Parked cameras do
    // not rewrite static instance buffers or their colours every frame.
    if (!changed && this.last.distanceToSquared(camera.position)<.16 &&
      Math.abs(this.rotation.dot(camera.quaternion))>.999996 && this.fx===m[0] && this.fy===m[5] &&
      this.depth===m[10] && this.near===m[14]) return false
    this.last.copy(camera.position)
    this.rotation.copy(camera.quaternion)
    this.fx=m[0];this.fy=m[5];this.depth=m[10];this.near=m[14]
    camera.updateMatrixWorld()
    this.clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(this.world)
    this.frustum.setFromProjectionMatrix(this.clip)
    this.active = true
    for (let i=0;i<this.static.length;i++) this.static[i](this)
    return true
  }

  distanceSq(x,y,z) {
    const dx=x-this.eye.x, dy=y-this.eye.y, dz=z-this.eye.z
    return dx*dx+dy*dy+dz*dz
  }

  intersects(x,y,z,radius) {
    if (!this.active) return true
    const planes=this.frustum.planes
    const limit=-radius-3
    for(let i=0;i<6;i++) {
      const p=planes[i], n=p.normal
      if (n.x*x+n.y*y+n.z*z+p.constant<limit) return false
    }
    return true
  }

  visible({x,y,z,radius,range}) {
    if (!this.intersects(x,y,z,radius)) return false
    // Tower shells and windows share an identical bound. Only trim, AC
    // equipment and balconies disappear before the building itself.
    if (this.distance===3 || !range) return true
    const max = range[this.distance] + radius
    return this.distanceSq(x,y,z) <= max*max
  }

  parcel(x,z,w,d,h,fine=false) {
    return {x,y:h*.5,z,radius:Math.hypot(w*.5+1,h*.5+3.2,d*.5+1),
      range:fine ? detailDistance : shellDistance}
  }

  // Repack visible instances into the same draw call. Keep immutable source
  // arrays so reversing a pan or a quality change always restores everything.
  instances(mesh, parcels) {
    const matrices=mesh.instanceMatrix, colors=mesh.instanceColor
    const matrixSource=matrices.array.slice(), colorSource=colors.array.slice()
    const slots = new Uint32Array(mesh.count)
    const bounds = [], m = new T.Matrix4(), sphere = new T.Sphere()
    const geo=mesh.geometry
    if (!geo.boundingSphere) geo.computeBoundingSphere()
    const foliage = geo.name==='palm' || geo.name==='banyan' || geo.name==='foliage'
    for(let i=0;i<mesh.count;i++) {
      slots[i]=i
      if (parcels[i]) {
        bounds.push(parcels[i])
      } else {
        mesh.getMatrixAt(i,m)
        sphere.copy(geo.boundingSphere).applyMatrix4(m)
        const {x,y,z}=sphere.center
        bounds.push({x,y,z,radius:sphere.radius,range:foliage ? treeDistance : null})
      }
    }
    matrices.setUsage(T.DynamicDrawUsage)
    colors.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled=false
    this.static.push(view => {
      let count=0, changed=false
      for(let i=0;i<bounds.length;i++) {
        if (!view.visible(bounds[i])) continue
        if (slots[count]!==i) {
          for(let j=0;j<16;j++) matrices.array[count*16+j]=matrixSource[i*16+j]
          for(let j=0;j<3;j++) colors.array[count*3+j]=colorSource[i*3+j]
          slots[count]=i
          changed=true
        }
        count++
      }
      mesh.visible=(mesh.count=count)>0
      if (changed) {
        uploadPrefix(matrices,count)
        uploadPrefix(colors,count)
      }
    })
  }

  elements(mesh, bounds, stride=6) {
    const g=mesh.geometry, index=g.index, original=index.array.slice()
    index.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled=false
    this.static.push(view=>{
      let count=0, changed=false
      for(let i=0;i<bounds.length;i++) {
        if (!view.visible(bounds[i])) continue
        if (mesh.isPoints && view.effects===2) {
          const {x,y,z}=bounds[i]
          if (view.distanceSq(x,y,z)>120*120) continue
        }
        if (index.array[count]!==original[i*stride]) {
          for(let j=0;j<stride;j++) index.array[count+j]=original[i*stride+j]
          changed=true
        }
        count+=stride
      }
      g.setDrawRange(0,count)
      mesh.visible=count>0 && (!mesh.isPoints || view.effects>=2)
      if (changed) uploadPrefix(index,count)
    })
  }
}
