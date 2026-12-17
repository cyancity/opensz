import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as T from 'three'
import {RoofStill,wasStillEscape} from '../sz3/social/still/RoofStill.jsx'
import { quality,initialAA,renderDpr } from '../perf/settings.js'
import {EntryScene,usePlotEntry} from '../EntryLoading.jsx'
import CityRenderer from '../perf/CityRenderer.jsx'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { collection as catalogue, visitor, purchase, rev } from './garage'
import { makeRoof, makeRoofObjects, disposeRoof, contact, lettering } from './roof.js'
import { terraceSpawn as here, roofView, terraceAction, terraceReply, terraceKey, createTerracePad, useTerraceCountdown,
  stageView, openTerracePack, useTerraceFleet, terraceControls, attachTerraceLook,
  frameTerraceWalk, finishTerraceCamera } from './terrace.js'
import './showroom.css'
import { RoofCity, frameOverlook, overlook } from './RoofCity'
import Plot, { setPlotCamera } from './plot/Plot'
import PlotEditor, { CarOffer, CarOwnership } from './PlotEditor'
import {FriendsScene,RoofParty,ReturnLink,InviteFriends,claimSeat,MementoButton,MementoFrame} from './reunion/Party.jsx'
import { useSz, getState, set } from '../sz3/store.js'

const clamp=T.MathUtils.clamp
const num=i=>String(i).padStart(2,'0')
const frontView=()=>({yaw:-.768,pitch:.144,distance:1})
const smooth=t=>T.MathUtils.smoothstep(t,0,1)
const initialView=()=>roofView(new URLSearchParams(location.search).get('view'))
const plotOrbit=()=>({yaw:-.46,pitch:.60,distance:1})

const icons={
  next:'M9 5l7 7-7 7',prev:'M15 5l-7 7 7 7',
  reset:'M4 11a8 8 0 1 1 1.3 5.6M4 5v6h6',spin:'M8 4.5v15L20 12Z',
  pause:'M8 5v14M16 5v14',info:'M12 11v6m0-10v.5M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
  more:'M5 11.5h.1v1H5zm7 0h.1v1H12zm7 0h.1v1H19z',close:'M6 6l12 12M18 6 6 18',
  lift:'M8 17V4M4 8l4-4 4 4M16 7v13m-4-4 4 4 4-4',
  import:'M12 3v12M7 10l5 5 5-5M4 15v5h16v-5',
  settings:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
}
function Icon({name}) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.85">
    <path d={icons[name]}/>
  </svg>
}

function Environment({exhibit,layout,plot}){
  const {scene,gl}=useThree()
  const roof=useMemo(makeRoof,[])
  const objects=useMemo(()=>makeRoofObjects(exhibit,layout,plot),[exhibit,layout,plot])
  useEffect(()=>()=>disposeRoof(roof),[roof])
  useEffect(()=>()=>disposeRoof(objects),[objects])
  useEffect(()=>{
    const room=new RoomEnvironment()
    const generator=new T.PMREMGenerator(gl)
    const target=generator.fromScene(room,.035)
    scene.environment=target.texture
    scene.environmentIntensity=.42
    room.dispose();generator.dispose()
    return ()=>{scene.environment=null;target.dispose()}
  },[gl,scene])
  return <>
    <primitive object={roof} dispose={null}/>
    <primitive object={objects} dispose={null}/>
    <fog attach="fog" args={['#505b7d',32,214]}/>
    <hemisphereLight args={['#c1d7ff','#666074',.61]}/>
    <directionalLight position={[-4,7,5]} intensity={.71} color="#fff2df"/>
    <directionalLight position={[6,3,-6]} intensity={.65} color="#ffcf91"/>
    {exhibit&&<spotLight position={[-1.1,6.8,2.35]} color="#e6f2ff" intensity={92} distance={12} angle={.68} penumbra={.72}/>}
    <pointLight position={[15.6,2.58,-3.01]} color="#ffbf7c" intensity={21} distance={9}/>
    <pointLight position={[14,2.8,5]} color="#ffbc73" intensity={19} distance={12}/>
  </>
}

