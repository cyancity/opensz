import {slideStep,startSlide} from './slideAxle.js'
import {feel} from './feel.js'
import dimensions from '../cars/studio/dimensions.json' with {type:'json'}
import {getEngineProfile} from '../audio/engine/profiles.js'
import {LIMP_KMH} from '../sz3/carCondition.js'
import {advanceTransmission,clutchRpm,resetTransmission} from './transmission.js'

// Parameters and provenance: docs/audio-credits.md. Distances in metres,
// velocities in m/s except kph, mass in kg, wheels in metres, power in kW.
const hundred=100/3.6
// A second published acceleration checkpoint constrains the high-speed tail.
// Evija's factory claim is an upper bound (<10 s), so 9.9 s is a simulation target.
// The city crossover is the dual-motor trim. Only these four street
// chassis can sustain rear-axle power oversteer in the arcade handling model.
const rearDrive=new Set(['gpt-992-gt3','gpt-964-rs','gpt-emira','gpt-m4-f82'])
const splits=new Map([
  ['gpt-992-gt3',[200,10.8]],['gpt-aventador-svj',[200,8.6]],['gpt-evija',[300,9.9]],
])

function vehicle(id,sound,seconds,kph,massKg,brakeM,kw,gears,finalDrive,smokeZ,launchRpm=4000){
  const {kind,rpm,shift}=getEngineProfile(sound)
  const [length,width,height,axle,rearZ,front,rear]=dimensions[id]
  const radius=rear[2]*.0127+rear[0]*rear[1]*.00001
  const frontRadius=front[2]*.0127+front[0]*front[1]*.00001
  const electric=kind==='ev',bike=length<2500
  const revPerMeter=60*finalDrive/(2*Math.PI*radius)
  const gearRpm=gears.map(g=>g*revPerMeter)
  const redSpeeds=gearRpm.map(g=>rpm.redline/g)
  const shiftCut=(shift?.cutMs||0)/1000
  const top=kph/3.6
  // Estimate power delivered to the road. Rider mass is significant for bikes.
  const wattsPerKg=kw*1000*(electric?.92:.86)/(massKg+(bike?75:0))
  const drive=bike?'bike':rearDrive.has(id)?'rwd':id==='city-hatch'?'fwd':'awd'
  const spec={id,sound,drive,seconds,kph,massKg,brakeM,kw,electric,bike,gears:Object.freeze(gears),finalDrive,
    wheelbase:axle*.001,width:width*.001,height:height*.001,length:length*.001,radius,frontRadius,smokeZ,top,wattsPerKg,
    // Game approximation: centred mass, centre height proportional to body
    // height. Use the actual axle span, not one brake force for all models.
    rearShare:1+rearZ/axle,transfer:height*(bike?.48:.4)/(axle*9.81),
    gearRpm:Object.freeze(gearRpm),redSpeeds:Object.freeze(redSpeeds),idle:rpm.idle,redline:rpm.redline,
    shiftCut,launchRpm:electric?0:launchRpm,stopAccel:hundred**2/(2*brakeM),traction:0,dragFit:0}
  // Fit traction once, including the automatic shifts below 100 km/h.
  const moving=seconds-shiftCut*redSpeeds.slice(0,-1).filter(v=>v<hundred).length
  let low=.1,high=16
  for(let k=0;k<18;k++){
    spec.traction=(low+high)*.5
    let time=0
    for(let j=0;j<48;j++)time+=(hundred/48)/pull(spec,(j+.5)*hundred/48)
    if(time>moving)low=spec.traction
    else high=spec.traction
  }
  if(splits.has(id)){
    const [endKph,endTime]=splits.get(id)
    const end=endKph/3.6,step=(end-hundred)/64
    const shifts=redSpeeds.slice(0,-1).filter(v=>v>=hundred&&v<end).length
    let base=0,weight=0
    for(let j=0;j<64;j++){
      const speed=hundred+(j+.5)*step
      const dt=step/pull(spec,speed)
      base+=dt
      weight+=dt*ramp(speed)
    }
    spec.dragFit=(endTime-seconds-shiftCut*shifts-base)/weight
  }
  return Object.freeze(spec)
}

