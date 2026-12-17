import {useEffect,useMemo} from 'react'
import {useFrame,useThree} from '@react-three/fiber'
import {DoubleSide,Group,Mesh,MeshStandardMaterial} from 'three'
import {quality} from '../../perf/settings.js'
import {ART} from '../../art/preset.js'
import {U_PER_METER as scale} from './scale.js'
import {streetGeometry} from './CoreStreets/geometry.js'
import {varyPaving} from './CoreStreets/pavingUv.js'
import {installDashCoverage} from './CoreStreets/dashCoverage.js'
import {signalLights} from './CoreStreets/signalLights.js'

import { STONE_REPEAT_M, surfaceTexture } from './surfaceTexture.js'

function build(caps){
  const group=new Group()
  group.name='福华三路 · 会展中心街道'
  const roads=surfaceTexture('asphalt'), stone=surfaceTexture('stone',6/STONE_REPEAT_M)
  // FutianRoads 的次干道路面使用 -1 的斜率偏移。保持相同斜率，按层分开
  // 深度单位，避免俯视和掠射角下旧路面盖过斑马线。
  const base={vertexColors:true,roughness:.88,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}
  const asphalt=new MeshStandardMaterial({...base,map:roads,roughness:.92})
  const baseline=import.meta.env.DEV&&new URLSearchParams(location.search).get('coreDashes')==='0'
  const filterDashes=installDashCoverage(asphalt,caps,ART?.material,!baseline)
  const geometries=streetGeometry({filterDashes})
  const walk=new MeshStandardMaterial({...base,map:stone})
  varyPaving(walk)
  const markings=new MeshStandardMaterial({...base,side:DoubleSide,polygonOffsetUnits:-4})
  let fine
  for(const [kind,g] of Object.entries(geometries)){
    const material=kind==='road'?asphalt:kind==='walk'?walk:markings
    const mesh=new Mesh(g,material)
    mesh.name=group.name+' · '+kind
    mesh.matrixAutoUpdate=false
    mesh.receiveShadow=true
    mesh.raycast=()=>{}
    if(kind==='detail') fine=mesh
    group.add(mesh)
  }
  const {lenses,update:signals}=signalLights()
  group.add(lenses)
  group.scale.setScalar(scale)
  return {group,fine,signals,dispose(){
    lenses.geometry.dispose();lenses.material.dispose();lenses.dispose()
    for(const g of Object.values(geometries)) g.dispose()
    for(const item of [roads,stone,asphalt,walk,markings]) item.dispose()
  }}
}

export function CoreStreets(){
  const caps=useThree(s=>s.gl.capabilities)
  const scene=useMemo(()=>build(caps),[caps])
  useEffect(()=>()=>scene.dispose(),[scene])
  useFrame(({camera,clock})=>{
    const x=camera.position.x, z=camera.position.z+54
    const d=x*x+z*z
    scene.group.visible=d<210**2
    scene.fine.visible=d<(quality.effects?95:58)**2
    if(scene.group.visible) scene.signals(clock.elapsedTime)
  })
  return <primitive object={scene.group} dispose={null}/>
}
