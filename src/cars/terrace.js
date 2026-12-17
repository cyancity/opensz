import * as T from 'three'
import {isRestricted,reasonText} from '../sz3/order/law.js'
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import { attachLook, radiansForDrag, tiltPitch, makeLookSpring } from '../perf/look.js'
import {eyeLevel} from '../sz3/avatar/appearance.js'
import {fixedViews, frameView} from '../perf/fixedViews.js'
import { createAssetLoader } from '../perf/assetLoader.js'
import { readBinaryResponse } from '../perf/binary.js'
import { createVehicleStream, createGaragePlanner, garageSlots, stageView, emptyFleet } from './vehicleStream.js'
import { createStandIns, readVehicle } from './vehicleStreamAssets.js'
import { openPrivatePack } from './privateVehicles.js'
import { openRoofBundle } from './roofLayout.js'

export {stageView}
export const openTerracePack=files=>openRoofBundle(files,openPrivatePack)

export function useTerraceFleet(gl,collection,car,layout,view) {
  const stream=useRef(null)
  const [fleet,setFleet]=useState(emptyFleet)
  const standIns=useMemo(()=>createStandIns(collection),[collection])
  useEffect(()=>{
    let loader
    const manager=createVehicleStream({
      load:(url,signal)=>{
        // Defer decoder setup as well when entering the city or an empty plot.
        loader??=createAssetLoader(gl)
        return readVehicle(loader,url,signal,readBinaryResponse)
      },
      publish:setFleet,
      close:()=>loader?.dispose?.(),
    })
    stream.current=manager
    setFleet(emptyFleet)
    return ()=>{
      stream.current=null
      manager.dispose()
    }
  },[gl])
  useLayoutEffect(()=>stream.current?.commit(fleet),[fleet])
  useEffect(()=>()=>standIns.dispose(),[standIns])
  const slots=useMemo(()=>garageSlots(collection,car,layout?.slots),[collection,car,layout])
  const shown=stageView(view)&&fleet.shown?collection.find(c=>c.id===fleet.shown)||car:car
  const displayed=useMemo(()=>shown===car?slots:garageSlots(collection,shown,layout?.slots),[collection,shown,car,slots,layout])
  const plan=useMemo(()=>createGaragePlanner(collection),[collection])
  return {stream,fleet,proxies:standIns.models,slots,shown,displayed,plan}
}

export function terraceControls(city,orbit){
  return {spring:makeLookSpring(),city,orbit,eyes:{yaw:-.27,pitch:-.37},spin:false,angle:0,lift:0,walk:terraceSpawn()}
}
export function attachTerraceLook(element,c,view,getState,setSpin){
  return attachLook(element,(dx,dy,touch,gain)=>{
    const x=radiansForDrag(dx,touch,gain), y=radiansForDrag(dy,touch,gain,true)
    if(view==='city'){
      c.city.yaw+=x;c.city.pitch+=y
    }else if(view==='plot'||view==='stage'){
      const p=view==='plot'
      c.orbit.yaw-=x*(p?1.52:1.75)
      c.orbit.pitch=T.MathUtils.clamp(c.orbit.pitch+y*1.32,p?.25:-.09,p?1.49:1.44)
    }else {
      const v=view==='walk'?c.walk:c.eyes
      if(view==='walk')c.spring.push(x,-y)
      v.yaw+=view==='walk'?x:-x
      v.pitch=tiltPitch(v.pitch,-y,-1.4,1.48)
    }
  },{allow:()=>!getState().panel&&view!=='lift',allowLock:view==='walk'||view==='inside'||view==='detail',
      start:()=>{if(view==='stage'&&c.spin){c.spin=false;setSpin(false)}}})
}