function InfoWall({car,panel:[x,y,z,w,h]}) {
  const material=useMemo(()=>lettering(car.name,car.parts,'#131e29','#ffedce'),[car])
  useEffect(()=>()=>{material.map.dispose();material.dispose()},[material])
  return <mesh position={[x,y,z]} material={material}><planeGeometry args={[w,h]}/></mesh>
}
// This subscriber mounts after Camera, so the first visibility query uses the
// selected view instead of the default R3F camera pose. No per-frame React state.
function VehicleDemand({stream,car,slots,view,parkingId,plan}) {
  const tick=useRef(null)
  useFrame(({camera,clock})=>{
    const pool=stream.current
    if(!pool) return
    const now=clock.elapsedTime
    let last=tick.current
    if(!last||last.pool!==pool||last.view!==view||last.car!==car||last.parkingId!==parkingId) {
      last=tick.current={pool,view,car,parkingId,since:now,next:now}
    }
    if(now<last.next) return
    last.next=now+.14
    pool.update(plan({camera,car,slots,view,parkingId,tier:quality.tier,settled:now-last.since>.85}))
  })
  return null
}

function Display({car,object,active,view,controls,slot,shadow,liftZ}){
  const transform=useRef()
  useFrame((_,dt)=>{
    const group=transform.current
    if(!group)return
    if(!active){
      group.position.set(slot[0],.021,slot[1]);group.rotation.y=slot[2]
      return
    }
    const c=controls.current
    if(view==='stage'&&c.spin&&!c.drag)c.angle+=Math.min(dt,.05)*.145
    const lift=c.lift
    group.rotation.y=view==='lift'?0:c.angle
    group.position.set(0,.087-(view==='lift'?2.51*(1-smooth(lift/1.86)):0),view==='lift'?liftZ*(1-smooth((lift-1.86)/3.12)):0)
  })
  const bike=car.bike
  return <group ref={transform}>
    <mesh rotation-x={-Math.PI/2} position-y={.004}>
      <planeGeometry args={bike?[1.35,3.29]:[3.71,6.33]}/>
      <meshBasicMaterial map={shadow} transparent opacity={.96} depthWrite={false} toneMapped={false}/>
    </mesh>
    {[-1,1].flatMap(s=>[0,1].map(i=>{
      const x=bike?0:s*(car.dims[1]*.0005-.116)
      const z=(car.dims[4]+i*car.dims[3])/1000
      return <mesh key={s+','+i} position={[x,.007,z]} rotation-x={-Math.PI/2}>
        <planeGeometry args={[bike?.38:.63,.78]}/><meshBasicMaterial transparent depthWrite={false} map={shadow} toneMapped={false}/>
      </mesh>
    }))}
    <primitive object={object} dispose={null}/>
  </group>
}

function Lift({controls,view,liftZ}){
  const lift=useRef()
  useFrame((_,dt)=>{
    if(view==='lift'&&controls.current.ready)controls.current.lift+=Math.min(.25,dt)
    lift.current.position.y=view==='lift'?-2.51*(1-smooth(controls.current.lift/1.86)):0
  })
  return <>
    <group position={[0,0,liftZ]}>
      <group ref={lift}>
        <mesh position-y={.039}><boxGeometry args={[3.66,.082,5.79]}/><meshStandardMaterial color="#3e4857" metalness={.46}/></mesh>
        {[-1,1].map(s=><mesh key={s} position={[s*1.66,.083,0]}><boxGeometry args={[.042,.012,5.73]}/><meshBasicMaterial color="#ffb96a"/></mesh>)}
      </group>
      {[-1,1].flatMap(x=>[-1,1].map(z=><mesh key={x+','+z} position={[x*1.874,1.39,z*2.87]}><boxGeometry args={[.106,2.78,.106]}/><meshStandardMaterial color="#454e5b"/></mesh>))}
    </group>
  </>
}

