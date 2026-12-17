import {useMemo,useEffect,useLayoutEffect} from 'react'
import {useFrame,useThree} from '@react-three/fiber'
import {quality,makeGovernor,targetRate,renderDpr,distanceUnits} from './settings.js'
import {makeVisibility} from './streetVisibility.js'
import {inspectionViews as fixedViews,frameView} from './fixedViews.js'
import {useEntryRender} from '../EntryLoading.jsx'
import {lookInput} from './look.js'
import {artRuntime} from '../art/ArtDirector.jsx'
import {cityManifestUrl,subscribeManifest} from './cityManifest.js'
import {approachPrograms} from './approachPrograms.js'
import {streetStartup} from './streetStartup.js'

export const metrics={width:0,height:0,fps:0,p95:0,gpu:0,draws:0,triangles:0,heap:0,latency:0,msaa:false}

// 非阻塞地记录一小部分帧的 GPU 命令耗时。结果不可用时保留帧间隔采样。
function sampleTimer(gl){
  const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
  if(!ext)return null
  let pending=null,active=false,total=0,n=0
  return {
    begin(){
      if(pending){
        if(!gl.getQueryParameter(pending,gl.QUERY_RESULT_AVAILABLE))return
        if(!gl.getParameter(ext.GPU_DISJOINT_EXT)){
          const time=gl.getQueryParameter(pending,gl.QUERY_RESULT)/1e6
          if(time>0&&time<250){total+=time;n++}
        }
        gl.deleteQuery(pending);pending=null
      }
      pending=gl.createQuery()
      if(pending){gl.beginQuery(ext.TIME_ELAPSED_EXT,pending);active=true}
    },
    end(){if(active){gl.endQuery(ext.TIME_ELAPSED_EXT);active=false}},
    result(){const mean=n?total/n:0;total=n=0;return mean},
    dispose(){if(pending)gl.deleteQuery(pending)},
  }
}

function sampler(gl,scene,street){
  const params=new URLSearchParams(location.search)
  const key=params.get('lookshot')
  const fixed=params.get('perf')==='1'&&Object.hasOwn(fixedViews,key)&&street===(key!=='roof'&&key!=='showroom')?fixedViews[key]:null
  const timer=sampleTimer(gl.getContext()),adapt=makeGovernor()
  const visibility=street?makeVisibility(scene):null
  delete metrics.streetPrograms
  let prepare=street?streetStartup(gl,scene,params.get('perf')==='1'?metrics:null):null
  const intervals=new Float32Array(2048)
  let n=0, start=performance.now(), last=start,frames=0,seq=0,totalInput=0,inputs=0,warm=2
  metrics.msaa=!!gl.getContext().getContextAttributes()?.antialias
  metrics.samples=gl.getContext().getParameter(gl.getContext().SAMPLES)
  let shadows=-1,pastDpr=0,turnIn=street?6:0
  function render(state,dt,entry){
    const {camera}=state
    if(fixed)frameView(camera,fixed)
    const now=performance.now(),gap=now-last;last=now
    const dpr=renderDpr()
    if(pastDpr!==dpr){
      pastDpr=dpr
      if(Math.abs(state.viewport.dpr-dpr)>.001)state.setDpr(dpr)
    }
    if(street){
      const far=distanceUnits[quality.distance]+24
      if(camera.far!==far){camera.far=far;camera.updateProjectionMatrix()}
      if(quality.shadows!==shadows){
        shadows=quality.shadows
        gl.shadowMap.enabled=!!shadows
        gl.shadowMap.needsUpdate=true
      }
      visibility(camera,dt)
    }
    if(lookInput.sequence!==seq){
      seq=lookInput.sequence
      const lag=now-lookInput.at
      if(lag>=0&&lag<200){totalInput+=lag;inputs++}
    }
    const release=prepare?.(camera,artRuntime.render,entry)
    if(release===false){start=now;n=0;warm=2;return false}
    if(prepare&&!release)prepare=null
    const query=timer && ++frames%11===0
    const turn=turnIn>0&&--turnIn===0?approachPrograms(gl,scene,state.get,metrics.streetPrograms):null
    if(query)timer.begin()
    try{
      if(street && artRuntime.render)artRuntime.render(scene,camera)
      else gl.render(scene,camera)
    }finally{turn?.();release?.();if(query)timer.end()}
    if(params.get('perf')==='1'&&!metrics.firstFrameMs&&gl.info.render.calls>10)metrics.firstFrameMs=performance.now()
    if(gap>300||document.hidden){start=now;n=0;warm=2;return}
    if(n<intervals.length)intervals[n++]=gap
    if(now-start<1000&&n<intervals.length)return
    const sorted=intervals.subarray(0,n).sort(),gpu=timer?.result()||0
    const avg=(now-start)/n
    if(warm>0)warm--
    else adapt({p90:sorted[Math.floor(n*.9)],frame:avg,gpu,goal:targetRate()})
    Object.assign(metrics,{fps:1000/avg,p95:sorted[Math.floor(n*.95)],gpu,
      width:gl.domElement.width,height:gl.domElement.height,
      draws:gl.info.render.calls,triangles:gl.info.render.triangles,
      heap:(performance.memory?.usedJSHeapSize||0)/1048576,
      latency:inputs?totalInput/inputs:metrics.latency,tier:quality.tier,scale:quality.scale})
    n=0;start=now;inputs=totalInput=0
  }
  return {render,dispose:()=>timer?.dispose()}
}

// 在角色和相机更新后统一提交一帧。没有额外的定时器或软件帧率上限。
export default function CityRenderer({street=false}){
  const gl=useThree(s=>s.gl),scene=useThree(s=>s.scene)
  const run=useMemo(()=>sampler(gl,scene,street),[gl,scene,street])
  // Keep the street lease across the Suspense gap between the HUD's boundary
  // query and the first tile renderer, even if the first read already finished.
  useLayoutEffect(()=>{
    if(street)return subscribeManifest(cityManifestUrl()).release
  },[street])
  useEffect(()=>{
    if(new URLSearchParams(location.search).get('perf')==='1')window.__szMetrics=metrics
    return ()=>{run.dispose();delete window.__szMetrics}
  },[run])
  useFrame(useEntryRender(run.render),1)
  return null
}
