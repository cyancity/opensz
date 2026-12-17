import {LIFT_MIN_SPEED} from '../cycling/dynamics.js'

// Only a walking player can board a bike. Drive keeps mode="walk"
// while riding so that the street orbit and foot camera remain intact.
export const onBike=d=>d.mode==='walk'&&!d.vehicle&&!!d.bicycle
export const bikeNearby=sz=>sz.nearVehicleState?.kind==='bicycle'
export function boardingHint(sz,touch){
  return {action:touch?'骑车':'F 骑车',title:sz.nearVehicle||'共享单车'}
}

// Mirror the physical lift envelope in cycling/dynamics.js. The cycling
// controller still owns the actual key edge and decides at physics time.
export function liftReason(rider){
  if(rider?.stopping)return '停车中'
  if(rider?.brake)return '先松刹车'
  if(rider?.liftTime||rider?.lift||rider?.liftHeld)return '稍后再试'
  return rider?.speed>=LIFT_MIN_SPEED?'':'4 km/h 以上'
}

export function rideReadout({speed,distance,brake,stopping,lift,overTime}){
  const m=Number.isFinite(distance)?Math.max(0,Math.round(distance)):0
  const kph=Number.isFinite(speed)?Math.round(Math.abs(speed)*3.6):0
  const trip=m<1000?m+' 米':(m/1000).toFixed(2)+' 公里'
  const deg=Number.isFinite(lift)?Math.round(lift*180/Math.PI):0
  const state=stopping?'停车中':brake?'刹车':lift>.01?(overTime>0?'偏高 ':'翘头 ')+deg+'°':speed<-.01?'推车':''
  return {kph:String(kph),trip,state}
}

// Read mutable street physics directly into isolated text nodes. No timer
// while dismounted, backgrounded or viewing a menu. Never write a game state.
export function watchRide(root,rider,doc=document,clock=globalThis){
  const speed=root.querySelector('.sz-ride-kph b')
  const distance=root.querySelector('.sz-ride-distance')
  const mode=root.querySelector('.sz-ride-state')
  let timer,previous={}
  function sample(){
    const next=rideReadout(rider)
    if(previous.kph!==next.kph)speed.textContent=next.kph
    if(previous.trip!==next.trip)distance.textContent=next.trip
    if(previous.state!==next.state)mode.textContent=next.state
    previous=next
  }
  function sync(){
    clock.clearInterval(timer)
    if(doc.hidden)return
    sample()
    timer=clock.setInterval(sample,1000/12)
  }
  sync()
  doc.addEventListener('visibilitychange',sync)
  return ()=>{
    clock.clearInterval(timer)
    doc.removeEventListener('visibilitychange',sync)
  }
}
