import {useEffect,useState} from 'react'
import {set} from '../../store.js'
import {phoneLens} from '../../hand/state.js'
import {useReveal} from '../reveal.js'
import {createStreetStudio} from './studio.js'
import './streetPhoto.css'

function secondsLeft(value){
  return value?Math.max(0,Math.ceil((value.until-Date.now())/1000)):0
}

function routeToCamera(camera,request,id){
  if(!camera.allowed(request))return false
  phoneLens.pair={
    id,until:request.until,started:false,
    ...createStreetStudio(()=>camera.subject(request)),
    valid:()=>camera.allowed(request),
    expose:()=>camera.expose(request),
    cancel:()=>{if(camera.allowed(request))camera.cancel()},
  }
  set({panel:'phone'})
  return true
}

export default function StreetPhoto({value,camera,id,partner}){
  const [near,check]=useState(()=>camera?.nearby()??false)
  const [seconds,tick]=useState(()=>secondsLeft(value))
  const [error,warn]=useState(false)
  const mode=value?.mode
  const incoming=mode==='incoming',ready=mode==='ready',joined=mode==='joined'
  const ref=useReveal(incoming||ready||joined?mode:'',value?.id)
  useEffect(()=>{
    warn(false)
    if(!camera)return
    function measure(){
      check(camera.nearby())
      tick(secondsLeft(value))
    }
    measure()
    const timer=setInterval(measure,450)
    return ()=>clearInterval(timer)
  },[value,camera])
  if(!camera||!value&&!near)return null
  const title=incoming?partner+' 想拍一张合影':joined?'已同意入镜':ready?'朋友同意了':'邀请已送出'
  return <section className="meet-portrait" aria-label="街头合影" data-portrait={mode||'near'} ref={ref}>
    {value?<>
      <div data-reveal-actions={ready||joined?'':undefined}>
        <h3>{title}<time>{seconds} 秒</time></h3>
        {(incoming||mode==='asking')&&<small>同意后，拍摄者可在同行里拍一张合影，保存在自己的设备上。走远或切后台即取消。</small>}
        <div className="meet-row" data-reveal-actions={incoming?'':undefined}>
          {incoming&&<button className="meet-major" onClick={()=>warn(!camera.accept(value))}>同意拍一张</button>}
          {ready&&<button className="meet-major" onClick={()=>warn(!routeToCamera(camera,value,id))}>打开合影相机</button>}
          <button onClick={camera.cancel}>{incoming?'暂不入镜':joined?'撤回同意':'取消合影'}</button>
        </div>
      </div>
      {ready&&<small>进入相机后，拖动取景再按快门。只能拍一张。</small>}
      {joined&&<small>等朋友按快门，照片保存在对方设备上。走远或切后台即取消，断网时撤回可能延迟。</small>}
    </>:<button className="meet-wide" onClick={()=>warn(!camera.ask())}>邀请{partner}街头合影</button>}
    {error&&<small role="status">请保持在 12 米内，稍后再试。</small>}
  </section>
}
