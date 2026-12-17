import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import {p0Sample} from './qualityProbe/samples.js'
import { quality } from '../perf/settings.js'
import { useFrame } from '@react-three/fiber'
import {useStreetPrograms} from '../perf/useStreetPrograms.js'
import * as THREE from 'three'
import { getState, sz } from './store'
import { drive } from '../drive/store.js'
import { createPopulation, crowdLimits as limits, freezePopulation } from './avatar/crowdPopulation.js'
import { walkerGeometry } from './avatar/walker.js'
import {mouthAt} from './avatar/ambience/voicePose.js'
import { bindPedestrians, createSteering, crowdPaths, crowdCandidates } from './avatar/crowdSteering.js'
import { safety, freeStep, inVehicle,canTalk } from './avatar/crowdGround.js'
import { bindWalker, walkerUniforms, walkerMaterial, createStreetCrowdView, makeCrowd } from './avatar/crowd.js'

// Preserve the original standalone Humanoid colour and movement contract.
// Never attach instance buffers to this cached mesh. A multiplayer actor
// may be mounted in the same scene as the instanced pedestrian system.
let shared
export function buildHumanoidGeometry() {
  return shared ??= walkerGeometry(2,false,false)
}

export function Humanoid({ cloth='#4fd2d9', pants='#33415c', skin='#e8b48a', hair='#26201c', shoes='#22242a' }) {
  const geometry=useMemo(buildHumanoidGeometry,[])
  const uniforms=useMemo(walkerUniforms,[])
  const material=useMemo(()=>walkerMaterial(uniforms),[uniforms])
  const depth=useMemo(()=>bindWalker(new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking}),uniforms),[uniforms])
  useLayoutEffect(()=>{
    uniforms.uShirt.value.set(cloth)
    uniforms.uPants.value.set(pants)
    uniforms.uSkin.value.set(skin)
    uniforms.uHair.value.set(hair)
    uniforms.uShoes.value.set(shoes)
  },[cloth,pants,skin,hair,shoes,uniforms])
  useEffect(()=>()=>{material.map?.dispose();material.dispose();depth.dispose()},[material,depth])
  const previous=useRef({x:sz.pos[0],z:sz.pos[1]})
  useFrame((_,rawDt)=>{
    const dt=Math.max(.001,Math.min(rawDt,.1))
    const p=previous.current
    const speed=Math.hypot(sz.pos[0]-p.x,sz.pos[1]-p.z)/dt
    p.x=sz.pos[0];p.z=sz.pos[1]
    const amp=uniforms.uWalkAmp
    const target=speed>.01 && speed<8 ? Math.min(.565,.252+speed*.24) : 0
    amp.value+=(target-amp.value)*(1-Math.exp(-dt*12))
    if(target)uniforms.uWalkPhase.value+=Math.min(11.3,5.8+speed*2.67)*dt
  })
  return <mesh geometry={geometry} material={material} customDepthMaterial={depth} castShadow dispose={null}/>
}

// 候选点和最终落脚点共享禁行范围，包含辅路、路口和上下匝道。
const CAND = crowdCandidates(safety)

const nearbyEnabled=new URLSearchParams(globalThis.location?.search).get('npc')==='1'
export function Pedestrians({ count=400 }){
  const sim=useRef(null)
  const capacity=Math.max(0,Math.min(limits[3],Math.floor(count)))
  const render=useMemo(()=>capacity&&CAND.length?makeCrowd(capacity,mouthAt):null,[capacity])
  useEffect(()=>()=>render?.dispose(),[render])
  useStreetPrograms(render?.group)
  useLayoutEffect(()=>{
    if(!CAND.length || !capacity)return
    const walkers=Array.from({length:capacity},()=>({placed:false}))
    const population=createPopulation(CAND,safety)
    sim.current={walkers,active:0,timer:0,time:0,free:freeStep,canTalk,population,
      project:createStreetCrowdView(CAND,crowdPaths,safety,population.near),
      advance:createSteering(capacity,crowdPaths,safety),startX:sz.pos[0],startZ:sz.pos[1]}
    const unbind=bindPedestrians(sim.current)
    return ()=>{unbind();sim.current=null;delete window.__szNearbyPeople}
  },[capacity])

  useFrame(({camera,clock},rawDt)=>{
    const state=sim.current
    if(!state)return
    const active=Math.min(capacity,limits[quality.traffic]??limits[3])
    const dt=Math.min(rawDt,.1),px=sz.pos[0],pz=sz.pos[1]
    state.timer+=dt
    state.time+=dt
    const refresh=state.timer>=.5 || active>state.active
    if (refresh){
      state.timer=0
      const current=getState()
      state.population.refresh(state,active,px,pz,current.day,current.minute,sz.viewYaw,camera,quality.distance,
        freezePopulation(current)||drive.photoActive,drive.mode==='walk'&&!drive.bicycle)
    }
    const grace=state.time<8&&(px-state.startX)**2+(pz-state.startZ)**2<.08**2
    state.advance(state.walkers,active,dt,px,pz,grace,inVehicle(),clock.elapsedTime)
    if(import.meta.env?.DEV)p0Sample?.spawn(px,pz,state.walkers,active)
    state.active=active
    if(refresh&&nearbyEnabled){
      const nearby=[]
      for(let i=0;i<Math.min(active,8);i++){
        const n=state.walkers[i]
        if(!n.placed)continue
        const meters=5*Math.hypot(n.x-px,n.z-pz)
        if(meters<=20)nearby.push({id:String(i),distance:Math.round(meters)})
      }
      window.__szNearbyPeople=nearby.sort((a,b)=>a.distance-b.distance)
    }
    const rows=state.project(state,quality.traffic,px,pz)
    const s=getState()
    const listener=rows||s.panel||s.portrait?null:sz
    render.update(rows??state.walkers,rows?.length??active,camera,quality,state.time,listener,s.appearance.height)
  })
  if(!CAND.length || !capacity)return null
  return <primitive object={render.group} dispose={null}/>
}
