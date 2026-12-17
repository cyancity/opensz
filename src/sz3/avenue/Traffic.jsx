import { useEffect, useLayoutEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { useStreetPrograms } from '../../perf/useStreetPrograms.js'
import { facadeUniforms } from '../../FutianScene'
import { drive } from '../../drive/store.js'
import { sz, getState } from '../store.js'
import { hitPlayer, motion } from '../contact.js'
import { getPedestrians } from '../avatar/crowdMotion.js'
import { trafficNetwork } from './trafficNetwork.js'
import { advanceTraffic, bindTraffic } from './mobileCollision.js'
import { createFleetRenderer } from './fleetRenderer.js'

export function AvenueTraffic() {
  const flow = useMemo(trafficNetwork, [])
  const renderer = useMemo(() => createFleetRenderer(flow, facadeUniforms.uNight), [flow])
  useLayoutEffect(() => bindTraffic(flow), [flow])
  useEffect(() => renderer.dispose, [renderer])
  useStreetPrograms(renderer.group)
  useFrame(({ clock, camera }, dt) => {
    const {x,z}=camera.position
    const vehicle=drive.mode==='drive'?drive.vehicle:null
    if(clock.elapsedTime>=flow.nextSample) {
      flow.nextSample=clock.elapsedTime+.15
      flow.people=getPedestrians().filter(p=>flow.routes.some(({flow:{road}})=>
        p.z>=road.zMin && p.z<=road.zMax && road.crossingAt(p.x,p.z)!==null))
    }
    const {panel,route}=getState()
    // The passenger stays off the road while sharing the driver's view.
    const pedestrian=panel==='scenic'?null:sz.pos
    for(const c of flow.routes){
      const r=c.flow.road
      c.elapsed+=dt
      // 最远可见距离 80u。镜头和角色均在范围之外才降频，近处仍逐帧扫掠。
      const far=x<r.west-84 || x>r.east+84 || z<r.zMin-84 || z>r.zMax+84
      const playerZ=vehicle?vehicle.z*.2:sz.pos[1]
      if(far && (playerZ<r.zMin-5 || playerZ>r.zMax+5) && c.elapsed<.19) continue
      c.flow.observe?.(camera,clock.elapsedTime)
      advanceTraffic(c.flow,c.contacts,clock.elapsedTime,c.elapsed,pedestrian,vehicle,
        drive.vehicles,hitPlayer,motion.height,route,flow.people)
      c.elapsed=0
    }
    renderer.draw(camera)
  })
  return <primitive object={renderer.group} />
}

export default AvenueTraffic
