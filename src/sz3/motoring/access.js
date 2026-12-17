import {drive,emitDrive} from '../../drive/store.js'
import {canSummon} from '../avenue/streetFleet.js'
import {switchableCars} from '../life/economy.js'
import {rider,nearBike,touchesBike} from '../cycling/session.js'
import {sz,set,toast,getState} from '../store.js'
import {requestExit} from '../avenue/exitSpot.js'
import {motion,parkedAt,resetMotion} from '../contact.js'
import {blockedByTraffic} from '../avenue/mobileCollision.js'
import {repairSeconds,serviceVehicle} from '../carCondition.js'
import {parkingNear} from '../avenue/parking.js'
import {autopilot} from '../script/autopilot.js'
import {blockDriving,stopVehicle,blockedExitText,exitBrakeReady,releaseBlockedDriver} from './useDriver.js'
import {bayOccupied} from './vehicleFootprint.js'

const ENTER_R2=4*4  // street units, squared

function placeCar(v,x,z,yaw){
  stopVehicle(v)
  Object.assign(v,{x,z,_px:x,_pz:z,yaw,_pyaw:yaw,_planting:false,_curb:0,velYaw:yaw,
    steer:0,wheelAngle:0,impact:0,gear:1,shiftLeft:0,engineRpm:v.spec.idle,handbrake:false,
    paused:false,driving:false})
}

function boardCar(car){
  if(autopilot.active)autopilot.onTakeover?.()
  set({route:null,near:null,camMode:'third'})
  resetMotion()
  sz.calledVehicle=null
  drive.vehicle=car
  drive.mode='drive'
  sz.nearVehicle=sz.nearVehicleState=null
  emitDrive()
}

export function summon(vehicles,ownedId,st,now,roster){
  const request=sz.requestCar
  sz.requestCar=null
  if(!request||blockDriving(st)||st.panel||st.job||st.task?.until||st.ride||rider.active)return
  const swap=request.switchNow===true
  const id=swap?request.id:request
  if(swap){
    if(!switchableCars(st).some(c=>c.id===id))return
  }else if(drive.mode!=='walk'||!canSummon(id,ownedId))return
  const previous=drive.mode==='drive'?drive.vehicle:null
  const parked=vehicles.find(e=>e.model.id===id)
  const entry=parked??roster?.prepare(id)
  if(!entry||entry.state===previous)return
  const car=entry.state
  if(car.condition<100)serviceVehicle(car,now)
  if(car.condition===0){toast('车辆检修中 · '+repairSeconds(car,now)+' 秒后可用');return}
  if(previous){
    previous.onManualTakeover?.('driver')
    const {x,z,yaw}=previous
    // 已在街上的两辆车互换车位，避免重叠或同型号重复注册。
    if(parked)placeCar(previous,car.x,car.z,car.yaw)
    else stopVehicle(previous)
    placeCar(car,x,z,yaw)
  }else{
    const p=parkingNear(sz.pos,sz.viewYaw??-1.05,(x,z,r,bay)=>
      blockedByTraffic(x,z,r??.26)||(bay&&bayOccupied(bay,entry))||
      (r!==undefined&&parkedAt(x,z,r,0,car)),car)
    if(!p){toast('附近没有可用车位，请移到开阔处再试');return}
    placeCar(car,p.x*5,p.z*5,p.yaw)
    if(!swap){
      sz.calledVehicle=car
      sz.travelYaw=Math.atan2(sz.pos[0]-p.x,sz.pos[1]-p.z)
    }
  }
  if(!parked)roster.install(entry,previous)
  if(swap){
    boardCar(car)
    toast('已换车 · '+entry.model.name)
  }else{
    const name=id==='gpt-992-gt3'?'保时捷 911 GT3':id===ownedId?'常用车':'试驾车'
    window.dispatchEvent(new CustomEvent('sz-car-arrived',{detail:{vehicle:car,name}}))
  }
}

export function doors(vehicles,ownedId,fHit,now){
  const v=drive.vehicle
  const exitReady=exitBrakeReady(drive.mode==='drive'&&!rider.active?v:null,fHit,now)
  if(rider.active){
    sz.nearVehicle=sz.nearVehicleState=null
    if(fHit)rider.stopping=true
    return
  }
  // ---- 4) 上车/下车（F 键边沿；每帧无条件消费，防残留边沿在走近车时误触发上车）----
  if (drive.mode === 'walk') {
    // 找 4u 内最近车辆（车辆米制 → u）
    let best = null, bestD2 = ENTER_R2, bestName = null
    const px = sz.pos[0], pz = sz.pos[1]
    for (let i = 0; i < vehicles.length; i++) {
      const st = vehicles[i].state
      const dx = st.x * 0.2 - px, dz = st.z * 0.2 - pz
      const d2 = dx * dx + dz * dz
      if(st===sz.calledVehicle&&d2<ENTER_R2){best=st;bestName=vehicles[i].model.name;break}
      if (d2 < bestD2) { bestD2 = d2; best = st; bestName = vehicles[i].model.name }
    }
    const byBike=sz.nearVehicleState?.kind==='bicycle'
    const bike=best&&best===sz.calledVehicle?null:nearBike(px,pz,sz.stepFloor??.075)
    if(bike){
      sz.nearVehicle='共享单车 · '+bike.title
      const changed=sz.nearVehicleState!==bike
      sz.nearVehicleState=bike
      if(changed)emitDrive()
      if(fHit){
        if(autopilot.active)autopilot.onTakeover?.()
        rider.request=bike
        sz.calledVehicle=null
      }
      return
    }
    sz.nearVehicleState = best
    sz.nearVehicle = best ? (best.id===ownedId?'自有 · ':'试驾 · ')+bestName : null
    if(byBike)emitDrive()
    if (best && fHit) {
      if(blockDriving(getState()))return
      if(best.condition===0){toast('车辆故障，检修完成后可再次驾驶');return}
      boardCar(best)
    }
  } else {
    sz.nearVehicle = sz.nearVehicleState = null
    if (exitReady) {
      stopVehicle(v)
      const exit=requestExit(v,(x,z,r)=>blockedByTraffic(x,z,r)||parkedAt(x,z,r)||touchesBike(x,z,r),now)
      if(!exit.point){
        releaseBlockedDriver()
        toast(blockedExitText(exit))
        return
      }
      v._suspendedAt=null
      v.paused=v.driving=false
      if(v.condition<100)serviceVehicle(v,now,false)
      if(exit.rescue)toast('已在福田站安全下车，车辆留在原地')
      else if(v.condition<100)toast('自动检修 · '+repairSeconds(v,now)+' 秒后恢复，上车不影响进度')
      resetMotion()
      motion.invulnerable=Math.max(motion.invulnerable,1.2)
      const [ex,ez]=exit.point
      sz.pos[0] = ex
      sz.pos[1] = ez
      drive.player.pos.x = ex * 5
      drive.player.pos.z = ez * 5
      drive.vehicle = null
      drive.mode = 'walk'
      window.dispatchEvent(new Event('sz-controls-release'))
      emitDrive()
    }
  }
}
