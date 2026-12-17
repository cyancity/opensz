import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { DoubleSide, DynamicDrawUsage } from 'three'
import { rainSites } from './sites.js'
import { makeField, tickField, syncBatch } from './field.js'
import { poolVertex, poolFragment, dropVertex, dropFragment } from './shaders.js'

const quad=[-1,-1,0, 1,-1,0, 1,1,0, -1,1,0]
const ground=new Float32Array(quad)
const drops=new Float32Array([...quad,-1,-1,1, 1,-1,1, 1,1,1, -1,1,1])
const plane=new Uint16Array([0,2,1,0,3,2])
const ribbons=new Uint16Array([...plane,4,6,5,4,7,6])
const ignore=()=>null

function Batch({node,field,air=false}) {
  const uniforms=useMemo(()=>({
    uTime:{value:0},uNight:{value:0},uRange:{value:1},
    uGain:{value:0},uMotion:{value:0},uHeight:{value:720},
  }),[])
  return <mesh ref={node} visible={false} frustumCulled={false} raycast={ignore}
    renderOrder={air ? 4 : 2}>
    <instancedBufferGeometry>
      <bufferAttribute attach="index" args={[air ? ribbons : plane,1]}/>
      <bufferAttribute attach="attributes-position" args={[air ? drops : ground,3]}/>
      <instancedBufferAttribute attach="attributes-aOrigin" args={[field.origin,4]} usage={DynamicDrawUsage}/>
      <instancedBufferAttribute attach="attributes-aShape" args={[field.shape,4]} usage={DynamicDrawUsage}/>
      <instancedBufferAttribute attach="attributes-aFlow" args={[field.flow,4]} usage={DynamicDrawUsage}/>
    </instancedBufferGeometry>
    <shaderMaterial uniforms={uniforms} transparent depthWrite={false} depthTest
      side={DoubleSide} forceSinglePass toneMapped={false}
      polygonOffset={!air} polygonOffsetUnits={-1}
      vertexShader={air ? dropVertex : poolVertex}
      fragmentShader={air ? dropFragment : poolFragment}/>
  </mesh>
}

// 天气开关反复切换时复用静态落点，时钟与上传缓冲仍按实例隔离。
let sites
function Field(props) {
  const pools=useRef(),air=useRef()
  const field=useMemo(()=>makeField(sites ??= rainSites()),[])
  const media=useMemo(()=>globalThis.matchMedia?.('(prefers-reduced-motion: reduce)'),[])
  useFrame(({camera,size},dt)=>{
    const count=tickField(field,props,camera.position,dt,media?.matches,globalThis.document?.hidden)
    syncBatch(pools.current,field,count,false)
    syncBatch(air.current,field,count,true,size.height)
  })
  return <>
    <Batch node={pools} field={field}/>
    <Batch node={air} field={field} air/>
  </>
}

// 仅挂在街景世界根下。intensity、night 为 0..1，night 也可传 Three uniform。
// quality.effects 0 关 / 1 静态 / 2 滴水 / 3 加风雨丝，maxDistance 单位 u。
// paused 冻结，reducedMotion 叠加系统偏好，inVehicle 隐藏空中层。
export function AfterRain(props) {
  return Number.isFinite(props.intensity) && props.intensity>0 ? <Field {...props}/> : null
}

export default AfterRain
