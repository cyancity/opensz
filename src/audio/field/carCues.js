import {drive,onDrive} from '../../drive/store.js'

// The street field player owns gesture approval, clips, voices and mixer routing.
// The engine can signal a start without importing the shared AudioContext factory.
const players=new WeakMap()
let seat=null

function leave(){
  seat?.off()
  seat?.active?.stop?.()
  seat=null
}

export function registerCarCues(ctx,player){
  players.set(ctx,player)
  // A resumed tab may regain audio after the vehicle has already started.
  // Prepare its horn, but never replay an ignition from before the gesture.
  const active=seat?.active
  if(active?.ctx===ctx)active.stop=player.begin(seat.vehicle,false)
  return ()=>{
    if(players.get(ctx)!==player)return
    players.delete(ctx)
    if(seat?.active?.ctx===ctx){
      seat.active.stop?.()
      seat.active.stop=null
    }
  }
}

export function enterCarAudio(ctx,profile,ambient){
  const v=drive.vehicle
  if(!ambient||drive.mode!=='drive'||v?.kind!=='car'||v.spec?.bike||!v.driving||v.paused||v.condition===0)return
  // Opening a menu suspends EngineSound.start/stop. Only a real seat change
  // can arm another starter sound, including leaving and re-entering one car.
  const fresh=seat?.vehicle!==v
  if(fresh){
    leave()
    seat={vehicle:v,off:onDrive(()=>{
      if(drive.vehicle!==v||drive.mode!=='drive')leave()
    })}
  }
  const ignite=fresh&&profile.kind==='ice'&&v.spec?.electric===false
  const active={ctx,stop:players.get(ctx)?.begin(v,ignite)}
  seat.active=active
  return ()=>{
    if(seat?.active!==active)return
    active.stop?.()
    seat.active=null
  }
}

export function tryCarHorn(ctx,v){
  return v?.kind==='car'&&v===seat?.vehicle&&seat.active?.ctx===ctx&&
    players.get(ctx)?.horn()===true
}