function Camera({controls,view,car,liftZ,setView,setPrompt,pass,notice,focus,selected,folded}){
  const look=useMemo(()=>new T.Vector3(),[])
  useFrame(({camera,size},dt)=>{
    const c=controls.current,v=c.orbit
    const offset=c.spring.step(dt,getState().panel?0:quality.rebound)
    const ratio=size.width/size.height
    let fov=33, prompt=''
    if(view==='plot'){
      const narrow=size.width<=820&&size.height>550
      setPlotCamera(camera,size,v,{right:folded||narrow?0:size.height<=550?302:362,
        bottom:folded?60:narrow?size.height*.41:0,top:narrow?108:size.height<=550?61:84,
        focus:focus?selected:null},document.body.classList.contains('photo-mode'))
      return
    }else if(view==='city'){
      fov=frameOverlook(camera,look,c.city,ratio)
    }else if(view==='walk'){
      prompt=frameTerraceWalk(camera,look,c,offset,dt,getState(),pass,notice)
      fov=quality.fov
    }else if(view==='detail'){
      const eye=c.eyes
      camera.position.set(...eye.origin).applyAxisAngle(up,c.angle)
      look.set(Math.sin(c.angle+eye.yaw),Math.tan(eye.pitch),Math.cos(c.angle+eye.yaw)).add(camera.position)
      fov=2*Math.atan(Math.tan(eye.fov*Math.PI/360)*Math.max(1,1.12/ratio))*180/Math.PI
    }else if(view==='inside'){
      const bike=car.bike
      const h=bike?1.38:car.dims[2]*.79/1000
      const angle=c.angle
      camera.position.set(bike?0:.38,h+.087,bike?-.31:-.043).applyAxisAngle(up,angle)
      look.set(Math.sin(angle+c.eyes.yaw),Math.tan(c.eyes.pitch),Math.cos(angle+c.eyes.yaw)).add(camera.position)
      fov=Math.min(96,quality.fov+7)
    }else if(view==='lift'){
      const progress=smooth((c.lift-1.86)/3.12)
      camera.position.set(-4.8,2.88,-1.7+progress*6.4)
      look.set(0,.85,liftZ*(1-progress))
      if(c.lift>=5){c.angle=0;c.orbit=frontView();setView('stage')}
    }else{
      const r=(car.bike?4.42:car.dims[0]*.001*1.665)*v.distance
      fov=2*Math.atan(Math.tan(33*Math.PI/360)*Math.max(1,1.39/ratio))*180/Math.PI
      const h=car.bike?.633:.764
      camera.position.set(Math.sin(v.yaw)*Math.cos(v.pitch)*r,h+r*Math.sin(v.pitch),Math.cos(v.yaw)*Math.cos(v.pitch)*r)
      look.set(0,h,0)
    }
    if(c.prompt!==prompt){c.prompt=prompt;setPrompt(prompt)}
    finishTerraceCamera(camera,look,view,fov)
  })
  return null
}
const up=new T.Vector3(0,1,0)
function Vehicles({car,collection,layout,controls,view,setAssetState,plotProps}){
  const gl=useThree(state=>state.gl)
  const {fleet,stream,proxies,slots,shown,displayed,plan}=useTerraceFleet(gl,collection,car,layout,view)
  const shadow=useMemo(contact,[])
  useEffect(()=>()=>shadow.dispose(),[shadow])
  const status=fleet.stage===car.id?fleet.status:'loading'
  useLayoutEffect(()=>{
    controls.current.ready=status!=='loading'&&status!=='idle'
    if(stageView(view))setAssetState({id:car.id,status})
  },[car,status,view,setAssetState,controls])
  const parkingId=view==='plot'?car.id:null
  return <>
    {parkingId?<Plot {...plotProps} carObject={fleet.models[parkingId]||proxies[parkingId]}/>:<>
      {layout?.panel&&<InfoWall car={shown} panel={layout.panel}/>}
      {layout?.lift!=null&&<Lift controls={controls} view={view} liftZ={layout.lift}/>}
      {collection.filter(c=>c===shown||displayed[c.id]).map(c=><Display key={c.id} car={c}
        object={fleet.models[c.id]||proxies[c.id]} active={c===shown} controls={controls}
        view={view} shadow={shadow} slot={displayed[c.id]} liftZ={layout?.lift}/>)}
    </>}
    <VehicleDemand {...{stream,car,slots,view,parkingId,plan}}/>
  </>
}