const ramp=speed=>Math.min(1,Math.max(0,(speed-hundred)*.12))
function pull(p,speed){
  // Tractive limit at launch, power limit at high speed, rolling off at vmax.
  const power=p.wattsPerKg/Math.max(1,speed)
  return Math.min(p.traction,power)*Math.max(0,1-(speed/p.top)**3)/(1+p.dragFit*ramp(speed))
}

const catalog=[
  vehicle('city-hatch','fit-spoon',9.2,185,1110,39,96,[3.46,1.87,1.32,1.03,.85,.73],4.62,1.31),
  vehicle('city-crossover','modely-ev',6.9,217,1925,38,220,[1],9.0,-1.24),
  vehicle('gpt-964-rs','964-flat6',5.3,260,1220,36,191,[3.154,1.895,1.407,1.086,.868],3.44,-1.57),
  vehicle('gpt-992-gt3','gt3-arrow',3.1,318,1435,31.5,375,[3.75,2.38,1.72,1.34,1.11,.96,.84],4.19,-1.67),
  vehicle('gpt-aventador-svj','svj',2.8,351,1525,30,566,[3.909,2.438,1.81,1.458,1.185,.967,.844],3.54,-1.29),
  vehicle('gpt-revuelto','revuelto',2.5,351,1772,30,747,[3.91,2.53,1.93,1.54,1.27,1.07,.9,.78],3.95,-1.34),
  vehicle('gpt-emira','emira-v6',4.3,290,1458,34,298,[3.538,1.913,1.407,1.091,.969,.78],3.78,-1.23),
  vehicle('gpt-evija','evija-ev',2.9,350,1894,31,1500,[1],6.6,-1.3),
  vehicle('gpt-m4-f82','m4-f82',4.1,250,1537,33.5,317,[4.806,2.593,1.701,1.277,1,.844,.671],3.462,1.48),
  vehicle('gpt-r1m','r1m-akra',3,299,202,39,147,[2.6,2.176,1.842,1.578,1.38,1.25],1.634*2.562,.12,6300),
  vehicle('gpt-r6','r6-akra',3.4,260,190,40,87.1,[2.583,2,1.667,1.444,1.286,1.15],2.073*2.813,.12,7000),
  vehicle('gpt-s1000rr','s1000rr-akra',3.1,303,197,38,154,[2.647,2.091,1.727,1.5,1.36,1.261],1.652*2.706,.12,6500),
]
export const VEHICLE_SPECS=Object.freeze(Object.fromEntries(catalog.map(p=>[p.id,p])))
const bySound=new Map(catalog.map(p=>[p.sound,p]))
export function specFor(model,kind='car'){
  // Street duplicates and workshop trials have unique IDs but inherit the engine.
  const spec=Object.hasOwn(VEHICLE_SPECS,model?.id)?VEHICLE_SPECS[model.id]:bySound.get(model?.sound)
  return spec??VEHICLE_SPECS[kind==='moto'?'gpt-r1m':'city-hatch']
}

function selectGear(v,p,speed,dt){
  v.shiftLeft=Math.max(0,v.shiftLeft-dt)
  let gear=Math.max(1,v.gear)
  if(v.speed<-.1 || (v.speed<=0&&v.brake&&!v.throttle&&!v.hold&&!v.handbrake&&!v.launchStopped)){
    v.gear=-1
    v.manual=false
    v.shiftLeft=0
    return
  }
  if(v.manual)return
  if(speed<.6){gear=1;v.shiftLeft=0}
  else if(!v.shiftLeft){
    // Wide hysteresis avoids gear hunting when cruising at a threshold.
    // 后轮打滑时先到红线。结合车速升二挡，收油时等轮速和车速都降下来再退挡。
    const slide=v.axle?.active&&!v.handbrake&&gear<=2
    const first=p.redSpeeds[0],tune=feel.slide
    const spinning=slide&&gear===1&&speed>first*tune.shiftSpeed&&v.axle.spin>first*tune.shiftRpm
    const staySecond=slide&&gear===2&&(speed>first*tune.downSpeed||v.axle.spin>first)
    if(gear<p.gears.length&&(speed>=p.redSpeeds[gear-1]||spinning)){
      gear++
      v.shiftLeft=p.shiftCut
    }else if(gear>1&&!staySecond&&speed<p.redSpeeds[gear-2]*.79){
      gear--
      v.shiftLeft=p.shiftCut*.75
    }
  }
  v.gear=gear
}


