import {drive} from '../../drive/store.js'
import {autopilot,teleport} from '../script/autopilot.js'
import {getState,saveNow,set,sz,toast} from '../store.js'
import {stepDistance,taskStep} from './contracts.js'
import {moneyChange,yuan} from './economy.js'
import {isRestricted} from '../order/law.js'
import {motion} from '../contact.js'
import {quote} from './fares.js'
import {navigate} from './navigation.js'
import {safeSpot,radius} from '../collision/move.js'
import {sweepAt} from '../collision/world.js'
import {streetTerrain as walkable} from '../../maps/streetGrid.js'

const blocked=s=>isRestricted(s)||s.job||s.delivery||s.task?.until||drive.mode==='drive'||motion.stun||motion.respawn||s.hp<=0
export function boardRide(target,kind='metro'){
  const s=getState()
  if(s.ride||!target)return
  if(isRestricted(s)){toast('停驾期间可步行或查看路线');return}
  if(blocked(s)){toast('请先完成现场工作、配送或下车');return}
  const plan=quote(s,sz.pos,target,kind)
  if(!plan.available){toast('已在附近，步行即可到达');return}
  if(plan.fare>s.money){toast('余额不足，可选择免费步行');return}
  if(autopilot.active)autopilot.onTakeover?.()
  set({ride:plan,route:null,panel:'ride'})
}

function approach(plan){
  const {target,stop,kind,walk}=plan
  const [x,z]=target.pos
  if(plan.arrival)return safeSpot(x,z)
  if(kind==='metro'&&walk<=26)return safeSpot(...stop.pos)
  // 较长的站外接驳由过场压缩，到街口后保留最后一段真实行走。
  const length=kind==='metro'?6.5:2.65
  const a=Math.atan2(plan.from[1]-z,plan.from[0]-x)
  for(let d=length;d>=1.9;d-=1.25){
    for(let i=0;i<12;i++){
      const angle=a+i*Math.PI/6
      const px=x+d*Math.cos(angle),pz=z+d*Math.sin(angle)
      if(!walkable(px,pz)||sweepAt(x,z,px,pz,radius)<1)continue
      const p=safeSpot(px,pz)
      if(Math.hypot(px-p[0],pz-p[1])<.05)return p
    }
  }
  return safeSpot(x,z)
}

export function cancelRide(){
  if(getState().ride)set({ride:null,panel:null})
}
export function arrive(plan){
  const s=getState()
  if(s.ride!==plan||s.panel!=='ride')return
  if(blocked(s)||s.money<plan.fare||plan.discount&&!s.ridePass){
    cancelRide();toast('行程已取消，未扣费');return
  }
  const p=approach(plan),target=plan.target
  const yaw=plan.arrival?plan.stop.yaw:Math.atan2(p[0]-target.pos[0],p[1]-target.pos[1])
  sz.viewYaw=sz.travelYaw=yaw;sz.yaw=yaw+Math.PI
  sz.pos=p;teleport(...p)
  const label=plan.kind==='metro'?'地铁 · '+plan.stop.label:'打车 · '+target.name
  const charge=plan.fare?moneyChange(s,-plan.fare,label):{}
  const here=stepDistance(target,p)<1.85
  set({...charge,ridePass:plan.discount?false:s.ridePass,ride:null,route:null,
    panel:here&&taskStep(s)===target?'step':null,near:null,camMode:'third'})
  if(!plan.arrival&&!here)navigate(target)
  saveNow()
  toast(label+(plan.discount?' · 新人免单':' · −'+yuan(plan.fare))+(getState().route?'　步行带路中':''))
}
