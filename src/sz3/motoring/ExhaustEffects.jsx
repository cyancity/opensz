import {useMemo, useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import {drive} from '../../drive/store.js'
import {createExhaust, sampleExhaust} from './exhaust.js'
import {flame, bindTips, createJetBuffers, updateJet, vertex, fragment} from './exhaustJet.js'

export default function ExhaustEffects() {
  const root = useRef(), jet = useRef(), light = useRef()
  const state = useMemo(createExhaust, [])
  const buffers = useMemo(createJetBuffers, [])
  useFrame(({gl,clock}) => {
    const v = drive.mode === 'drive' ? drive.vehicle : null
    const inside = v?.kind === 'moto' ? drive.motoFirstPerson : drive.carView === 'seat'
    const old = state.tips
    const visible = sampleExhaust(state, v, inside)
    jet.current.visible = visible
    // Keep the light in the scene, including when dismounted. Changing the
    // light count on a pop would recompile lit materials across the city.
    light.current.intensity = state.flash*flame.intensity
    if (!visible) return
    if (old !== state.tips) {
      bindTips(jet.current.geometry, state.tips)
      light.current.position.set(state.lightX, state.lightY, state.lightZ)
    }
    // Copy the current pose, including suspension, bridge height and scale.
    // Staying outside the vehicle prevents static batching of the effect.
    const g = v.group, fx = root.current
    fx.position.copy(g.position)
    fx.quaternion.copy(g.quaternion)
    fx.scale.copy(g.scale)
    const u = jet.current.material.uniforms
    u.pixels.value = .5*gl.domElement.height*g.scale.x
    updateJet(jet.current.geometry, u, state, clock.elapsedTime)
  })
  return <group ref={root} name="exhaust">
    <pointLight ref={light} color={flame.light} intensity={0} distance={.22} decay={2}/>
    <points ref={jet} visible={false} frustumCulled={false} renderOrder={10}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[buffers.positions,3]}/>
        <bufferAttribute attach="attributes-nozzle" args={[buffers.nozzles,2]}/>
      </bufferGeometry>
      <shaderMaterial transparent depthWrite={false} toneMapped={false}
        uniforms={buffers.uniforms} vertexShader={vertex} fragmentShader={fragment}/>
    </points>
  </group>
}
