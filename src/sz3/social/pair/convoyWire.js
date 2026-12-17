// Each nearby *simulated* car is one JSON-safe unsigned integer. The lane and
// slot identify a public deterministic model. No profiles, player cars, plates,
// road names, screen pixels or absolute coordinates are transmitted here.
export const LIMIT=71, REACH=18
// 42 s and 36 s signal cycles have a common repeat interval of 252 s.
export const REPEAT=252000
const clamp=(n,hi)=>Math.max(0,Math.min(hi,Math.round(n)))
const numeric=x=>Number.isSafeInteger(x)&&x>=0

// 12 bits lane & slot, 14 longitudinal, 9 lateral, 7 steering, 3 brake,
// 3 door, 5 speed. Arithmetic stays within 53 bits throughout.
export function packVehicle(id,delta,car){
  if(!numeric(id)||id>=4096||!Number.isFinite(delta)||Math.abs(delta)>REACH)return null
  if(!car||!Number.isFinite(car.shift+car.turn+car.brake+car.door+car.v)||
      Math.abs(car.shift)>1.59||Math.abs(car.turn)>.095)return null
  const offset=clamp(delta*400+8192,16383)
  const shift=clamp(car.shift*160+256,511)
  const turn=clamp(car.turn*500+64,127)
  const brake=clamp(car.brake*7,7),door=clamp(car.door*7,7)
  const speed=clamp(car.v*6,31)
  const n=(((((id*16384+offset)*512+shift)*128+turn)*8+brake)*8+door)*32+speed
  return numeric(n)?n:null
}

export function unpackVehicle(n){
  if(!numeric(n))return null
  const take=base=>{const v=n%base;n=Math.floor(n/base);return v}
  const v=take(32)/6,door=take(8)/7,brake=take(8)/7
  const turn=(take(128)-64)/500,shift=(take(512)-256)/160
  const delta=(take(16384)-8192)/400
  if(Math.abs(delta)>REACH||Math.abs(shift)>1.59||Math.abs(turn)>.095)return null
  return {id:n,delta,shift,turn,brake,door,v}
}
function own(data,key){
  const prop=Object.getOwnPropertyDescriptor(data,key)
  return prop?.enumerable&&Object.hasOwn(prop,'value')?prop.value:undefined
}
export function readConvoy(msg,frame) {
  if(!frame||!msg||typeof msg!=='object'||Array.isArray(msg)||
      Object.getPrototypeOf(msg)!==Object.prototype||Reflect.ownKeys(msg).length!==2||
      own(msg,'op')!=='convoy')return null
  const data=own(msg,'value')
  if(!Array.isArray(data)||Object.getPrototypeOf(data)!==Array.prototype||
      data.length<7||data.length>7+LIMIT||Reflect.ownKeys(data).length!==data.length+1)return null
  const ticket=[1,frame.id,frame.born,frame.nonce,frame.seq,frame.ms]
  if(!ticket.every((n,i)=>numeric(n)&&n===own(data,i)))return null
  const phase=own(data,6)
  if(!numeric(phase)||phase>=REPEAT)return null
  const cars=new Map()
  for(let i=7;i<data.length;i++){
    const car=unpackVehicle(own(data,i))
    if(!car||cars.has(car.id))return null
    cars.set(car.id,car)
  }
  return {phase,cars}
}