export function frameTerraceWalk(camera,look,c,offset,dt,state,pass,notice){
  const p=c.walk
  if(!p.seat){
    const speed=Math.min(dt,.12)*3.88
    const has=k=>state.panel?0:+p.keys.has(k)
    const fw=has('KeyW')-has('KeyS'), rt=has('KeyD')-has('KeyA')
    const step=speed/Math.max(1,Math.hypot(fw,rt))
    const block=terraceMove(p,step*(fw*Math.sin(p.yaw)+rt*Math.cos(p.yaw)),
      step*(-fw*Math.cos(p.yaw)+rt*Math.sin(p.yaw)),pass)
    if(block&&!c.blocked)notice(block)
    c.blocked=block
  }
  const h=p.seat?1.18:eyeLevel*state.appearance.height/18000
  camera.position.set(p.x,h,p.z)
  look.set(p.x+Math.sin(p.yaw+offset.x),h+Math.tan(p.pitch+offset.y),p.z-Math.cos(p.yaw+offset.x))
  return terraceAction(p,pass).label
}

const captureParams=new URLSearchParams(globalThis.location?.search)
const testAngle=captureParams.get('perf')==='1'&&['roof','showroom'].includes(captureParams.get('lookshot'))?fixedViews[captureParams.get('lookshot')]:null
export function finishTerraceCamera(camera,look,view,fov){
  const near=(view==='inside'||view==='detail') ? .014 : .12
  if(camera.fov!==fov||camera.near!==near){camera.near=near;camera.fov=fov;camera.updateProjectionMatrix()}
  camera.lookAt(look)
  if(testAngle)frameView(camera,testAngle)
}

export function useTerraceCountdown(state){
  const until=isRestricted(state)?state.law.lockedUntil:0
  const [,refresh]=useState(0)
  useEffect(()=>{
    if(!until)return
    let timer
    const tick=()=>{
      clearTimeout(timer)
      const ms=until-Date.now()
      refresh(n=>n+1)
      if(ms>0)timer=setTimeout(tick,ms%1000||1000)
    }
    tick()
    document.addEventListener('visibilitychange',tick)
    return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',tick)}
  },[until])
  return terraceCountdown(state)
}

// Metres on the roof. +x points south, -z east. A clear aisle looks across
// the compass toward the skyline, with seating on either side of the walk.
export const cafeTables=[[13,4],[17.7,4],[13,9],[17.7,9]]
export function terraceSpawn(){
  return {x:-2.5,z:4.8,yaw:.485,pitch:.106,keys:new Set(),seat:null}
}
export function terraceKey(p,key,state){
  if(state.panel||p.seat)p.keys.clear()
  else p.keys.add(key)
}

// 方向键跟随按下的手指。浏览器已隐式捕获或拒绝显式捕获时，仍能前进和在按钮外松开。
export function createTerracePad(controls,getState,host=globalThis.window){
  const held=new Map(), capture={capture:true}
  function listen(active){
    const method=active?'addEventListener':'removeEventListener'
    for(const type of ['pointerup','pointercancel','lostpointercapture'])host[method](type,release,capture)
    host[method]('blur',dispose)
    host[method]('pagehide',dispose)
    host.document?.[method]('visibilitychange',visibility)
  }
  function visibility(){if(host.document.hidden)dispose()}
  function dispose(){
    if(!held.size)return
    for(const {walk,key} of held.values())walk.keys.delete(key)
    held.clear()
    listen(false)
  }
  function release({pointerId}){
    const record=held.get(pointerId)
    if(!record)return
    held.delete(pointerId)
    if(!held.size)listen(false)
    for(const other of held.values())if(other.walk===record.walk&&other.key===record.key)return
    record.walk.keys.delete(record.key)
  }
  function press({currentTarget,pointerId},key){
    const walk=controls.current.walk,state=getState()
    if(state.panel||walk.seat){dispose();return}
    if(held.has(pointerId))release({pointerId})
    terraceKey(walk,key,state)
    if(!held.size)listen(true)
    held.set(pointerId,{walk,key})
    try{
      if(!currentTarget.hasPointerCapture?.(pointerId))currentTarget.setPointerCapture?.(pointerId)
    }catch{ /* 鼠标锁定等状态可能拒绝捕获，窗口仍接收松手事件。 */ }
  }
  return {press,dispose}
}