// No saved buildings, parking or model stream are mounted on a public walk.
function Terrace({index,controls,view,setAssetState,collection,layout,...props}){
  const st=useSz(), exhibit=stageView(view), plot=view==='plot'
  const parked=plot&&Object.values(st.layout||{}).some(item=>item?.type==='parking')&&
    catalogue.find(c=>c.id===st.carId&&st.owned[c.id])
  const car=exhibit?collection[index]:parked
  const visible=useMemo(()=>layout?.slots.length?collection:[car],[car,collection,layout])
  const plotProps={layout:st.layout,selected:props.selected,onSelect:props.onSelect,active:true}
  return <>
    <Environment exhibit={exhibit} layout={layout} plot={plot}/>
    <Camera controls={controls} view={view} car={car} liftZ={layout?.lift} {...props}/>
    {car?<Vehicles key={plot?'plot':collection===catalogue?'exhibit':'local'}
      collection={visible} {...{car,layout,controls,view,setAssetState,plotProps}}/>:plot?<Plot {...plotProps}/>:null}
    <RoofCity/>
  </>
}
const initial=()=>terraceControls(overlook(),initialView()==='plot'?plotOrbit():frontView())
function TerracePad({controls,seated}){
  const state=useSz()
  const lock=useTerraceCountdown(state)
  const pad=useMemo(()=>createTerracePad(controls,getState),[controls])
  useLayoutEffect(()=>pad.dispose,[pad,state.panel,seated])
  return <>
    {lock&&<div className="rg-restriction rg-glass" role="timer">{lock}</div>}
    {!seated&&<div className="rg-dpad rg-glass">{['W','A','S','D'].map((k,i)=>
      <button key={k} aria-label={['前进','向左','后退','向右'][i]}
        onPointerDown={e=>pad.press(e,'Key'+k)}><Icon name="next"/></button>)}</div>}
  </>
}

