import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { CanvasTexture, SRGBColorSpace } from 'three'
import { quality } from '../../perf/settings.js'
import { drawSheet } from './RoadDetails/atlas.js'
import { makeRoadDetails } from './RoadDetails/batch.js'

function build() {
  const sheet=drawSheet(document.createElement('canvas'),document.createElement('canvas'))
  const texture=new CanvasTexture(sheet)
  texture.anisotropy=4
  texture.colorSpace=SRGBColorSpace
  return makeRoadDetails(texture)
}

export function RoadDetails() {
  const details=useMemo(build,[])
  useEffect(()=>details.dispose,[details])
  useFrame(({camera})=>details.update(camera.position,quality))
  return <primitive object={details.group} dispose={null}/>
}