export function terraceCountdown(state,now=Date.now()){
  if(!isRestricted(state,now))return ''
  const seconds=Math.ceil((state.law.lockedUntil-now)/1000)
  const time=[Math.floor(seconds/60),seconds%60].map(v=>String(v).padStart(2,'0')).join(':')
  return reasonText(state.law.reason)+' · 暂停驾驶 '+time
}
export const roofView = tab => ['plot','city','walk'].includes(tab) ? tab : 'walk'
export const guide = {x:3.58,z:.22,yaw:-.78}
export const gardens = [
  [-4.5,-1.16,4.2,1], [8.62,-9.52,4.6], [-4.75,-9.52,5.6],
  [-13.3,-9.52,5.6], [-14.5,2.35,6], [-9,10.35,5.2], [3,10.35,6.6],
]
const paths = []
const barriers = []
const block = (x,z,w,d) => barriers.push([x,z,w*.5+.29,d*.5+.29])
for (const [x,z,w,side=-1] of gardens) {
  block(x,z,w,1.08)
  block(x,z+side*.87,w-.35,.65)
  for (const dir of [-1,1]) paths.push({x:x+dir*w*.21,z:z+side*.85,yaw:side<0?.44:1.74,side})
}
const guideCos=Math.cos(guide.yaw), guideSin=Math.sin(guide.yaw)
// Coffee bar, back wall, supports and pots share their dimensions with roof.js.
block(15.72,-6.32,11.55,.3)
block(15.62,-3.15,8.39,1.11)
for(const x of [10.03,21.36])block(x,-2.45,.13,.13)
for(const x of [10.61,20.52])for(const z of [-2.1,1.5,6.39,12.43])block(x,z,.67,.67)
for(const x of [10.145,15.5,21.472])block(x,13.2,.084,.084)

export function cafeAccess(x,z,pass){
  return x>=10&&z>1.45&&!pass.paid?'这里是咖啡座，点单后可入座。花坛旁的长椅免费开放':''
}

export function terraceMove(p,dx,dz,pass) {
  let message=''
  const fits=(x,z)=>{
    if (x < -21.45 || x > 21.45 || z < -15.48 || z > 15.48) return false
    const denied=cafeAccess(x,z,pass)
    if(denied){ message=denied;return false }
    const gx=x-guide.x, gz=z-guide.z
    if(Math.abs(gx*guideCos-gz*guideSin)<1.73 && Math.abs(gx*guideSin+gz*guideCos)<.38)return false
    for (const [cx,cz,w,d] of barriers) if(Math.abs(cx-x)<w && Math.abs(cz-z)<d)return false
    for(const [cx,cz] of cafeTables) {
      if(Math.hypot(cx-x,cz-z)<.91 || (Math.abs(x-cx)<.55 && Math.abs(cz-z)<1.54))return false
    }
    return true
  }
  // Resolve each axis so that diagonal motion slides along a planter.
  const count=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.22))
  for(let i=0;i<count;i++){
    if(dx && fits(p.x+dx/count,p.z))p.x+=dx/count
    if(dz && fits(p.x,p.z+dz/count))p.z+=dz/count
  }
  return message
}

// Verify the actual seated spot against the public benches, even when the
// player already has access to the café. No story code in the entry path.
export async function terraceReply(p,state,pack,storage){
  if(!p.seat||pack||state.day!==1||state.task||state.job||state.delivery||state.ride||
     state.route||state.panel)return null
  const free=terraceAction(p.seat,{paid:false})
  if(free.type!=='sit'||p.x!==free.seat.x||p.z!==free.seat.z)return null
  const marker=p.seat
  const {readEnding}=await import('../sz3/stories/soundwalk/firstDay.js')
  return marker===p.seat?readEnding(storage):null
}

