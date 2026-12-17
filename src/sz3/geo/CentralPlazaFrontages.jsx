import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { Group, Mesh } from 'three'
import osm from '../../sz/futian-osm.json' with { type: 'json' }
import poi from '../../sz/futian-poi.json' with { type: 'json' }
import { quality, distanceUnits } from '../../perf/settings.js'
import { U_PER_METER as S } from './scale.js'
import { resolveLandmarkHeights } from './landmarkHeights.js'
import { buildPlazaBatches } from './centralPlazaModel.js'
import { makeLabelAtlas, plazaMaterials } from './plazaGeometry.js'

const trimDistance = [14,26,44,66]

// Core massing and ground collisions stay in the city layer. The 3 landmarks
// have independent frustum bounds, sharing one material and one label sheet.
export function CentralPlazaFrontages({ night }) {
  const { group, atlas, body, signs } = useMemo(() => {
    const rows = resolveLandmarkHeights(osm.buildings, poi.buildings)
    const atlas = makeLabelAtlas()
    const { body, signs } = plazaMaterials(night ?? { value: 0 }, atlas)
    const group = new Group()
    group.scale.setScalar(S)
    for (const b of buildPlazaBatches(rows, osm.roads)) {
      const mesh = new Mesh(b.geometry, b.labels ? signs : body)
      mesh.name = b.name
      mesh.userData.trim = !!b.detail
      mesh.matrixAutoUpdate = false
      mesh.receiveShadow = !b.labels && !b.detail
      group.add(mesh)
    }
    return { group, atlas, body, signs }
  }, [night])
  useEffect(() => () => {
    group.children.forEach(mesh => mesh.geometry.dispose())
    body.dispose()
    signs.dispose()
    atlas.dispose()
  }, [group, atlas, body, signs])
  useFrame(({ camera }) => {
    const reach = distanceUnits[quality.distance]
    for (const mesh of group.children) {
      const { center, radius } = mesh.geometry.boundingSphere
      const d = mesh.userData.trim ? trimDistance[quality.effects] : reach
      const dx = camera.position.x - center.x*S, dz = camera.position.z - center.z*S
      const dy = camera.position.y - center.y*S
      mesh.visible = dx*dx+dy*dy+dz*dz < (d + radius*S)**2
    }
  })
  return <primitive object={group} dispose={null} />
}
