import {useMemo,useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import {DynamicDrawUsage,Vector2} from 'three'
import {drive} from '../../drive/store.js'
import {METERS_PER_U} from '../geo/scale.js'
import {Y} from '../geo/surfaceLevels.js'
import {heightM,makeWall,reachM,wallOpacity,writeWall} from './drivingWall.js'

const vertexShader=`
  uniform vec2 carM;
  varying vec2 offsetM;
  varying vec2 gridM;
  varying float depthM;
  void main(){
    const float scale=${METERS_PER_U.toFixed(1)};
    vec4 eye=modelViewMatrix*vec4(position,1.);
    depthM=-eye.z*scale;
    offsetM=position.xz*scale-carM;
    // 世界坐标锁定分格，裁切端点移动时格线不随车滑动。
    gridM=vec2(position.x+position.z,position.y-${Y.ground})*scale;
    gl_Position=projectionMatrix*eye;
  }
`
const fragmentShader=`
  uniform float strength;
  varying vec2 offsetM;
  varying vec2 gridM;
  varying float depthM;
  void main(){
    vec2 cell=vec2(gridM.x/2.4,(gridM.y-.22)/.42);
    vec2 width=max(fwidth(cell),vec2(.0001));
    vec2 dist=abs(fract(cell+.5)-.5);
    // 细线近看限宽，掠视时滤掉挤在同一像素里的分格。
    vec2 line=(1.-smoothstep(vec2(0.),width,dist))*
              (1.-smoothstep(vec2(.28),vec2(.8),width));
    float fade=1.-smoothstep(7.,${reachM.toFixed(1)},length(offsetM));
    fade*=smoothstep(1.6,4.8,depthM);
    fade*=1.-smoothstep(.38,${heightM},gridM.y);
    float alpha=strength*fade*(.09+.91*max(line.x,line.y));
    gl_FragColor=vec4(.31,.89,1.,alpha);
    #include <colorspace_fragment>
  }
`

export default function DrivingBoundary(){
  const mesh=useRef()
  const wall=useMemo(makeWall,[])
  const uniforms=useMemo(()=>({carM:{value:new Vector2()},strength:{value:0}}),[])
  useFrame(({scene})=>{
    const m=mesh.current
    if(!m)return
    const count=writeWall(wall.positions,drive)
    m.visible=count>0
    if(!count)return
    m.geometry.setDrawRange(0,count)
    m.geometry.attributes.position.needsUpdate=true
    const u=m.material.uniforms
    u.carM.value.set(drive.vehicle.x,drive.vehicle.z)
    u.strength.value=wallOpacity(drive,scene.fog?.color.g??.5)
  })
  return <mesh ref={mesh} visible={false} frustumCulled={false}>
    <bufferGeometry>
      <bufferAttribute attach="index" args={[wall.indices,1]}/>
      <bufferAttribute attach="attributes-position" args={[wall.positions,3]} usage={DynamicDrawUsage}/>
    </bufferGeometry>
    <shaderMaterial uniforms={uniforms} vertexShader={vertexShader} fragmentShader={fragmentShader}
      transparent depthWrite={false} toneMapped={false}/>
  </mesh>
}