const stand={type:'stand',label:'起身'}
const coffee={type:'coffee',label:'点一杯咖啡 · ¥38'}
const overview={type:'city',label:'城市导览'}
export function terraceAction(p,pass){
  if(!p.seat&&p.z>=-2.45 && p.z<-.43 && Math.abs(p.x-15.62)<4.45)return coffee
  if(p.seat)return stand
  for(const seat of paths){
    if((p.z-seat.z)*seat.side>-.12 && Math.hypot(p.x-seat.x,p.z-seat.z)<1.6)
      return {type:'sit',label:'坐下看风景',seat:{x:seat.x,z:seat.z,yaw:seat.yaw}}
  }
  if(pass.paid)for(const [x,z] of cafeTables){
    for(const side of [-1,1]){
      const sz=z+.967*side
      if ((p.z-z)*side>0 && Math.hypot(x-p.x,sz-p.z)<1.45)
        return {type:'sit',label:'坐下喝咖啡',seat:{x,z:sz,yaw:side<0?Math.PI+.31:.31}}
    }
  }
  return overview
}

function guideArt(ctx,w,h){
  ctx.fillStyle='#0c2939';ctx.fillRect(0,0,w,h)
  const text=(value,x,y,size,color,weight='500')=>{
    ctx.font=weight+' '+size+'px "Microsoft YaHei", sans-serif'
    ctx.fillStyle=color;ctx.fillText(value,x,y)
  }
  text('F U T I A N    /    S H E N Z H E N',51,63,24,'#87e0cc')
  text('福田城市导览',47,153,66,'#ffefcf','bold')
  text('01',846,154,116,'#82dbcb','bold')
  ctx.fillStyle='#91cbc3';ctx.fillRect(50,189,920,2)
  // Schematic skyline. It is intentionally not a navigational street map.
  ctx.fillStyle='#214859'
  for(let i=0;i<37;i++){
    const height=35+Math.abs(Math.sin(i*57.2))*73
    ctx.fillRect(48+i*25,404-height,23,height)
  }
  ctx.fillStyle='#4f8a94'
  for(const [x,y,d] of [[94,261,74],[176,315,45],[240,279,62],[440,292,54],[496,312,95],[598,288,38],[711,273,61],[844,285,45],[894,247,48]])ctx.fillRect(x,y,d,405-y)
  ctx.fillStyle='#9edbd1';ctx.beginPath()
  ctx.moveTo(323,405);ctx.lineTo(353,233);ctx.lineTo(373,199);ctx.lineTo(396,233);ctx.lineTo(423,405);ctx.fill()
  ctx.fillStyle='#fbcc91';ctx.fillRect(48,404,921,4)
  for(const [i,name] of ['农林路','侨香路','远眺深南大道'].entries()){
    const x=48+i*295
    text('0'+(i+1),x,477,28,'#8ae2d0')
    text(name,x+52,477,34,'#fff1d9')
  }
  text('按 E 或轻触「城市导览」查看不同方向的街景',48,542,25,'#d1e8e5')
}

