// 在 Canvas 内应用美术变体：环境反射、材质处理、固定时段、后期链。
import {useEffect,useMemo} from 'react'
import * as THREE from 'three'
import {useFrame,useThree} from '@react-three/fiber'
import {ART,artLite,keyAt,mix} from './preset.js'
import {makePipeline} from './pipeline.js'
import {artFx} from './fx.js'
import {set,getState} from '../sz3/store.js'

export const artRuntime={render:null}
// 快进时钟：切时段时清零，避免从旧位置跳回
export const artClock={ff:null}
const envs={day:null,night:null,pipe:null}
const cTmp=new THREE.Color()

function envScene(env){
  const s=new THREE.Scene()
  const sunDir=new THREE.Vector3(.55,.32,.28).normalize()
  const mat=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{
    top:{value:new THREE.Color(env.top)},horizon:{value:new THREE.Color(env.horizon)},ground:{value:new THREE.Color(env.ground)},
    sun:{value:new THREE.Color(env.sun)},sunDir:{value:sunDir},sunPower:{value:env.sunPower}},
    vertexShader:`varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 d;uniform vec3 top,horizon,ground,sun,sunDir;uniform float sunPower;
      void main(){vec3 n=normalize(d);float y=n.y;
        vec3 c=y>0.?mix(horizon,top,pow(y,.55)):mix(horizon,ground,pow(-y,.35));
        c+=sun*(pow(max(dot(n,sunDir),0.),220.)*sunPower+pow(max(dot(n,sunDir),0.),8.)*.25*sunPower/9.);
        gl_FragColor=vec4(c,1.);}`})
  s.add(new THREE.Mesh(new THREE.SphereGeometry(50,48,24),mat))
  if(env.neon){
    // 夜景：地平线一圈霓虹招牌、路灯和亮窗，湿地面靠它们出倒影
    const colors=['#ff3fb4','#33e6ff','#ffb347','#7b5cff','#ff5a5a','#3dffb0']
    for(let i=0;i<46;i++){
      const a=i/46*Math.PI*2+Math.sin(i*7.1)*.06
      const w=1.5+((i*37)%5),h=.6+((i*53)%7)*.5
      const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(colors[i%colors.length]).multiplyScalar(1.5+(i%3)*.6),side:THREE.DoubleSide}))
      const r=40,y=1+((i*29)%11)*.9
      m.position.set(Math.cos(a)*r,y,Math.sin(a)*r);m.lookAt(0,y,0);s.add(m)
    }
    for(let i=0;i<70;i++){
      const a=i/70*Math.PI*2
      const m=new THREE.Mesh(new THREE.PlaneGeometry(.35,.35),new THREE.MeshBasicMaterial({color:new THREE.Color('#ffd9a0').multiplyScalar(2.6),side:THREE.DoubleSide}))
      m.position.set(Math.cos(a)*30,4.5,Math.sin(a)*30);m.lookAt(0,4.5,0);s.add(m)
    }
  }
  return s
}

const toonRamp=(()=>{
  const t=new THREE.DataTexture(new Uint8Array([105,105,105,255, 175,175,175,255, 228,228,228,255, 255,255,255,255]),4,1)
  t.minFilter=t.magFilter=THREE.NearestFilter;t.generateMipmaps=false;t.needsUpdate=true
  return t
})()
const TOON_KEYS=['color','map','emissive','emissiveMap','emissiveIntensity','vertexColors','transparent','opacity','alphaTest','alphaMap','side','normalMap','normalScale','aoMap','aoMapIntensity','lightMap','lightMapIntensity','depthWrite','depthTest','polygonOffset','polygonOffsetFactor','polygonOffsetUnits','flatShading','fog','visible','name','toneMapped','blending']

