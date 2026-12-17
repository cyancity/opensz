import {useEffect,useMemo,useRef} from 'react'
import {DoubleSide,DynamicDrawUsage} from 'three'
import {useFrame} from '@react-three/fiber'
import {drive} from '../../drive/store.js'
import {quality} from '../../perf/settings.js'
import {isPaused} from '../screen/pause.js'
import {makeRanges,uploadSegments} from './skidSegments.js'
import {streetFloorAt} from '../geo/streetFloor.js'
import {createTrailClock,makeTrails,oldest,PRINT_LIFE,sampleTrails,stepTrailClock,trailStatus} from './skidTrail.js'
import {makePlume,smokeFragment,smokeVertex,syncPlume} from './tyrePlume.js'

const rubberVertex=`
  attribute vec3 parameters;
  uniform float now;
  varying vec3 tyre;
  varying vec2 ground;
  void main(){
    float t=now-parameters.x;
    tyre=vec3(1.-smoothstep(${PRINT_LIFE-8}.,${PRINT_LIFE}.,t),parameters.yz);
    ground=position.xz;
    gl_Position=t>=${PRINT_LIFE}.?vec4(2.,2.,2.,1.):projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`
const rubberFragment=`
  varying vec3 tyre;
  varying vec2 ground;
  void main(){
    float side=abs(tyre.z);
    float edge=1.-smoothstep(.69,1.,side);
    float groove=smoothstep(.025,.066,abs(abs(side-.38)-.21));
    float grain=fract(52.982*fract(dot(floor(ground*150.),vec2(.06711,.00584))));
    float density=(.73+.16*groove+.11*grain)*(.16+.59*tyre.y);
    gl_FragColor=vec4(.041,.042,.053,tyre.x*edge*density);
  }
`
export default function SkidEffects(){
  const trail=useMemo(makeTrails,[]),clock=useMemo(createTrailClock,[])
  const rubber=useMemo(makeRanges,[]),cloud=useMemo(makePlume,[])
  const tracks=useRef(),smoke=useRef()
  const tyreTime=useMemo(()=>({now:{value:0}}),[])
  useEffect(()=>cloud.dispose,[cloud])
  useEffect(()=>{
    if(!import.meta.env.DEV)return
    const params=new URLSearchParams(location.search)
    if(!['localhost','127.0.0.1'].includes(location.hostname)||params.get('qa')!=='1'||
      !/^qa-[a-z0-9_-]+$/i.test(params.get('profile')||''))return
    window.__skidQA=()=>trailStatus(trail,clock.now)
    return ()=>{delete window.__skidQA}
  },[trail,clock])
  useFrame(({gl,scene},rawDt)=>{
    const t=tracks.current,p=smoke.current
    if(!t||!p||isPaused())return
    const now=stepTrailClock(clock,rawDt,false)
    sampleTrails(trail,drive.mode==='drive'?drive.vehicle:null,now,quality.effects,streetFloorAt,performance.now())
    t.visible=trail.pairs>0
    if(t.visible){
      t.material.uniforms.now.value=now
      t.geometry.setDrawRange(oldest(trail)*12,trail.pairs*12)
      if(trail.dirty>=0)uploadSegments(t.geometry.attributes,rubber,trail.dirty*8,trail.written*8)
    }
    syncPlume(p,cloud,trail,now,gl.domElement.height,quality.effects,scene,
      drive.mode==='drive'&&drive.carView==='seat'&&!drive.photoActive)
  })
  return <>
    <mesh ref={tracks} visible={false} frustumCulled={false} renderOrder={3}>
      <bufferGeometry>
        <bufferAttribute attach="index" args={[trail.index,1]}/>
        <bufferAttribute attach="attributes-position" args={[trail.positions,3]} usage={DynamicDrawUsage}/>
        <bufferAttribute attach="attributes-parameters" args={[trail.params,3]} usage={DynamicDrawUsage}/>
      </bufferGeometry>
      <shaderMaterial uniforms={tyreTime} transparent depthWrite={false} side={DoubleSide} forceSinglePass
        polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-4}
        vertexShader={rubberVertex} fragmentShader={rubberFragment}/>
    </mesh>
    <points ref={smoke} visible={false} frustumCulled={false} renderOrder={11}>
      <bufferGeometry>
        <bufferAttribute attach="index" args={[trail.cloudIndex,1]}/>
        <bufferAttribute attach="attributes-position" args={[trail.fog,3]} usage={DynamicDrawUsage}/>
        <bufferAttribute attach="attributes-parameters" args={[trail.mist,4]} usage={DynamicDrawUsage}/>
        <bufferAttribute attach="attributes-outflow" args={[trail.outflow,2,true]} usage={DynamicDrawUsage}/>
      </bufferGeometry>
      <shaderMaterial transparent depthWrite={false} uniforms={cloud.uniforms} vertexShader={smokeVertex}
        fragmentShader={smokeFragment}/>
    </points>
  </>
}
