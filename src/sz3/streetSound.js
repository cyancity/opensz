import {START,END,onAvenue} from './avenue/axis.js'
import {FUHUA} from './avenue/fuhuaTraffic.js'
import {fuhuaRoad} from './avenue/fuhuaRoad.js'
import {U_PER_METER} from './geo/scale.js'

// Match the avenue's 20 m roadside reach. Retain another 3 m on exit so
// small steering corrections do not repeatedly stop and restart the loop.
const reach=20*U_PER_METER, margin=3*U_PER_METER
const point={}
function byFlow(road,x,z,extra){
  if(!road||x<road.west-extra||x>road.east+extra)return false
  const pad=reach+extra
  if(z<road.zMin-pad||z>road.zMax+pad)return false
  const u=Math.max(road.west,Math.min(x,road.east))
  const middle=(road.centres.length-1)/2
  const radius=road.edge+pad
  return Math.abs(z-road.laneAt(u,-1,middle,point).z)<radius||
    Math.abs(z-road.laneAt(u,1,middle,point).z)<radius
}

export function nearStreetTraffic(x,z,wasNear=false){
  if(!Number.isFinite(x)||!Number.isFinite(z))return false
  const extra=wasNear?margin:0
  return (x>=START-extra&&x<=END+extra&&
    onAvenue(Math.max(START,Math.min(x,END)),z,reach+extra))||
    byFlow(fuhuaRoad,x,z,extra)||byFlow(FUHUA,x,z,extra)
}

// The field player owns gain ramps, clip cooldowns, settings and gesture unlock.
// Keep a scalar snapshot: both the car and the passenger pose mutate in place.
export function createStreetSampler({updateField,playField}){
  let active=false,vehicle=null,trip=null,passenger=false,waiting=false
  let lastX,lastZ,road=false,dark=false,next=0
  return function sample(ms,v,{ride,minute,panel},pos,view,visible){
    if(!visible){
      if(active)updateField({active:false})
      active=false
      return
    }
    const scenic=!!view||panel==='scenic'
    const buffering=scenic&&!view
    const night=minute<375||minute>=1125
    const changed=!active||v!==vehicle||ride!==trip||passenger!==scenic||waiting!==buffering
    const x=view?view.x:v?v.x*U_PER_METER:pos[0]
    const z=view?view.z:v?v.z*U_PER_METER:pos[1]
    const refresh=changed||ms>=next||night!==dark
    // Check movement at 1 m intervals even between regular ticks. Never
    // project the waiting passenger's parked avatar onto the remote road.
    const moved=Math.abs(x-lastX)+Math.abs(z-lastZ)>=U_PER_METER
    if(!refresh&&!moved)return
    let near=road
    if(changed||x!==lastX||z!==lastZ){
      // Keep the local loop through a door transition. A remote listener
      // starts with its own entry threshold, independent of the avatar.
      const retain=active&&road&&passenger===scenic
      near=!ride&&!buffering&&nearStreetTraffic(x,z,retain)
      lastX=x
      lastZ=z
    }
    if(!refresh&&near===road)return
    // Two checks per 250 ms field tick; spatial and cabin edges bypass it.
    next=ms+125
    const speed=ride||buffering||view?.stale?0:view?.speed??v?.speed??0
    updateField({active:true,inCar:!!v||!!ride||scenic,nearRoad:near,night,speed})
    if(active){
      if(vehicle!==v&&(vehicle||v)?.kind==='car')playField('car-door')
      if(trip!==ride&&ride?.kind==='metro')playField('metro')
    }
    active=true
    vehicle=v
    trip=ride
    passenger=scenic
    waiting=buffering
    road=near
    dark=night
  }
}
