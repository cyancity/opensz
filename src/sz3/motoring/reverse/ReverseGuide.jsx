import {useEffect, useMemo} from 'react'
import {useFrame} from '@react-three/fiber'
import {drive} from '../../../drive/store.js'
import {streetFloorAt} from '../../geo/streetFloor.js'
import {sweepAt} from '../../collision/world.js'
import {createReverseGuide} from './mesh.js'

export default function ReverseGuide() {
  const guide = useMemo(() => createReverseGuide(streetFloorAt, sweepAt), [])
  useEffect(() => guide.dispose, [guide])
  useFrame(() => guide.update(drive))
  return <primitive object={guide.mesh} dispose={null}/>
}