export default function Showroom(){
  const state=useSz(),touch=document.documentElement.classList.contains('city-touch')
  const [pack,setPack]=useState(null),[reading,setReading]=useState(false)
  const [together,setTogether]=useState(false)
  const collection=pack?.cars??catalogue,layout=pack?.layout??null
  const picker=useRef(null),lastIndex=useRef(0),packRequest=useRef(0)
  const [index,pick]=useState(0),[view,setView]=useState(initialView)
  const [selected,setSelected]=useState('A'),[focus,setFocus]=useState(false)
  const [folded,setFolded]=useState(false),[more,setMore]=useState(false),[info,setInfo]=useState(false)
  const onSelect=id=>{setSelected(id);setFolded(false)}
  const [spot,setSpot]=useState(0),[detail,setDetail]=useState(0)
  const city=view==='city',plot=view==='plot'
  const [pass,setPass]=useState(()=>visitor()),[prompt,setPrompt]=useState('')
  const [message,notify]=useState(''),[spin,setSpin]=useState(false)
  const [assetState,setAssetState]=useState({id:null,status:'loading'})
  const controls=useRef(null),timer=useRef(null)
  if(!controls.current)controls.current={...initial(),setTogether}
  const car=collection[index],c=controls.current, walk=view==='walk',stage=view==='stage'
  function notice(text,duration=2500){
    clearTimeout(timer.current);notify(text)
    timer.current=setTimeout(()=>{timer.current=null;notify('')},duration)
  }
  const beginPlot=usePlotEntry()
  function reset(target=stageView(view)?'stage':'walk'){
    packRequest.current++
    if(target==='plot'&&!plot)beginPlot?.()
    if(pack&&!stageView(target)){setPack(null);pick(lastIndex.current)}
    setFolded(false);setMore(false);setInfo(false)
    setPrompt('');c.prompt='';c.walk.keys.clear()
    clearTimeout(timer.current);timer.current=null;notify('')
    c.orbit=frontView();c.eyes={yaw:-.27,pitch:-.37};c.angle=0;c.lift=0
    c.walk=here();c.blocked='';c.spin=false;setSpin(false)
    c.city=overlook();setSpot(0);setFocus(false)
    if(target==='plot')c.orbit=plotOrbit()
    setView(target)
  }
  function change(d){
    pick(i=>(i+d+collection.length)%collection.length)
    reset()
  }
  function rotate(){c.spin=!c.spin;setSpin(c.spin)}
  function enter(){
    packRequest.current++
    setMore(false)
    c.eyes={yaw:-.27,pitch:-.37};setView('inside');c.spin=false;setSpin(false)
  }
  const details=car?.details||[]
  async function selectPack(event){
    const files=Array.from(event.currentTarget.files)
    event.currentTarget.value=''
    if(!files.length||reading)return
    const request=++packRequest.current
    setReading(true)
    try {
      const next=await openTerracePack(files)
      if(packRequest.current!==request)return
      lastIndex.current=index
      setPack(next);pick(0);reset('stage')
      notice('本地 MOD 已启用 · 离开展览后自动关闭')
    } catch(error) {
      if(packRequest.current===request)notice(error.message)
    } finally {
      setReading(false)
    }
  }
  function inspect(index){
    packRequest.current++
    const [,origin,yaw,pitch,fov]=details[index]
    setDetail(index)
    c.eyes={origin,yaw,pitch,fov,index};c.spin=false;setSpin(false);setView('detail')
  }
  async function action(){
    const p=c.walk, interaction=terraceAction(p,pass)
    if(interaction.type==='sit'){
      if(!claimSeat(p,interaction,pass,notice)){
        p.seat={x:p.x,z:p.z,yaw:p.yaw,pitch:p.pitch}
        Object.assign(p,interaction.seat,{pitch:.07});p.keys.clear()
      }
      if(!p.seat||c.replied||timer.current!=null)return
      const seat=p.seat
      const line=await terraceReply(p,getState(),pack).catch(()=>null)
      if(line&&timer.current===null&&p===c.walk&&p.seat===seat&&!getState().panel){
        c.replied=true
        notice(line,5400)
      }
      return
    }
    if(claimSeat(p,interaction,pass,notice))return
    if(interaction.type==='city'){reset('city');return}
    if(interaction.type==='stand'){
      Object.assign(p,p.seat);p.seat=null;p.keys.clear()
      return
    }
    if(interaction.type==='coffee'){
      if(c.ordering)return
      c.ordering=true
      let result
      try { result=await purchase(visitor()) } finally { c.ordering=false }
      if(result.ok){
        setPass({...pass,paid:true});p.yaw=Math.PI
      }
      notice(result.message)
    }
  }
  useEffect(()=>{
    const tick=setInterval(()=>{
      const now=visitor()
      if(now.day!==pass.day||now.key!==pass.key){
        setPass(now)
        if(walk)reset('walk')
      }
    },1500)
    return ()=>clearInterval(tick)
  },[pass,walk])
  useEffect(()=>{
    timer.current=null
    return ()=>{clearTimeout(timer.current);timer.current=undefined}
  },[])
  useEffect(()=>{
    const down=e=>{
      if(getState().panel||e.metaKey||e.ctrlKey||e.altKey||/INPUT|SELECT|TEXTAREA/.test(e.target?.tagName))return
      if(walk&&/^Key[WASD]$/.test(e.code)){e.preventDefault();if(!e.repeat)terraceKey(c.walk,e.code,getState());return}
      if(e.repeat)return
      if(e.code==='Escape'){
        if(wasStillEscape(e))return
        if(more)setMore(false)
        else if(info)setInfo(false)
        else reset(stage?'walk':undefined)
        return
      }
      if(['BUTTON','A','SUMMARY'].includes(e.target?.tagName)&&['Space','Enter'].includes(e.code))return
      if(walk){if(e.code==='KeyE')action();return}
      if(view==='lift'||city||plot)return
      if(e.code==='ArrowLeft')change(-1)
      if(e.code==='ArrowRight')change(1)
      if(e.code==='KeyR')rev(car.sound)
      if(e.code==='KeyV'&&details.length)inspect(((c.eyes.index??-1)+1)%details.length)
      if(e.code==='KeyI'||e.code==='Enter'){
        if(e.code==='Enter'&&e.target?.tagName==='BUTTON'&&e.target.matches(':focus-visible'))return
        e.preventDefault()
        if(stage)enter();else reset()
      }
      if(e.code==='Space'&&stage){e.preventDefault();rotate()}
    }
    const release=e=>c.walk.keys.delete(e.code)
    const blur=()=>{c.walk.keys.clear()}
    window.addEventListener('keydown',down);window.addEventListener('keyup',release);window.addEventListener('blur',blur)
    return ()=>{window.removeEventListener('keydown',down);window.removeEventListener('keyup',release);window.removeEventListener('blur',blur)}
  })
  const sceneRef=useRef(null)
  useEffect(()=>attachTerraceLook(sceneRef.current,c,view,getState,setSpin),[view,c])
  function zoom(e){
    if(city){
      c.city.zoom=clamp(c.city.zoom*Math.exp(e.deltaY*.001),.48,1.35)
    }else if(plot){
      c.orbit.distance=clamp(c.orbit.distance*Math.exp(e.deltaY*.001),.52,1.65)
    }else if(stage) {
      c.orbit.distance=clamp(c.orbit.distance*Math.exp(clamp(e.deltaY*.0013,-1,1)),.15,2.21)
      if(c.orbit.distance<.404)enter()
    }else if((view==='inside'||view==='detail')&&e.deltaY>0)reset()
  }
  return <main className="rg" data-view={view}>
    <div className="rg-scene" ref={sceneRef} onWheel={zoom} onPointerDown={()=>walk&&setMore(false)}>
      <Canvas camera={{fov:33,near:.014,far:380}} dpr={renderDpr()} gl={{antialias:initialAA,powerPreference:'high-performance',stencil:false}}
        onCreated={({gl})=>{gl.toneMapping=T.ACESFilmicToneMapping;gl.toneMappingExposure=1.06}}>
        <CityRenderer/>
        <Terrace {...{controls,index,collection,layout,view,setView,setPrompt,pass,notice,setAssetState,selected,onSelect,focus,folded}}/>
        <FriendsScene controls={controls} walk={walk&&!pack} pass={pass}/>
        {walk&&!pack&&<MementoFrame controls={controls}/>}
        <EntryScene ready={plot||city||walk||(assetState.id===car.id&&assetState.status!=='loading'&&assetState.status!=='idle')}/>
      </Canvas>
    </div>
    <div className="rg-shade"/>
    <header>
      <div className="rg-logo"><svg viewBox="0 0 42 42" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M3 32 18 6h8l-7 12h17l-4 7H15l-4 7Zm14 0h15l7-12"/></svg>
        <div>福田天台<small>FUTIAN · ROOFTOP</small></div>
      </div>
      {walk&&together&&<button className="rg-nav-toggle rg-glass" aria-controls="rg-nav" aria-expanded={more}
        onClick={()=>setMore(v=>!v)}><Icon name={more?'close':'more'}/>天台导航</button>}
      <nav id="rg-nav" className="rg-glass" aria-label="天台导航">
        <button aria-label="观景天台" aria-pressed={walk} onClick={()=>reset('walk')}><span>观景</span>天台</button>
        <button aria-label="城市导览" aria-pressed={city} onClick={()=>reset('city')}><span>城市</span>导览</button>
        <button aria-label="车型展览" aria-pressed={!walk&&!city&&!plot} onClick={()=>reset('stage')}><span>车型</span>展览</button>
        <button aria-label="我的天台 MOD" aria-pressed={plot} onClick={()=>reset('plot')}><span>天台 </span>MOD</button>
        <button aria-label="设置" title="设置" onClick={()=>{setMore(false);c.walk.keys.clear();set({panel:'display'})}}><Icon name="settings"/></button>
      </nav>
      <ReturnLink/>
    </header>
    <input ref={picker} hidden type="file" multiple accept=".json,.glb" onChange={selectPack} aria-label="选择本机 GLB、车包清单和天台布局"/>
    {plot?<PlotEditor {...{selected,onSelect,notice,focus,folded,setFolded}} toggleFocus={()=>{c.orbit=plotOrbit();setFocus(v=>!v)}}/>:
      city?<section className="rg-citymenu rg-glass">
        <small>印力中心 · 天际线</small>
        <h2>{['农林路口','侨香路','远眺深南大道'][spot]}</h2>
        {['农林路','侨香路','望深南'].map((label,i)=><button key={label} aria-pressed={i===spot}
          onClick={()=>{c.city={...overlook(),spot:i};setSpot(i)}}>{label}</button>)}
        <ReturnLink avenue/>
      </section>:walk?<section className="rg-cafe" data-seated={!!c.walk.seat} onClick={()=>setMore(false)}>
      <div className="rg-coffee">
        <small>深圳福田 · 印力中心</small>
        <RoofStill enabled={!pack} controls={controls} view={view}>公共观景天台</RoofStill>
        <p>长椅免费休息　·　{pass.paid?'咖啡座已开放':'咖啡区 ¥38'}</p>
        <button className="rg-local rg-glass" disabled={reading} onClick={()=>picker.current?.click()}
          title="一次选取 1–9 个 GLB，可附 pack.json 和 roof.json。仅本机预览，不上传。">
          <Icon name="import"/>{reading?'正在读取…':'启用本地 MOD'}
        </button>
        {!pack&&<InviteFriends controls={controls}/>}
        {!pack&&<MementoButton controls={controls}/>}
      </div>
      <TerracePad controls={controls} seated={!!c.walk.seat}/>
      <div className={together?'rg-reunion':undefined} role={together?'group':undefined} aria-label={together?'天台小聚':undefined}>
        {!pack&&<RoofParty controls={controls} pass={pass} panel={state.panel}/>}
        <button className="rg-action" onClick={action} aria-keyshortcuts="E" title={touch?undefined:'WASD 移动 · 拖动环顾 · E 互动'}>
          {!touch&&<b aria-hidden="true">E</b>}{prompt||'城市导览'}</button>
      </div>
    </section>:<>
      {view==='lift'?<div className="rg-tip">车辆电梯　/　{car.title}</div>:<>
        {stage&&<div className="rg-tools">
          <div className="rg-control rg-glass">
            <div className="rg-row">
              <button onClick={rotate} aria-pressed={spin}><Icon name={spin?'pause':'spin'}/>{spin?'暂停':'旋转'}</button>
              <button onClick={()=>reset()}><Icon name="reset"/>复位</button>
              <button aria-expanded={more} aria-label="更多车辆操作" title="更多车辆操作" onClick={()=>{setInfo(false);setMore(v=>!v)}}><Icon name={more?'close':'more'}/></button>
            </div>
            {more&&<div className="rg-extra">
              {layout?.lift!=null&&<button onClick={()=>reset('lift')}><Icon name="lift"/>车辆电梯</button>}
              {car.sound&&<button onClick={()=>rev(car.sound)}>试听声浪 <kbd>R</kbd></button>}
              {!pack&&<button disabled={reading} onClick={()=>picker.current?.click()} title="选择自包含 GLB，可同时选择 pack.json 与 roof.json">
                <Icon name="import"/>{reading?'正在读取…':'启用本地 MOD'}
              </button>}
              <small>拖动旋转 · 滚轮缩放 · 左右键切车</small>
              {!pack&&<small>可选择 1–9 份 GLB，仅在本机预览</small>}
            </div>}
          </div>
          {!pack&&<CarOffer key={car.id} car={car} notice={notice}/>}
          {pack&&<button className="rg-glass" onClick={()=>reset('walk')}><Icon name="close"/>关闭本地 MOD</button>}
        </div>}
        {!stage&&details.length>0&&<div className="rg-tools rg-detail rg-glass">
          <button onClick={enter} aria-pressed={view==='inside'}>驾驶席</button>
          {details.map(([label],i)=><button key={label} aria-pressed={view==='detail'&&detail===i} onClick={()=>inspect(i)}>{label}</button>)}
        </div>}
        <section className="rg-spec">
          <small><i style={{background:car.color}}/>{car.brand}　 /　{car.variant}</small>
          <h1>{car.title}</h1>
          {info&&<div className="rg-information rg-glass">
            <p>{car.parts}</p>
            {pack?<p>本机预览 · 不上传，不保存</p>:
              <CarOwnership state={state} car={car}/>}
            {!stage&&<p>拖动环顾 · Esc 返回外观</p>}
          </div>}
          <div className="rg-select rg-glass">
            <button aria-label="上一辆" onClick={()=>change(-1)}><Icon name="prev"/></button>
            <strong>{num(index+1)} <span>/ {num(collection.length)}</span></strong>
            <button aria-label="下一辆" onClick={()=>change(1)}><Icon name="next"/></button>
            <button aria-label="车辆信息" title="车辆信息" aria-expanded={info} onClick={()=>{setMore(false);setInfo(v=>!v)}}><Icon name="info"/></button>
          </div>
        </section>
        <div className="rg-bottom">
          <button className="rg-action" onClick={()=>stage?enter():reset()}>{stage?car.bike?'骑行视角':'进入驾驶席':'返回外观'} <b>I</b></button>
        </div>
        {assetState.id!==car.id||assetState.status==='loading'
          ?<div className="rg-tip">正在载入 {car.title}</div>
          :assetState.status==='failed'?<div className="rg-tip">车辆载入失败，暂用简化预览</div>:null}
      </>}
    </>}
    {state.saveError&&<div className="rg-tip">当前浏览器无法保存，请检查存储空间</div>}
    {message&&<div role="status" className="rg-tip">{message}</div>}
  </main>
}
