import * as THREE from 'three'
import {quality} from '../../perf/settings.js'
import {responsiveFov} from '../touch/fov.js'
import {cameraFloorAt} from '../geo/streetFloor.js'
import {clipCamera} from '../collision/move.js'
import {photoOrbit} from './photoOrbit.js'
import {rider} from '../cycling/session.js'
import {gesturePose} from '../avatar/gestures.js'
import {phoneLens} from '../hand/state.js'
import {PEEK} from './slide.js'
import {footLook,footPitchRange,stepFootLook} from './footLook.js'
import {benchFrame} from '../social/still/benchView.js'
import {conversationFrame,shoulder,lookAtSpeaker} from '../avatar/ambience/framing.js'

const _desiredCam=new THREE.Vector3()
const CAM_DIST=1.55
const obstruction={shape:null}
const low=new THREE.Vector3()
// A hanging timetable is an overhead obstacle. Retracting straight towards
// the eyes would push the lens into the player's head at the jump apex.
// Lower both ends of the camera ray, testing the glass and posts again.
export function followReach(camera,x,z,anchor,desired,base,foot){
  let k=clipCamera(camera,x,z,anchor,desired,base,obstruction)
  if(k>=.88&&foot-base>.18){
    // A rising head may clear the very top of a thin sign while the chest
    // is still underneath. In that case a ray from the head alone misses it.
    const chest=Math.min(anchor,foot+.145)
    const q=clipCamera(camera,x,z,chest,desired,base,obstruction)
    if(q<.88&&obstruction.shape?.base>.24)k=q
    else return clipCamera(camera,x,z,anchor,desired,base)
  }
  if(k>=.88)return k
  // A roof can conceal a second, lower sign in the same frame.
  let eye=anchor,lastY=desired.y,lastX=desired.x,lastZ=desired.z
  low.copy(desired)
  for(let i=0;i<3&&k<.88;i++){
    const bottom=base+obstruction.shape?.base
    if(!(bottom>base+.24)||bottom<foot+.075)break
    const lower=Math.min(eye,bottom-.052)
    const headroom=Math.max(0,anchor-bottom+.08)
    low.y=Math.max(base+.11,Math.min(lastY,bottom-.075-Math.min(.35,2.4*headroom)))
    // Frame the shoulders under a low sign. A shorter boom lets the
    // sightline cross the sign at a lower point without hiding the face.
    if(headroom>.115){
      low.x=x+(desired.x-x)*.77
      low.z=z+(desired.z-z)*.77
    }
    const under=clipCamera(camera,x,z,lower,low,base,obstruction)
    if(under<k){
      low.set(lastX,lastY,lastZ)
      return clipCamera(camera,x,z,eye,low,base)
    }
    k=under;lastY=low.y;lastX=low.x;lastZ=low.z;eye=lower
  }
  return k
}
export function aimOnFoot(camera,model,shadowRef,motion,nx,nz,surface,EYE_Y,HEAD_Y,framing,spring,rawDt,dt,sy,cy,yaw,portrait,inspecting,focus,s,pitchRef,sz){
  // Sit at the same visual anchor as the body, without teleporting the feet.
  const {seat,weight,eyeOffset,lean,slide,slideJump}=gesturePose
  const ax=seat?nx+(seat.x-nx)*weight:nx
  const az=seat?nz+(seat.z-nz)*weight:nz
  const base=seat?surface+(seat.floor-surface)*weight:surface
  const ground=cameraFloorAt(ax,az,base)+motion.height*(seat&&!motion.air?1-weight:1)
  const ridingDrop=rider.active?.046+.17*(EYE_Y-.33):0
  const drop=ridingDrop+slide*Math.max(0,EYE_Y-.172)+.01*Math.abs(lean)+.048*slideJump
  const head=ground+EYE_Y+eyeOffset-drop
  const tilt=framing.reduce.matches?0:lean*.19
  if(shadowRef.current){
    const shadow=shadowRef.current
    shadow.visible=!s.ride&&(phoneLens.active?phoneLens.selfie:s.camMode!=='first')
    const lift=motion.air?motion.height:0
    shadow.position.set(ax,base+motion.height-lift+.004,az)
    shadow.material.opacity=.64/(1+lift*5)
    shadow.scale.setScalar(1+lift*.7)
  }
  const offset=spring.step(rawDt)
  if(inspecting||phoneLens.active||s.ride||s.camMode==='overlook')footLook.reset()
  const freeLook=stepFootLook(rawDt,pitchRef.current,s.camMode==='first')
  const lookYaw=yaw+offset.x+phoneLens.yaw+freeLook.yaw
  const self=phoneLens.active&&phoneLens.selfie
  if(phoneLens.active&&!self){
    phoneLens.basePitch=pitchRef.current
    phoneLens.pitch=THREE.MathUtils.clamp(phoneLens.pitch,-1.45-phoneLens.basePitch,1.45-phoneLens.basePitch)
  }
  // 第一人称切回第三人称时基础俯仰可能超出环绕范围，这里只按当前机位夹取，
  // 下一次拖动时 tiltPitch 会把存储值收回范围。画面过渡由 settlePitch 负责。
  const [low,high]=footPitchRange(s.camMode)
  const manual=THREE.MathUtils.clamp(pitchRef.current+freeLook.pitch,low,high)
  // 边界处回弹余量也归零，避免抵住限位时弹簧吃掉反向的第一像素。
  const rebound=offset.y*Math.max(0,Math.min(1,(high-manual)/.24,(manual-low)/.24))
  const pitch=phoneLens.active&&!self?pitchRef.current+phoneLens.pitch:manual+rebound
  if(inspecting||phoneLens.active||s.camMode!=='third'||s.ride||rider.active)framing.bench=null
  const phoneFov=phoneLens.active?responsiveFov(self?48:quality.fov,camera.aspect):0
  const photo=self||inspecting?photoOrbit(self?phoneLens:null,portrait,dt,camera.aspect,phoneFov,
    head,EYE_Y,!seat&&!eyeOffset&&!drop&&!s.ride&&!rider.active):null
  // 交换名片过场只收窄视角做推近，机位不动；减少动态效果时完全不推。
  const push=gesturePose.cutscene&&!framing.reduce.matches&&!inspecting&&!phoneLens.active?1:0
  framing.push=push||framing.push>.002?(framing.push||0)+(push-(framing.push||0))*(1-Math.exp(-3.6*Math.min(rawDt,.1))):0
  const fov=(Math.min(100,phoneFov*phoneLens.zoom)||(inspecting?42-12*portrait.zoom:
    responsiveFov(s.camMode==='first'?quality.fov:Math.min(85,55+(quality.fov-72)*.6),camera.aspect)))*(1-.17*framing.push)
  if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
  const speaker=gesturePose.streetCardOpen&&gesturePose.streetSpeaker
  const talk=speaker||framing.street?conversationFrame(framing,speaker,dt,s.camMode,
    lookYaw,pitch,ax,az,head,base,
    inspecting||phoneLens.active||s.panel||s.ride||rider.active||s.camMode==='overlook'||seat||
      motion.air||motion.stun||motion.respawn||gesturePose.wheelOpen||slide||slideJump,
    sz.moving||lean||focus||freeLook.yaw||freeLook.pitch,clipCamera):null
  if(self&&phoneLens.guest?.aim(camera,{ax,az,base,head,yaw:sz.yaw,lens:phoneLens,model}))return
  if(self&&phoneLens.pair?.started&&phoneLens.pair.aim?.(camera,{
    ax,az,base,height:s.appearance?.height,yaw:seat?.yaw??sz.yaw,lens:phoneLens,clip:clipCamera,
  }))return
  if(photo){
    const {distance,anchor,angle}=photo
    const orbit=self?(seat?seat.yaw:sz.yaw)+phoneLens.yaw:portrait.azimuth
    const r=distance*Math.cos(angle)
    _desiredCam.set(ax+Math.sin(orbit)*r,anchor+Math.sin(angle)*distance,az+Math.cos(orbit)*r)
    const reach=clipCamera(camera,ax,az,anchor,_desiredCam,base)
    if(reach*distance<.115){
      // 贴墙时优先寻找同侧空位，避免把摄像机推进人物头部。
      for(const offset of [.6,-.6,1.15,-1.15,1.57,-1.57,2.16,-2.16,Math.PI]){
        _desiredCam.set(ax+Math.sin(orbit+offset)*r,anchor+Math.sin(angle)*distance,az+Math.cos(orbit+offset)*r)
        if(clipCamera(camera,ax,az,anchor,_desiredCam,base)*distance>=.115)break
      }
    }
    camera.lookAt(ax,anchor,az)
  } else if (phoneLens.active) {
    camera.position.set(ax,head,az)
    camera.rotation.set(pitch,lookYaw,0)
  } else if (s.camMode === 'overlook') {
    const radius = 14 * Math.cos(pitch)
    const h = 3.7 + 14 * Math.sin(Math.max(.05,-pitch))
    camera.position.set(nx + sy * radius,h,nz + cy * radius)
    camera.lookAt(nx - sy*6,.8,nz - cy*6)
  } else if (s.camMode === 'first') {
    // 第一人称：相机即眼睛
    camera.position.set(ax+cy*lean*PEEK,head,az-sy*lean*PEEK)
    camera.rotation.set(pitch, lookYaw, -tilt)
  } else {
    // 第三人称：绕头部 pivot 的球轨道，距离 1.55u，看向头部
    const shot=framing.bench||seat?benchFrame(framing,seat,dt,camera.aspect,fov,lookYaw,pitch,ax,az):null
    const w=shot?.weight||0
    const around=shot?lookYaw+w*shot.yaw:lookYaw
    const angle=shot?pitch+w*shot.pitch:pitch
    const px=shot?ax+w*(shot.x-ax):ax,pz=shot?az+w*(shot.z-az):az
    const cp = Math.cos(angle), sp = Math.sin(angle)
    // 视线方向（与旋转顺序 YXZ 的相机前向一致）
    const vx = -Math.sin(around)*cp, vy=sp, vz=-Math.cos(around)*cp
    const arm=CAM_DIST-.61*focus-(rider.active?.32:0)
    const reachToPlayer=shot?arm+w*(shot.arm-arm):arm
    const target=HEAD_Y+ground-.06*focus+eyeOffset-drop*.70
    const anchor=shot?target+w*(shot.y-target):target
    _desiredCam.set(px-vx*reachToPlayer+cy*lean*.13,anchor-vy*reachToPlayer,pz-vz*reachToPlayer-sy*lean*.13)
    if(talk)shoulder(talk,_desiredCam,ax,az,head,lookYaw)
    // 仰视时镜臂会转到地面以下。沿同一条环绕射线把镜臂收短到离地 .07u，
    // 镜头贴着地面向人物靠近，视线仍然穿过人物头部，人物始终在画面里。
    const floor=ground+.07
    if(_desiredCam.y<floor){
      const room=anchor-floor
      const short=vy>1e-3&&room>0?Math.max(.12,Math.min(reachToPlayer,room/vy)):reachToPlayer
      _desiredCam.set(px-vx*short+cy*lean*.13,Math.max(floor,anchor-vy*short),pz-vz*short-sy*lean*.13)
      if(talk)shoulder(talk,_desiredCam,ax,az,head,lookYaw)
    }
    // 相机不再用 dt 对鼠标输入做二次平滑，拖动与平移均在当前帧生效。
    const reach=followReach(camera,px,pz,anchor,_desiredCam,base,ground)
    if(model&&(reach<.18||(talk&&Math.hypot(camera.position.x-ax,camera.position.z-az)<.115)))model.visible=false
    camera.lookAt(px+cy*lean*PEEK,anchor,pz-sy*lean*PEEK)
    if(talk)lookAtSpeaker(talk,camera,lookYaw,pitch)
    if(tilt)camera.rotateZ(-tilt*.18)
  }

}
