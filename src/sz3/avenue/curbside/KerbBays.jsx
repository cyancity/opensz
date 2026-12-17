import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { bayAtlas } from './finish.js'
import { bayBatch } from './batch.js'

export function KerbBays() {
  const batch=useMemo(()=>bayBatch(bayAtlas()),[])
  useEffect(()=>batch.dispose,[batch])
  useFrame(({camera})=>batch.update(camera.position))
  return <primitive object={batch.mesh} />
}
