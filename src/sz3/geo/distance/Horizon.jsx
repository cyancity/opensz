import { useLayoutEffect, useMemo } from 'react'
import osm from '../../../sz/futian-osm.json' with { type: 'json' }
import poi from '../../../sz/futian-poi.json' with { type: 'json' }
import { distanceUnits, quality } from '../../../perf/settings.js'
import { createHorizonGeometry, horizonRows } from './horizonGeometry.js'
import { createHorizonMaterial, updateHorizonUniforms } from './horizonMaterial.js'

// Mount in world space next to FutianScene. Use the active render camera,
// including fixed inspection shots applied inside CityRenderer's render pass.
export default function Horizon({ night }) {
  const batch = useMemo(() => createHorizonGeometry(horizonRows(osm.buildings, poi.buildings)), [])
  const material = useMemo(createHorizonMaterial, [])
  useLayoutEffect(() => () => {
    batch.geometry.dispose()
    material.dispose()
  }, [batch, material])

  function prepare(renderer, scene, camera) {
    const tier = quality.distance
    const u = material.uniforms
    const e = camera.matrixWorld.elements
    updateHorizonUniforms(u, camera, scene.fog, night.value, distanceUnits[tier])
    batch.select(e[12], e[14], tier, u.bands.value.x)
  }

  return <mesh name="Horizon" geometry={batch.geometry} material={material}
    renderOrder={9} frustumCulled={false} onBeforeRender={prepare} dispose={null}/>
}
