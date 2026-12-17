import {Vector4} from 'three'
import {approach} from './places.js'

// Normalized device coordinates. Never mutate the live camera or force a
// second render. Test depth explicitly, including points behind the lens.
function project(camera,[x,y,z]){
  const v=new Vector4(x,y,z,1).applyMatrix4(camera.matrixWorldInverse)
  const side=v.x,depth=-v.z
  v.applyMatrix4(camera.projectionMatrix)
  const px=v.x/v.w,py=v.y/v.w
  const front=v.w>0&&depth>camera.near&&depth<camera.far
  const inside=front&&Math.abs(px)<.957&&Math.abs(py)<.926
  return {x:px,y:py,inside,front,side}
}

export function guidePosition(spot,selfie,aspect){
  const offset=spot.layout==='offset'
  const wide=spot.layout==='wide'||spot.layout==='arch'
  // Leave a shoulder's width next to the avatar in selfie mode.
  if(selfie)return [wide?0:offset?.31:.25,wide?.26:.115]
  if(offset)return [aspect<.8?.24:.32,0]
  if(spot.layout==='wide')return [0,.24]
  return [0,0]
}

function aimHint(p,dx,dy) {
  if(!p.front)return p.side<0?'镜头向左转，找地标':'镜头向右转，找地标'
  const vertical=dy>0?'抬高镜头':'压低镜头'
  const horizontal=dx>0?'向右转':'向左转'
  if(Math.abs(dx)>.24&&Math.abs(dy)>.23)return horizontal+' · '+vertical
  return Math.abs(dx)>Math.abs(dy)?horizontal:vertical
}

export function friendInFrame({camera,x,z,floor,peers,clear}){
  const own=project(camera,[x,floor+.267,z])
  if(!own.inside)return false
  for(const peer of peers??[]){
    if(peer?.visible!==true)continue
    const {x:px,z:pz,y,height}=peer
    if(![px,pz,y,height].every(Number.isFinite)||height<.2||height>.52)continue
    const range=Math.hypot(x-px,z-pz)
    if(range<.12||range>2.4||Math.abs(y-floor)>.26)continue
    const head=[px,y+.9*height,pz],body=[px,y+.61*height,pz]
    const top=project(camera,head),bottom=project(camera,body)
    if(!top.inside||!bottom.inside||Math.abs(top.x)>.91||Math.abs(top.y)>.85)continue
    // A second head directly behind the player is not a recognizable pair.
    if(Math.hypot((top.x-own.x)*camera.aspect,top.y-own.y)<.145)continue
    if(clear(head)&&clear(body))return true
  }
  return false
}

const fail=(kind,text)=>({kind,text,ok:false})
export function assess(spot,mode,frame) {
  if(!spot||!frame?.camera?.isPerspectiveCamera||!frame.active)return fail('inactive','请打开手机相机')
  const {x,z,camera,floor,selfie,clear,safe}=frame
  if(![x,z,floor,camera.aspect].every(Number.isFinite)||camera.aspect<=0)return fail('inactive','相机正在准备')
  const approachTo=approach(spot,x,z)
  if(!approachTo.here)return fail('distance','去取景点 · '+approachTo.label)
  const eye=camera.position,above=eye.y-floor
  if(!safe||Math.abs(floor-spot.zone[4])>.021||Math.hypot(eye.x-x,eye.z-z)>(selfie?.58:.13)||
     !(above>(selfie?.008:.14)&&above<(selfie?.79:.52)))return fail('floor','请站到取景点的地面上')
  if(mode==='pair'&&!selfie)return fail('selfie','切到自拍，把好友也拍进来')
  const goal=guidePosition(spot,selfie,camera.aspect)
  // The selfie lens orbits the face. Frame a lower run of the same facade
  // so a short avatar never needs to put the camera under the pavement.
  const points=selfie&&spot.portrait?spot.portrait:spot.points
  const [center,a,b]=points.map(p=>project(camera,p))
  const dx=center.x-goal[0],dy=center.y-goal[1]
  const marker=center.inside?[center.x,center.y]:null
  const bounds=[spot.layout==='offset'?.19:.235,spot.layout==='wide'?.19:.224]
  const near=Math.abs(dx)<bounds[0]&&Math.abs(dy)<bounds[1]
  const help=(kind,text)=>({...fail(kind,text),goal,marker,bounds})
  if(!center.inside||!near)return help('direction',aimHint(center,dx,dy))
  if(!a.inside||!b.inside){
    const missing=a.inside?b:a
    return help('crop',aimHint(missing,missing.x,missing.y)+'，留出边缘')
  }
  const lateral=spot.layout==='wide'||spot.layout==='arch'
  const span=lateral?Math.abs(a.x-b.x)*camera.aspect:Math.abs(a.y-b.y)
  if(span<(spot.layout==='stairs'?.134:.267))return help('scale','靠近一点，让地标更清楚')
  if(!points.every(p=>clear(p)))return help('obscured','前方有遮挡，往旁边挪一点')
  const subject=frame.partner==='player'?'同行朋友':frame.partner==='resident'?'名片街坊':'好友'
  if(mode==='pair'&&!friendInFrame(frame))return help('peer','让'+subject+'站在身旁，双人同框')
  return {ok:true,kind:'ready',text:mode==='pair'?subject+'入镜 · 按下快门':'构图就绪 · 按下快门',goal,marker,bounds}
}
