import * as T from 'three'
import { extent, streetTexture, roadStencils } from './streets.js'
import { staticProps, unlit } from './shapes.js'
import { buildings, mallShell, wayfinding } from './architecture.js'
import { streetscape } from './streetscape.js'
import { createTraffic } from './traffic.js'
import { DistrictView } from './visibility.js'

export function makeDistrict(settings={}) {
  const group = new T.Group()
  group.name = '印力中心 · 农林路与侨香路'
  group.position.y = -24
  group.rotation.y = -.08
  group.updateMatrix()
  const view = new DistrictView(group.matrix,settings)
  const ground = new T.PlaneGeometry(extent * 2, extent * 2).rotateX(-Math.PI / 2)
  const pavement = unlit()
  view.texture(pavement,streetTexture)
  group.add(new T.Mesh(ground,pavement))
  const props = staticProps(group,view), atlas = wayfinding(group,view)
  const bulbs = []
  mallShell(props, atlas.sign)
  buildings(group, props, atlas.sign,view)
  props.flush()
  const street = new T.Group(), details = staticProps(street,view)
  street.add(roadStencils())
  group.add(street)
  streetscape(details, atlas.sign, bulbs)
  details.flush()
  atlas.flush()
  const traffic = createTraffic(street, bulbs,view)
  function update(dt, camera) {
    view.update(camera,settings)
    // Inside the car or behind the centre of the slab, only the skyline
    // is visible. Do not submit thousands of hidden trees and vehicles.
    if (camera) {
      const eye=camera.position
      const edge = Math.min(22 - Math.abs(eye.x), 16 - Math.abs(eye.z))
      street.visible = edge < Math.max(1, eye.y * 4)
    }
    if (street.visible) traffic(dt)
  }
  group.traverse(o => {
    o.updateMatrix()
    o.matrixAutoUpdate = false
    // Shading is baked into the vertex colours. No normal or tangent
    // buffers are needed by this block's unlit materials.
    if (o.geometry && o.material?.isMeshBasicMaterial) {
      o.geometry.deleteAttribute('normal')
      if (!o.material.map) o.geometry.deleteAttribute('uv')
    }
  })
  function dispose() {
    const materials = new Set(), geometries = new Set()
    group.traverse(o => {
      if (o.isInstancedMesh) o.dispose()
      if (o.geometry) geometries.add(o.geometry)
      if (o.material) materials.add(o.material)
    })
    for (const g of geometries) g.dispose()
    for (const m of materials) {
      m.map?.dispose()
      m.dispose()
    }
  }
  return { group, update, dispose }
}