export function drawTerrace({box,put,cyl,sign,texture,lit,contact,wood,graphite,frame,ceramic,gold,random}){
  const leaves = [0x164936,0x3d7951,0x719d55].map(color=>new T.MeshStandardMaterial({color,roughness:.86}))
  const petals = [0xce3b75,0xe97488].map(color=>new T.MeshStandardMaterial({color,roughness:.76}))
  const soil = new T.MeshStandardMaterial({color:0x2a1f1b})
  const shade=lit('white',{map:contact(),transparent:true,opacity:.55,depthWrite:false,color:0x111a24})
  const glow=lit('#8ae1d3')
  const spot=(x,z,w,d)=>put(new T.PlaneGeometry(w,d),shade,x,.012,z,0,-Math.PI/2)
  const sprig=(mat,x,y,z,w,h,d,tilt=0)=>{
    const leaf=new T.SphereGeometry(1,7,5)
    leaf.scale(w,h,d)
    put(leaf,mat,x,y,z,random()*Math.PI,0,tilt)
  }
  for(const [i,[x,z,w,side=-1]] of gardens.entries()){
    spot(x,z+side*.35,w*1.68,3.52)
    box(graphite,x,.088,z,w-.17,.176,.92)
    box(ceramic,x,.345,z,w,.4,1.08)
    box(gold,x,.154,z,w-.1,.027,1.01)
    box(soil,x,.546,z,w-.107,.052,.972)
    for(let k=0;k<8;k++)box(wood,x,.445,z+side*(.578+.078*k),w-.32,.076,.067)
    for(let k=0;k<3;k++)box(wood,x,.608+k*.102,z+side*.551,w-.32,.09,.041)
    for(const f of [-.39,0,.39]){
      const u=x+w*f
      box(graphite,u,.236,z+side*.835,.082,.39,.54)
      box(frame,u,.367,z+side*.835,.086,.092,.62)
    }
    for(let k=0;k<w*6;k++){
      const u=x-w*.48+k*.16+.08
      const v=z+(random()-.5)*.62
      sprig(leaves[k%3],u,.688,v,.235,.155+random()*.14,.198)
      for(let m=0;m<2;m++)sprig(leaves[(k+m)%3],u,.745,v,.062,.15+random()*.2,.071,(random()-.5)*1.7)
      if(k%3!==0)for(let j=0;j<3;j++){
        const a=k+j*2.09
        sprig(petals[(j+k)%2],u+Math.cos(a)*.068,.91+random()*.11,v+Math.sin(a)*.068,.074,.052,.063,.33)
      }
    }
    // Keep the skyline framed by small flowering trees, clear of the centre.
    if(i!==1){
      const u=x+(i===0?-.31:.32)*w
      cyl(wood,u,1.59,z,.074,2.19,.135,9)
      for(let j=0;j<4;j++){
        const a=j*2.13,r=.57+random()*.14
        put(new T.CylinderGeometry(.031,.052,1.15,7),wood,u+r*.44*Math.cos(a),2.33,z+r*.44*Math.sin(a),-a,0,-.63)
        for(let k=0;k<4;k++){
          const b=k*1.57
          const px=u+Math.cos(a)*r+Math.sin(b)*.39,pz=z+Math.sin(a)*r+Math.cos(b)*.39
          sprig(leaves[(k+j)%3],px,2.97+random()*.68,pz,.59,.48+random()*.27,.64)
        }
      }
    }
  }
  // Inlaid compass marks the plaza, flush with the walking surface.
  for(const [r,m] of [[2.22,frame],[2.135,gold],[1.94,frame]])
    put(new T.RingGeometry(r-.023,r,80),m,0,.007,0,0,-Math.PI/2)
  for(let i=0;i<32;i++){
    const a=i*Math.PI/16
    box(i%8===0?gold:frame,1.756*Math.sin(a),.004,1.756*Math.cos(a),.032,.008,i%8?.09:.27,a)
  }
  for(const x of [-.98,.98])for(const z of [-13.6,-10,-6.4,-3.41,3.41,6.4,10,13.6])
    box(frame,x,.004,z,.035,.008,Math.abs(z)<4?2.32:3.55)
  const {x,z,yaw}=guide
  spot(x,z,3.8,2.16)
  for(const s of [-1,1])box(graphite,x+s*1.215*Math.cos(yaw),.8,z-s*1.215*Math.sin(yaw),.094,1.6,.11,yaw)
  box(frame,x,1.05,z,2.84,1.64,.127,yaw)
  box(graphite,x,1.879,z,2.93,.067,.263,yaw)
  const board=lit('white',{map:texture(1024,576,guideArt)})
  sign(board,x+.066*Math.sin(yaw),1.05,z+.066*Math.cos(yaw),2.765,1.558,yaw)
  box(glow,x,1.84,z,2.776,.018,.171,yaw)
}
