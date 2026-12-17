import {pedestrianGround} from './walkSafety.js'
import {streetTerrain,XMIN,XMAX,ZMIN,ZMAX} from '../../maps/streetGrid.js'
import {driveSweep,solidAt,sweepAt} from '../collision/world.js'
import {canRideOver} from '../collision/grid.js'
import {SPAWN_POINT} from '../streetData.js'
import {onAvenue} from './axis.js'
import {halfWidth,halfLength} from '../motoring/vehicleFootprint.js'

// Match parkedAt's footprint and leave some space around the .071 u walker.
const radius=.078
const validGround=(x,z)=>x>XMIN+2&&x<XMAX-2&&z>ZMIN+2&&z<ZMAX-2&&streetTerrain(x,z)
const clear=()=>false
const candidates=[]
for(const side of [-1,1]){
  for(const across of [.35,.41,.49,.52,.55,.64,.72,.8,.91,1.05,1.22]){
    for(const along of [0,.14,-.14,.27,-.27,.39,-.39])candidates.push([across*side,along])
  }
  // Both doors may touch walls or traffic. Leave by either end of the car.
  for(const along of [.61,.72,.88,1.04,1.2]){
    for(const across of [0,.145,-.145,.285,-.285])candidates.push([across,along*side])
  }
}
// 车头为局部 +Z，左驾在 +X。同距先驾驶侧、再副驾，两侧受阻先看车尾。
candidates.sort(([a,b],[c,d])=>(a*a+b*b)-(c*c+d*d)||c-a||b-d)

function clearWay(x,z,dx,dz,edge,blocked){
  const px=x+dx,pz=z+dz,hit={}
  if(sweepAt(x,z,px,pz,radius,0,0,hit)<1){
    // Cars can straddle yielding shrubs. Allow only the portion already
    // under the body, never a hedge between the door and the walker.
    if(!hit.shape || !canRideOver(hit.shape) || driveSweep(x,z,px,pz,radius)<1 ||
      sweepAt(x+dx*edge,z+dz*edge,px,pz,radius)<1)return false
  }
  // Sample the path too, so a free far endpoint cannot jump a traffic lane,
  // another parked car or an unwalkable strip. Check a standing head as well.
  if(sweepAt(x+dx*edge,z+dz*edge,px,pz,.05,.32)<1)return false
  const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)*(1-edge)/radius))
  for(let i=0;i<=n;i++){
    const t=edge+(1-edge)*i/n,u=x+dx*t,v=z+dz*t
    if(!validGround(u,v)||blocked(u,v,radius))return false
  }
  return true
}

// A free capsule between a car and a wall can still be a trap. Require a
// short walk along the door or away from the car without crossing its body.
function canStep(px,pz,x,z,sy,cy,width,length,blocked){
  for(const sign of [-1,1])for(const forward of [true,false]){
    const dx=.16*sign*(forward?sy:cy),dz=.16*sign*(forward?cy:-sy)
    const u=px+dx,v=pz+dz
    if(Math.abs((u-x)*cy-(v-z)*sy)<width&&Math.abs((u-x)*sy+(v-z)*cy)<length)continue
    if(validGround(u,v)&&sweepAt(px,pz,u,v,radius)===1&&sweepAt(px,pz,u,v,.05,.32)===1&&
       !blocked(u,v,radius)&&!blocked(px+dx*.5,pz+dz*.5,radius))return true
  }
  return false
}

export function exitSpot(x,z,yaw,blocked=clear,vehicle=null){
  if(!Number.isFinite(x+z+yaw))return null
  const sy=Math.sin(yaw),cy=Math.cos(yaw)
  const width=halfWidth(vehicle)*.2+radius
  const length=halfLength(vehicle)*.2+radius
  let shoulder=null,road=null
  for(const [across,along] of candidates){
    const k=Math.max(Math.abs(across)/width,Math.abs(along)/length)
    if(k<=1)continue
    const dx=across*cy+along*sy,dz=along*cy-across*sy
    const px=x+dx,pz=z+dz
    const path=pedestrianGround(px,pz)
    const verge=!path&&!onAvenue(px,pz)
    if(!path&&(shoulder||(!verge&&road)))continue
    if(!validGround(px,pz)||solidAt(px,pz,radius)||!clearWay(x,z,dx,dz,1/k,blocked)||
      !canStep(px,pz,x,z,sy,cy,width,length,blocked))continue
    if(path)return [px,pz]
    if(verge)shoulder=[px,pz]
    else road=[px,pz]
  }
  return shoulder||road
}

function stationExit(v,blocked){
  const sy=Math.sin(v.yaw),cy=Math.cos(v.yaw)
  for(const d of [0,.28,.56,.85,1.2,1.8,2.4,3.1]){
    for(let i=0;i<(d?16:1);i++){
      const x=SPAWN_POINT.x+Math.cos(i*Math.PI/8)*d,z=SPAWN_POINT.z+Math.sin(i*Math.PI/8)*d
      // parkedAt ignores the vehicle until the driver actually gets out.
      if(Math.hypot(x-v.x*.2,z-v.z*.2)<.72)continue
      if(validGround(x,z)&&pedestrianGround(x,z)&&!solidAt(x,z,radius)&&
        !solidAt(x,z,.05,.32)&&!blocked(x,z,radius)&&
        canStep(x,z,v.x*.2,v.z*.2,sy,cy,halfWidth(v)*.2+radius,halfLength(v)*.2+radius,blocked))return [x,z]
    }
  }
  return null
}

// Never move the car. A second explicit action at the same blocked location
// confirms rescue. A newly clear door always wins over a remote transfer.
const requests=new WeakMap()
export function requestExit(v,blocked=clear,now=performance.now()){
  const x=v.x*.2,z=v.z*.2
  const point=exitSpot(x,z,v.yaw,blocked,v)
  const last=requests.get(v)
  requests.delete(v)
  if(point)return {point,rescue:false}
  if(last&&now>=last.at&&now-last.at<=8000&&Math.hypot(last.x-x,last.z-z)<.12){
    const safe=stationExit(v,blocked)
    if(safe)return {point:safe,rescue:true}
    requests.set(v,{at:now,x,z})
    return {point:null,unavailable:true}
  }
  requests.set(v,{at:now,x,z})
  return {point:null}
}
