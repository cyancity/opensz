// Metres, seconds, radians. Positive yaw and positive local X both mean left.
import {resetHandTurn} from './handTurn.js'
import {roadRack,roadSteering} from './roadSteering.js'
import {feel,roadResponse} from './feel.js'
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const wrap=a=>a>Math.PI?a-2*Math.PI:a< -Math.PI?a+2*Math.PI:a
function rise(value,low,high){
  const t=clamp((value-low)/(high-low),0,1)
  return t*t*(3-2*t)
}

export function clearSkid(v){
  resetHandTurn(v)
  v.spinExtra=0
  v.skidIntensity=v.rearLock=v.handTime=v.driftAngle=v.slip=0
  v.drifting=false
}

// A parking brake locks the rear tyres, not the front axle. Steering creates
// yaw while the velocity heading lags. Keep one speed magnitude for the HUD,
// friction and actual movement so rotating a car cannot generate energy.
export function advanceHandling(v,dt,steerIn,priorSpeed,steerSpeed,maxSteer){
  const bike=v.kind==='moto',speed=Math.abs(v.speed),p=v.spec
  const previousLock=v.rearLock
  const hand=v.handbrake&&v.driving&&v.condition>0
  v.handTime=hand?v.handTime+dt:0
  v.rearLock=hand?Math.min(1,previousLock+dt/(.05+.06*v.rearLoad)):previousLock*Math.exp(-10*dt)
  if(v.rearLock<.004||!v.driving||!v.condition)v.rearLock=0
  // Powered slip is integrated entirely by slideAxle. Only a parking
  // brake pivot can add yaw here, even on the first frame after a slide.
  const lock=(previousLock+v.rearLock)*.5
  const action=v.pivot||0
  const loose=lock*((1-action)*rise(v.speed,3.6,9)+action*rise(v.speed,1.8,5))*(bike?.42:1)
  const high=rise(speed,19,38)
  const counter=(loose>0||v.drifting)&&steerIn*v.driftAngle<-.018
  const previousSteer=v.steer
  // A zero steering rate asks the reverse guide to hold the measured angle.
  const ordinaryRoad=!bike&&v.driving&&!v.autoDriving&&!v.hold&&
    !hand&&!lock&&!action&&!v.drifting&&!v.kerb
  const road=ordinaryRoad?roadSteering(v,steerIn,maxSteer,steerSpeed>0?dt:0):null
  const boost=ordinaryRoad&&!road?roadResponse(speed):0
  const response=steerSpeed+boost*feel.road.rack+(counter?10:loose*3)+action*4
  const turning=road?.turning??(maxSteer+action*(.685-.28*high-maxSteer))
  v.steer=ordinaryRoad?road?.steer??roadRack(v,steerIn,turning,response,steerSpeed>0?dt:0):
    previousSteer+(turning*steerIn-previousSteer)*(1-Math.exp(-response*dt))
  v.wheelAngle=v.steer
  const yaw=v.yaw
  const oldRate=v.yawRate
  // A quick tug gives the turn a short impulse. Holding the brake bleeds
  // speed and settles the yaw response rather than winding it up indefinitely.
  const steering=(previousSteer+v.steer)*.5
  const geometric=v.speed*Math.tan(steering)/p.wheelbase
  const limit=Math.min(1.75,13/Math.max(1,speed))
  const unloading=clamp((p.rearShare-v.rearLoad)*4,0,.55)
  const pulse=hand?Math.exp(-1.9*Math.max(0,v.handTime-dt*.5-.29)):0
  const turn=counter?1:1+loose*((1.52+unloading-.49*high)*pulse-.62)
  // A driven front axle spends grip on acceleration when pulling out of
  // a handbrake skid. It cannot also deliver the full cornering force.
  const frontPull=!bike&&!hand&&p.drive!=='rwd'&&v.drifting?
    rise(v.throttle,.25,1)*rise(Math.abs(v.driftAngle),.08,.22):0
  const ordinary=clamp(clamp(geometric,-limit,limit)*turn*(1-.65*frontPull),-2.55,2.55)
  const rateLimit=Math.min(2.38,26/Math.max(1,speed))
  const washout=1-rise(steering*v.turnSweep>0?Math.abs(v.turnSweep):0,2.35,3.18)
  const target=ordinary+(clamp(geometric*1.1,-rateLimit,rateLimit)*washout-ordinary)*action
  const k=road?.yaw??(counter?14:9+boost*feel.road.yaw+loose*4)
  v.yawRate+=(target-oldRate)*(1-Math.exp(-k*dt))
  if(speed<.02)v.yawRate=0
  const rotation=speed<.02?0:(v.yawRate+oldRate)*.5*dt

  // Re-read the actual velocity after road contacts. In reverse the travel
  // direction is opposite the nose, which by itself is not a skid.
  const sign=Math.sign(priorSpeed)
  const moving=priorSpeed*v.speed>0&&v.vx*v.vx+v.vz*v.vz>.001
  const direction=moving?Math.atan2(v.vx*sign,v.vz*sign):yaw
  // A curb can redirect motion even at walking pace. Let that contact
  // angle decay naturally instead of snapping back into the barrier.
  const classic=(bike?.28:.62-.3*high)*(v.kerb&&speed>.12?1:rise(speed,.5,4))
  const limitAngle=Math.max(classic,action*rise(speed,.6,5)*(.82-.22*high))
  const maxSlip=Math.max(limitAngle,Math.abs(v.driftAngle))
  const previousAngle=clamp(wrap(yaw-direction),-maxSlip,maxSlip)
  const grip=bike?8:10
  const rate=road?.grip??(counter?10:grip+(1.25+.75*high-grip)*loose)
  const decay=Math.exp(-rate*dt)
  const beta=previousAngle*decay+rotation*(1-decay)/(rate*dt)
  // Bound the recovery force as well as yaw. Instant re-grip at a large
  // slip angle used to snap the entire velocity vector across the road.
  const maxTurn=dt*(14.5+1.5*loose)/Math.max(1,(speed+Math.abs(priorSpeed))*.5)
  const bend=clamp(previousAngle+rotation-clamp(beta,-maxSlip,maxSlip),-maxTurn,maxTurn)
  const requested=previousAngle+rotation-bend
  const angle=v.driftAngle=clamp(requested,-maxSlip,maxSlip)
  const actual=rotation+angle-requested
  if(angle!==requested)v.yawRate=actual/dt
  if(hand&&!bike)v.turnSweep+=actual
  v.yaw=wrap(yaw+actual)
  const travel=wrap(v.yaw-angle)
  v.velYaw=v.speed<0?wrap(travel+Math.PI):travel
  const x=Math.sin(travel),z=Math.cos(travel)
  v.vx=x*v.speed
  v.vz=z*v.speed
  // Mid-step distance preserves the configured service-braking distances.
  const ds=(priorSpeed+v.speed)*.5*dt
  v.x+=x*ds
  v.z+=z*ds

  const slip=Math.abs(angle)
  v.slip=slip/1.2
  v.drifting=!!v.driving&&v.speed>4&&(lock>.025||v.drifting&&slip>.18)&&slip>(v.drifting?.095:.16)
  const slide=v.drifting?rise(slip,.075,.44):0
  v.skidIntensity=Math.max(v.rearLock*rise(speed,1.6,12),slide*rise(speed,3,7))
}

