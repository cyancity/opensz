import {useEffect,useMemo,useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import {DynamicDrawUsage} from 'three'
import {clearImpactParticles,fillImpactParticles,impactParticles} from './impact.js'

const vertexShader=`
  attribute vec3 motion;
  attribute vec3 parameters;
  uniform float screen;
  varying vec3 vData;
  varying vec2 vAxis;
  void main(){
    vec4 positionVS=modelViewMatrix*vec4(position,1.);
    gl_Position=projectionMatrix*positionVS;
    vData=parameters;
    float age=parameters.x,seed=parameters.z;
    bool leaf=parameters.y>.5;
    float size=leaf?.045+seed*.024:.061+seed*.062;
    float scale=screen*projectionMatrix[1][1]/max(.24,-2.*positionVS.z);
    gl_PointSize=clamp(size*scale,leaf?5.:7.,leaf?38.:55.);
    if(leaf){
      float spin=seed*6.283185+(seed-.5)*24.*age;
      vAxis=vec2(cos(spin),sin(spin));
    }else{
      // Project the world-space tangent so the streak still points along
      // its trajectory when the driver has the camera turned sideways.
      vec3 velocityVS=mat3(modelViewMatrix)*motion;
      vec2 tangent=velocityVS.xy-positionVS.xy*velocityVS.z/min(-.12,positionVS.z);
      tangent.y=-tangent.y;
      vAxis=dot(tangent,tangent)<.00001?vec2(0.,1.):normalize(tangent);
    }
  }
`
const fragmentShader=`
  varying vec3 vData;
  varying vec2 vAxis;
  void main(){
    vec2 p=gl_PointCoord*2.-1.;
    float along=dot(p,vAxis);
    float crosswise=dot(p,vec2(-vAxis.y,vAxis.x));
    float age=vData.x,seed=vData.z;
    float fade=1.-smoothstep(.58,1.,age);
    if(vData.y>.5){
      float tilt=.3+.7*abs(cos(14.*age+seed*6.283185));
      float width=.57*tilt*(1.-pow(abs(along),1.62));
      float d=abs(crosswise-.095*(1.-along*along));
      float edge=(1.-smoothstep(width-.048,width+.06,d))*(1.-smoothstep(.85,.99,abs(along)));
      vec3 color=mix(vec3(.21,.49,.19),vec3(.89,.8,.25),seed);
      float vein=1.-smoothstep(.01,.052,d);
      color*=.68+.32*tilt;
      color+=vec3(.18,.16,.06)*vein;
      gl_FragColor=vec4(color,edge*fade);
    }else{
      float head=smoothstep(-1.,.39,along)*(1.-smoothstep(.61,.98,along));
      float core=(1.-smoothstep(.005,.14,abs(crosswise)))*head;
      float halo=(1.-smoothstep(.03,.38,abs(crosswise)))*head;
      vec3 amber=mix(vec3(1.,.48,.1),vec3(1.,.22,.025),age);
      gl_FragColor=vec4(mix(amber,vec3(1.,.99,.8),core),min(1.,core+.65*halo)*fade);
    }
  }
`

export default function ImpactParticles(){
  const ref=useRef()
  const uniforms=useMemo(()=>({screen:{value:0}}),[])
  const {positions,motion,params}=impactParticles
  useEffect(()=>clearImpactParticles,[])
  useFrame(({gl})=>{
    const points=ref.current
    if(!points)return
    const count=fillImpactParticles(performance.now())
    points.visible=count>0
    if(!count)return
    points.material.uniforms.screen.value=gl.domElement.height
    const g=points.geometry
    g.setDrawRange(0,count)
    g.attributes.position.needsUpdate=true
    g.attributes.motion.needsUpdate=true
    g.attributes.parameters.needsUpdate=true
  })
  return <points ref={ref} visible={false} frustumCulled={false} renderOrder={13}>
    <bufferGeometry>
      <bufferAttribute attach="attributes-position" args={[positions,3]} usage={DynamicDrawUsage}/>
      <bufferAttribute attach="attributes-motion" args={[motion,3]} usage={DynamicDrawUsage}/>
      <bufferAttribute attach="attributes-parameters" args={[params,3]} usage={DynamicDrawUsage}/>
    </bufferGeometry>
    <shaderMaterial transparent depthWrite={false} vertexShader={vertexShader}
      fragmentShader={fragmentShader} uniforms={uniforms}/>
  </points>
}
