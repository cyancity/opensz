import {makeRide,hitRide} from './dynamics.js'
import {docks} from './docks.js'

// Ephemeral per-street checkout. We retain a single parked bike at the
// end of a ride, never change the user's property, balance or owned fleet.
export const rider=Object.assign(makeRide(),{
  active:false, dock:null, parked:null, request:null, stopping:false,
  color:0, distance:0, dt:0, revision:0, hold:0, look:null, liftToast:0,
})
export const riding=()=>rider.active
export const places=docks.map(dock=>({...dock,kind:'bicycle',condition:100}))
export function station(dock){
  return dock!==rider.dock?dock:rider.parked
}
export function nearBike(x,z,floor){
  let best=null,limit=.55*.55
  for(const home of places){
    const bike=station(home)
    if(!bike||Math.abs(x-bike.x)>.55||Math.abs(z-bike.z)>.55)continue
    const d=(x-bike.x)**2+(z-bike.z)**2
    if(d<limit&&Math.abs(floor-bike.y)<.04){limit=d;best=bike}
  }
  return best
}

export function touchesBike(x,z,r,foot=0){
  if(foot>.23)return false
  const pad=r+.21
  for(const home of places){
    const bike=station(home)
    if(!bike)continue
    const u=x-bike.x
    if(u>pad||u<-pad)continue
    const v=z-bike.z
    if(v>pad||v<-pad)continue
    const c=Math.cos(bike.yaw),s=Math.sin(bike.yaw)
    if(Math.abs(u*c-v*s)<.055+r&&Math.abs(u*s+v*c)<.173+r)return true
  }
  return false
}

export function checkOut(bike){
  const home=places.find(p=>p.id===bike?.id)
  if(!home||station(home)!==bike||rider.active)return false
  Object.assign(rider,makeRide(bike.yaw),{
    active:true,dock:home,parked:null,stopping:false,request:null,hold:0,liftToast:0,
    color:['#19bba2','#ffba27','#3987ed'].indexOf(home.color),distance:0,look:null,
  })
  rider.revision++
  return true
}
export function checkIn(point){
  rider.request=null
  if(!rider.active)return false
  rider.active=rider.stopping=false
  hitRide(rider)
  if(point){
    const [x,z,y]=point
    rider.parked={...rider.dock,x,z,y,yaw:rider.yaw}
  }else{
    rider.dock=rider.parked=null
  }
  rider.revision++
  return true
}
export function signalPose(){
  return rider.active?{lift:rider.lift,color:rider.color}:null
}
