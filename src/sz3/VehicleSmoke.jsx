import {useMemo,useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import {DynamicDrawUsage} from 'three'
import {drive} from '../drive/store.js'
import {quality} from '../perf/settings.js'
import {makePuffs,fillPuffs,syncPuffs} from './vehicleSmokeData.js'

const vertexShader=`
  attribute vec2 parameters;
  varying vec2 vData;
  uniform float screen;
  void main() {
    vData=parameters;
    vec4 mv=modelViewMatrix*vec4(position,1.);
    gl_Position=projectionMatrix*mv;
    float scale=screen*projectionMatrix[1][1]/max(.23,-2.*mv.z);
    float diameter=.105+parameters.y*.022+parameters.x*.305;
    gl_PointSize=clamp(diameter*scale,2.,188.);
    if(parameters.y<0.)gl_PointSize=clamp(.013*scale,2.,8.);
    if(parameters.y< -1.5)gl_PointSize=clamp(.16*scale,17.,68.);
  }
`
const fragmentShader=`
  varying vec2 vData;
  void main(){
    vec2 uv=gl_PointCoord-.5;
    float age=vData.x, mode=vData.y, r=length(uv);
    if(mode< -1.5){
      float progress=(atan(uv.x,-uv.y+.000001)+3.14159265)/6.2831853;
      float track=1.-smoothstep(.046,.067,abs(r-.356));
      float edge=1.-smoothstep(.43,.48,r);
      vec3 color=mix(vec3(.04,.085,.12),mix(vec3(.39,.45,.5),
        vec3(.49,1.,.83),step(progress,age)),track);
      // Small plus in the centre of the ring identifies a repair.
      float crosshair=(1.-smoothstep(.028,.054,min(abs(uv.x),abs(uv.y))))*(1.-smoothstep(.14,.17,r));
      gl_FragColor=vec4(mix(color,vec3(.83,.99,.99),crosshair),edge*.96);
    }else if(mode<0.){
      gl_FragColor=vec4(1.,.54+.4*(1.-age),.13,(1.-smoothstep(.06,.47,r))*(1.-age));
    }else{
      float wave=sin(uv.y*17.+age*8.)*sin(uv.x*13.-age*4.);
      float soft=1.-smoothstep(.13,.485,r+.03*wave);
      float fade=smoothstep(0.,.09,age)*(1.-smoothstep(.65,1.,age));
      vec3 grey=mix(vec3(.55,.58,.61),vec3(.95,.97,.99),age);
      vec3 black=mix(vec3(.06,.071,.085),vec3(.27,.28,.30),age);
      vec3 smoke=mode<1.5?grey:black*(mode>2.5?.68:1.);
      gl_FragColor=vec4(smoke*(1.+.09*wave),(.57+.07*mode)*soft*fade);
    }
  }
`

export default function VehicleSmoke(){
  const ref=useRef()
  // Six trial vehicles, one owned vehicle and one optional mod in the current scene.
  const data=useMemo(()=>makePuffs(16),[])
  const uniforms=useMemo(()=>({screen:{value:0}}),[])
  useFrame(({clock,gl})=>{
    const points=ref.current
    if(!points)return
    const count=fillPuffs(data,drive.vehicles,quality.effects,clock.elapsedTime,performance.now())
    syncPuffs(points,count,gl.domElement.height)
  })
  return <points ref={ref} frustumCulled={false} visible={false} renderOrder={12}>
    <bufferGeometry>
      <bufferAttribute attach="attributes-position" args={[data.positions,3]} usage={DynamicDrawUsage}/>
      <bufferAttribute attach="attributes-parameters" args={[data.params,2]} usage={DynamicDrawUsage}/>
    </bufferGeometry>
    <shaderMaterial transparent depthWrite={false} uniforms={uniforms} vertexShader={vertexShader}
      fragmentShader={fragmentShader}/>
  </points>
}
