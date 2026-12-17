import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Group } from 'three'
import { getState, sz } from '../sz3/store.js'
import { distanceUnits, quality } from './settings.js'
import { inspectionViews as fixedViews, frameView } from './fixedViews.js'
import { createTilePlanner } from './tilePlan.js'
import { createTileLoader } from './tileGeometry.js'
import { createTileStream, tileMetrics } from './tileStream.js'
import { cityManifestUrl, subscribeManifest } from './cityManifest.js'

export default function CityTiles({materials,onFail,onReady}) {
  const root=useMemo(()=>new Group(),[])
  const live=useRef(null),callbacks=useRef(null)
  callbacks.current={onFail,onReady}
  useLayoutEffect(()=>{
    const params=new URLSearchParams(location.search)
    const perf=params.get('perf')==='1',key=params.get('lookshot')
    const fixed=perf && Object.hasOwn(fixedViews,key) && key!=='roof' && key!=='showroom'?fixedViews[key]:null
    const url=cityManifestUrl()
    const stats=tileMetrics()
    if(perf) window.__cityTiles=stats
    const stream=createTileStream({
      root,stats,load:createTileLoader(url,materials),
      onFail:()=>callbacks.current.onFail?.(),
      onReady:()=>callbacks.current.onReady?.(),
    })
    const manifest=subscribeManifest(url)
    let disposed=false
    async function open() {
      try {
        const data=await manifest.promise
        if(disposed) return
        if(!data) throw Error('City manifest unavailable')
        const plan=createTilePlanner(data)
        // The initial R3F camera may still be at its default coordinates.
        // Seed the near ring at the saved player location before any prefetch.
        const start=fixed?[fixed.pos[0],fixed.pos[2]]:sz.pos
        if(!fixed) {
          stream.update(plan({start,tier:quality.distance}))
          stream.pump()
        }
        live.current={plan,stream,fixed,next:0,tier:-1,shadowBytes:0}
      } catch {
        manifest.release()
        if(!disposed) stream.fail()
      }
    }
    void open()
    return ()=>{
      disposed=true
      manifest.release()
      stream.dispose()
      live.current=null
      if(perf && window.__cityTiles===stats) delete window.__cityTiles
    }
  },[root,materials])

  // Player and drive cameras run at priority 0, CityRenderer paints at 1.
  // Reproduce a requested perf lookshot on a private camera, since the
  // renderer applies that override inside its own callback.
  useFrame(({camera,gl,clock})=>{
    const state=live.current
    if(!state||state.stream.stats.failed) return
    const {stream,plan,fixed}=state
    const tier=quality.distance
    let eye=camera
    if(fixed) {
      eye=state.fixedCamera??=camera.clone(false)
      if(eye.aspect!==camera.aspect || eye.far!==distanceUnits[tier]+24) {
        eye.aspect=camera.aspect
        eye.far=distanceUnits[tier]+24
        eye.updateProjectionMatrix()
      }
      frameView(eye,fixed)
    }
    const {x,z}=eye.position
    const passenger=!fixed&&getState().panel==='scenic'
    const change=!!state.passenger!==passenger
    if(change){
      stream.keepOrigin(passenger)
      state.passenger=passenger
    }
    if(change||clock.elapsedTime>=state.next || tier!==state.tier ||
      Math.abs(x-state.x)>4 || Math.abs(z-state.z)>4) {
      stream.update(plan({camera:eye,tier}))
      state.next=clock.elapsedTime+.105
      state.x=x
      state.z=z
      state.tier=tier
    }
    stream.pump()
    stream.cull(eye)
    if(state.shadowBytes!==stream.stats.bytes && stream.stats.ready && !state.sentShadows) {
      if(gl.shadowMap.enabled) gl.shadowMap.needsUpdate=true
      state.sentShadows=true
    }
    state.shadowBytes=stream.stats.bytes
  },.5)
  return <primitive object={root} dispose={null}/>
}