export const wetMats=new Set()
function patcher(mode){
  const done=new WeakSet(),swap=new Map()
  function convert(mat,mesh){
    if(!mat||done.has(mat))return mat
    if(swap.has(mat))return swap.get(mat)
    let out=mat
    const custom=Object.hasOwn(mat,'onBeforeCompile')||mat.isShaderMaterial
    if(mode==='toon'&&mat.isMeshStandardMaterial&&!custom){
      out=new THREE.MeshToonMaterial({gradientMap:toonRamp})
      for(const k of TOON_KEYS)if(mat[k]!==undefined&&out[k]!==undefined)out[k]=mat[k]?.clone&&!mat[k].isTexture?mat[k].clone():mat[k]
      out.color.offsetHSL(0,.06,.03)
      out.userData=mat.userData
    }else if(mode==='wet'&&mat.isMeshStandardMaterial&&!mat.transparent&&!mesh.isSkinnedMesh){
      mat.roughness=Math.min(mat.roughness,mat.roughness*.2+.04)
      if(mat.roughnessMap)mat.roughness=Math.min(mat.roughness,.22)
      mat.envMapIntensity=1.3
      mat.needsUpdate=true
    }else if(mode==='toonpbr'&&mat.isMeshStandardMaterial&&!mat.transparent&&!mesh.isSkinnedMesh){
      mat.userData.artRough??=mat.roughness
      wetMats.add(mat)
    }else if(mode==='pbr'&&mat.isMeshStandardMaterial){
      // 玻璃幕墙/车漆：保留原粗糙度，环境反射交给 scene.environment
      if(mat.metalness>.3)mat.envMapIntensity=1.25
    }
    done.add(mat);if(out!==mat){done.add(out);swap.set(mat,out)}
    return out
  }
  return root=>root.traverse(o=>{
    if(!o.isMesh||o.userData.artSkip)return
    if(Array.isArray(o.material))o.material=o.material.map(m=>convert(m,o))
    else o.material=convert(o.material,o)
  })
}

export default function ArtDirector(){
  const gl=useThree(s=>s.gl),scene=useThree(s=>s.scene),camera=useThree(s=>s.camera)
  const patch=useMemo(()=>ART&&patcher(ART.material),[])
  useEffect(()=>{
    if(!ART)return
    const pm=new THREE.PMREMGenerator(gl)
    const env=pm.fromScene(envScene(ART.env),0,.1,200).texture
    const envNight=ART.envNight?pm.fromScene(envScene(ART.envNight),0,.1,200).texture:null
    envs.day=env;envs.night=envNight
    scene.environment=env
    scene.environmentIntensity=ART.env.intensity
    gl.toneMapping=ART.tone
    const pipe=makePipeline(gl,scene,camera,ART,artLite)
    artRuntime.render=pipe.render
    artFx.hit=pipe.hit
    envs.pipe=pipe
    if(ART.minute!=null)set({minute:ART.minute})
    else if(ART.dynamic)set({minute:1040})
    return ()=>{artRuntime.render=null;artFx.hit=()=>{};pipe.dispose();env.dispose();envNight?.dispose();pm.dispose();scene.environment=null;delete document.documentElement.dataset.phase}
  },[gl,scene,camera])
  let acc=0,pin=0,tick=1,last=-1
  useFrame((_,dt)=>{
    if(!ART)return
    if(!ART.dynamic&&gl.toneMappingExposure!==ART.exposure)gl.toneMappingExposure=ART.exposure
    acc+=dt;pin+=dt;tick+=dt
    if(acc>.5){acc=0;patch(scene)}
    if(ART.minute!=null&&pin>4){pin=0;if(Math.abs(getState().minute-ART.minute)>2)set({minute:ART.minute})}
    if(!ART.dynamic)return
    // 快进：一整天约 3 分钟
    if(ART.minute==null){artClock.ff=(artClock.ff??getState().minute)+dt*8;if(pin>.25){pin=0;set({minute:artClock.ff%1440});artClock.ff%=1440}}
    if(tick<.25)return
    tick=0
    const t=keyAt(getState().minute,'neon')
    if(Math.abs(t-last)<.004)return
    last=t
    const wet=Math.min(1,Math.max(0,(t-.35)/.5))
    for(const m of wetMats){const r=m.userData.artRough;m.roughness=mix(r,Math.min(r,r*.2+.04),wet);m.envMapIntensity=mix(1,1.12,wet)}
    scene.environment=t>.5&&envs.night?envs.night:envs.day
    scene.environmentIntensity=mix(ART.env.intensity,ART.envNight.intensity,t)
    gl.toneMappingExposure=mix(ART.exposure[0],ART.exposure[1],t)
    const amb=scene.getObjectByName('art-ambient')
    if(amb){amb.intensity=mix(ART.ambient[0],ART.ambient[1],t);amb.color.set(ART.ambientColor[0]).lerp(cTmp.set(ART.ambientColor[1]),t)}
    envs.pipe?.tune(t)
    const phase=t>.5?'night':'day'
    if(document.documentElement.dataset.phase!==phase)document.documentElement.dataset.phase=phase
  })
  return null
}
