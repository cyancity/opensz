import { useLayoutEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Vector3 } from 'three'
import osm from '../../sz/futian-osm.json' with { type:'json' }
import poi from '../../sz/futian-poi.json' with { type:'json' }
import { distanceUnits, quality } from '../../perf/settings.js'
import { inspectionViews } from '../../perf/fixedViews.js'
import { U_PER_METER as S } from './scale.js'
import { resolveLandmarkHeights } from './landmarkHeights.js'
import { exchangeBatches, updateExchangeVisibility } from './exchangeGeometry.js'

export function ExchangeFrontage() {
  const model=useMemo(()=>{
    const group=new Group(), eye=new Vector3()
    group.scale.setScalar(S)
    const body=new MeshStandardMaterial({vertexColors:true,roughness:0.42,metalness:0.33})
    const lights=new MeshBasicMaterial({vertexColors:true,toneMapped:false})
    const rows=resolveLandmarkHeights(osm.buildings,poi.buildings)
    for(const piece of exchangeBatches(rows)) {
      const mesh=new Mesh(piece.geometry,piece.lit?lights:body)
      mesh.name=piece.name
      mesh.userData.detail=piece.detail
      mesh.userData.cell=piece.cell
      mesh.matrixAutoUpdate=false
      mesh.visible=false
      mesh.receiveShadow=!piece.detail && !piece.lit
      group.add(mesh)
    }
    // CityRenderer applies the inspection override after the player has
    // updated its camera. Read the same eye for the distance check.
    const params=new URLSearchParams(location.search)
    const fixed=params.get('perf')==='1' ? inspectionViews[params.get('lookshot')] : null
    return {group,eye,fixed,body,lights,tiles:null,nextCheck:0}
  },[])
  useLayoutEffect(()=>()=>{
    for(const m of model.group.children) m.geometry.dispose()
    model.body.dispose()
    model.lights.dispose()
  },[model])
  useFrame(({camera,clock,gl})=>{
    const {group,eye,fixed}=model
    if(fixed?.pos) eye.fromArray(fixed.pos)
    else eye.copy(camera.position)
    eye.multiplyScalar(1/S)
    // The city stream owns the wall meshes. During a slow tile load keep
    // the corresponding fins hidden. Static city fallback has no tile root.
    if(!model.tiles?.parent && clock.elapsedTime>=model.nextCheck) {
      model.tiles=group.parent?.children.find(child=>child.children[0]?.name.startsWith('City '))
      model.nextCheck=clock.elapsedTime+0.4
    }
    // A 10 cm seam should converge to the plain panel as it falls below
    // half a pixel. Use the actual drawing buffer, including adaptive DPR.
    const fov=fixed?.fov??camera.fov
    const trimRange=0.1*gl.domElement.height*camera.zoom/Math.tan(fov*Math.PI/360)
    updateExchangeVisibility(group.children,eye,distanceUnits[quality.distance]/S,
      quality.effects,model.tiles?.children,trimRange)
  },0.65)
  return <primitive object={model.group} dispose={null} />
}
