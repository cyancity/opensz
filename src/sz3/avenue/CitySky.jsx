import { useLayoutEffect, useMemo, useRef } from 'react'
import { BackSide, Color, Vector3 } from 'three'

// 以观察方向着色，保持日落、远处建筑和地平线的颜色一致。
export default function CitySky({sun,horizon,night}){
  const sky=useRef()
  const uniforms=useMemo(()=>({
    sunlight:{value:new Vector3()},haze:{value:new Color()},night:{value:0},
  }),[])
  uniforms.haze.value.copy(horizon)
  uniforms.sunlight.value.copy(sun)
  uniforms.night.value=night
  useLayoutEffect(()=>{sky.current.uniforms.night.value=night},[night])
  return <mesh renderOrder={8} frustumCulled={false}>
    <sphereGeometry args={[520,32,24]}/>
    <shaderMaterial ref={sky} side={BackSide} depthWrite={false} toneMapped={false} uniforms={uniforms}
      vertexShader={`varying vec3 skyDir;
      void main(){
        skyDir=position;
        vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=p.xyww;
      }`}
      fragmentShader={`varying vec3 skyDir;
      uniform vec3 sunlight,haze;
      uniform float night;
      float noiseAt(vec2 p){
        vec3 p3=fract(p.xyx*.1031);
        p3+=dot(p3,p3.yzx+33.33);
        return fract((p3.x+p3.y)*p3.z);
      }
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(noiseAt(i),noiseAt(i+vec2(1,0)),f.x),mix(noiseAt(i+vec2(0,1)),noiseAt(i+1.),f.x),f.y);
      }
      void main(){
        vec3 d=normalize(skyDir);
        float height=max(d.y,0.);
        float sun=max(dot(d,sunlight),0.);
        vec3 top=mix(vec3(.052,.235,.565),vec3(.004,.011,.043),night);
        vec3 sky=mix(haze,top,1.-exp(-height*4.2));
        vec2 uv=d.xz/(height+.08)*vec2(1.1,2.1);
        float clouds=noise(uv)*.52+noise(uv*2.2)*.26+noise(uv*4.7)*.14+noise(uv*9.8)*.08;
        sky=mix(sky,mix(vec3(.95,.976,1.),haze,.38),smoothstep(.49,.79,clouds)*smoothstep(.02,.23,height)*.77*(1.-night));
        sky+=vec3(1.,.7,.32)*(pow(sun,12.)*.28+pow(sun,100.)*.68+smoothstep(.99982,.99992,sun))*(1.-night);
        sky+=vec3(.41,.52,.68)*step(.9985,noiseAt(floor(d.xz/(height+.15)*250.)))*night*smoothstep(.1,.4,height);
        gl_FragColor=vec4(sky,1.);
        #include <colorspace_fragment>
      }`}/>
  </mesh>
}
