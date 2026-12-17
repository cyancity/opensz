import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { makeDistrict } from './roofCity/district.js'
import { quality } from '../perf/settings.js'

// Fixed parapet viewpoints keep the café, bridge and central plaza clear.
// Positive yaw turns toward +x from -z. Dragging pans the view under the pointer.
const views = [
  { eye: [9.48, 3.7, -15.59], yaw: .78, pitch: .374, fov: 63 },
  { eye: [-20.95, 4.3, -15.03], yaw: -1.02, pitch: .48, fov: 59 },
  { eye: [21.75, 3.92, 12.58], yaw: 1.04, pitch: .307, fov: 58 }
]
export const overlook = () => ({ spot: 0, yaw: 0, pitch: 0, zoom: 1 })
export function frameOverlook(camera, look, city, aspect) {
  const v = views[city.spot] || views[0]
  const clamp = T.MathUtils.clamp
  city.yaw = clamp(city.yaw, -.91, .91)
  city.pitch = clamp(city.pitch, -1.04, .84)
  // On narrow displays the bottom toolbar occupies more vertical space.
  // Re-centre on the road signs instead of cropping them at the right edge.
  const narrow = clamp((1.1 - aspect) * 1.65, 0, 1)
  const yaw = v.yaw + city.yaw + narrow * (city.spot === 2 ? .25 : .225)
  const pitch = clamp(v.pitch + city.pitch + narrow * (city.spot === 0 ? .142 : .065), -.62, 1.22)
  camera.position.set(...v.eye)
  look.set(Math.sin(yaw), -Math.tan(pitch), -Math.cos(yaw)).add(camera.position)
  return Math.min(83, v.fov * city.zoom * Math.max(1, Math.min(1.26, 1.1 / aspect)))
}

export function RoofCity() {
  const district = useMemo(() => makeDistrict(quality), [])
  useEffect(() => () => district.dispose(), [district])
  useFrame(({camera}, dt) => district.update(Math.min(dt, .15),camera))
  return <primitive object={district.group} dispose={null}/>
}
