import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import streetUrl from './expo-street.glb?url'

// The three baked meshes use
// metres. Keep the GLTF cache intact if the user changes maps and returns.
export function ExpoRidge({ night }) {
  const { scene } = useGLTF(streetUrl)
  const { group, glass, lamps } = useMemo(() => {
    const group = scene.clone(true)
    const glass = group.getObjectByName('RidgeGlass')
    const lamps = group.getObjectByName('RidgeLamps')
    glass.material = glass.material.clone()
    lamps.material = lamps.material.clone()
    group.traverse(node => {
      if (!node.isMesh) return
      node.castShadow = node.name === 'RidgeShell'
      node.receiveShadow = true
      node.updateMatrix()
      node.matrixAutoUpdate = false
    })
    return { group, glass: glass.material, lamps: lamps.material }
  }, [scene])
  useEffect(() => () => {
    glass.dispose()
    lamps.dispose()
  }, [glass, lamps])
  useFrame(() => {
    const amount = night?.value ?? 0
    glass.emissiveIntensity = 0.08 + amount * 1.16
    lamps.emissiveIntensity = 0.06 + amount * 1.65
  })
  return <primitive object={group} scale={0.2} dispose={null} />
}