// Spin each wheel around its own axle. An inner front tyre travels a shorter
// arc and steers farther than the outside one. A locked rear rim holds its
// angle while the front still rolls. The scalar angles also serve stand-ins.
export function advanceWheels(v,dt){
  const s=Math.sin(v.yaw),c=Math.cos(v.yaw)
  const longitudinal=v.vx*s+v.vz*c
  const side=v.vx*c-v.vz*s
  const rolling=1-v.rearLock
  v.wheelSpin+=longitudinal*dt/v.spec.frontRadius
  const driven=v.driveSlip||0
  v.rearWheelSpin+=(longitudinal*rolling+driven)*dt/v.spec.radius
  if(!v.wheels.length)return
  const tangent=Math.tan(v.wheelAngle),turn=tangent/v.spec.wheelbase
  for(let i=0;i<v.wheels.length;i++){
    const w=v.wheels[i],offset=w.x||0
    const angle=w.angle=w.front?Math.atan(tangent/Math.max(.6,1-offset*turn)):0
    const forward=longitudinal-v.yawRate*offset
    const velocity=w.front?forward*Math.cos(angle)+(side+v.yawRate*w.z)*Math.sin(angle):forward*rolling+driven
    const radius=w.r>.15&&w.r<.58?w.r:w.front?v.spec.frontRadius:v.spec.radius
    w.spin=(w.spin||0)+velocity*dt/radius
  }
}