export function advancePowertrain(v,dt,slide=false,steer=0){
  const p=v.spec
  if(v.condition===0){
    resetTransmission(v)
    v.engineTime=v.coldStart=0
    v.gear=v.speed=v.vx=v.vz=v.engineRpm=v.rpm=v.shiftLeft=v.lastAccel=0
    v.handbrake=true
    return
  }
  const previous=v.speed, speed=Math.abs(previous)
  advanceTransmission(v,p,dt)
  selectGear(v,p,speed,dt)
  if(slide){
    if(!v.axle.active)startSlide(v)
    slideStep(v,dt,steer)
    return
  }
  let amount=0
  if(v.handbrake){
    // Locking the rear axle overrides drive/reverse. Braking transfers load
    // off the rear in forward travel and onto it in reverse. Solve for the
    // rear-only deceleration, then let the service brake use the front too.
    const sign=Math.sign(previous)
    const grip=p.stopAccel*.94
    const rear=grip*p.rearShare/(1+sign*grip*p.transfer)
    const scrub=(v.pivot||0)*Math.min(4,speed*.32)
    const decel=Math.min(p.stopAccel,rear+.9+speed*speed*.00052+scrub)
    amount=-sign*Math.min(speed/dt,decel+(p.stopAccel-decel)*v.brake)
  }else if(v.brake&&(previous>0||v.hold||v.launchStopped||v.throttle)||v.throttle&&previous<0){
    // Reach a definite standstill before switching from braking to reverse.
    amount=-Math.sign(previous)*Math.min(p.stopAccel*(v.brake||v.throttle),speed/dt)
  }else if(v.throttle){
    const open=Math.max(0,1-v.shiftLeft/dt)
    // The ordinary full-throttle curve is already calibrated to peak grip.
    // Launch holds that limit through clutch engagement, never adding power.
    amount=pull(p,speed)*(v.launchDrive?1:v.throttle)*open*(v.limp?.48:1)
    if(v.manual&&v.gear>0){
      const red=p.redSpeeds[v.gear-1]
      // Tall gears pull more slowly below the torque band. A locked low
      // gear meets the limiter without removing a collision impulse.
      amount*=Math.min(1,(p.redSpeeds[0]+speed*1.65)/red)
      amount=Math.min(amount,Math.max(0,(red-previous)/dt))
    }
  }else if(v.brake){
    amount=-Math.min(4,p.traction*.65)*v.brake
  }else{
    const rolling=p.electric?2.3:1.36
    amount=-Math.sign(previous)*Math.min(rolling+.00052*speed*speed,speed/dt)
  }
  const max=v.limp?Math.min(LIMP_KMH/3.6,p.top):p.top
  v.speed=Math.min(max,Math.max(p.bike?-4:-9,previous+amount*dt))
  if(v.speed>max-.12&&v.throttle>.9&&!v.brake&&!v.handbrake&&(!v.manual||p.redSpeeds[v.gear-1]>=max))v.speed=max
  if(v.handbrake?Math.abs(v.speed)<1e-5:(v.hold||v.launchStopped)&&v.brake&&Math.abs(v.speed)<.02){
    v.speed=v.vx=v.vz=v.yawRate=0
    if(!v.manual)v.gear=1
  }
  if(Math.abs(v.speed)<.00001||(!v.throttle&&!v.brake&&!v.handbrake&&Math.abs(v.speed)<.12))v.speed=0
  v.lastAccel=(v.speed-previous)/dt
  v.rearLoad=Math.max(.18,Math.min(.82,p.rearShare+v.lastAccel*p.transfer))

  const mechanical=Math.abs(v.speed)*p.gearRpm[Math.max(1,v.gear)-1]
  const clutch=clutchRpm(v,p)
  v.engineRpm=Math.min(p.redline,Math.max(mechanical,clutch))
  v.rpm=.15+.85*(v.engineRpm-p.idle)/(p.redline-p.idle)
}
