// 单位为米/秒。只取冲击法向速度，侧面轻擦不按车速全额计算。
// 最高车损 30 点，完整车况至少能承受 4 次分开的严重冲击。
export const REPAIR_MS=30000
export const LIMP_KMH=40

export function limitDamageSpeed(v){
  v.limp=v.condition>0&&v.condition<=30
  if(v.condition>30||v.condition==null)return
  const max=v.limp?LIMP_KMH/3.6:0
  const length=Math.hypot(v.vx,v.vz)
  if(length>max){
    v.vx*=max/length
    v.vz*=max/length
  }
  v.speed=Math.max(-max,Math.min(max,v.speed||0))
}

export function wearFor(speed){
  if(!Number.isFinite(speed)||speed<2.25)return 0
  return Math.min(30,Math.round(1+Math.pow(speed-2,1.18)*.71))
}
export function impactVehicle(v,speed,now=performance.now()){
  if(!v)return 0
  if(v.repairAt&&now>=v.repairAt)serviceVehicle(v,now)
  if(v.condition===0||now<(v.nextDamage??0))return 0
  const wear=Math.min(v.condition??100,wearFor(speed))
  if(!wear)return 0
  // A vehicle owns one deadline from the first damaging impact. Subsequent
  // scrapes and seat changes must not extend it or start a second timer.
  if(!v.repairAt||v.condition===100)v.repairAt=now+REPAIR_MS
  v.nextDamage=now+1350
  v.condition=(v.condition??100)-wear
  limitDamageSpeed(v)
  if(!v.condition){
    v.vx=v.vz=v.speed=v.yawRate=v.throttle=0
    v.engineRpm=v.gear=v.rpm=0
    v.handbrake=true
  }
  return wear
}
export function vehicleWarning(condition,touch=false){
  if(condition<=0)return touch?'自动检修中，可点下车':'自动检修中，可按 F 下车'
  if(condition<=30)return '限速 40 km/h，请靠边检修'
  if(condition<=50)return '车辆冒烟，请靠边检查'
  return ''
}
export function repairSeconds(v,now=performance.now()){
  if(!(v?.condition<100))return 0
  const left=v.repairAt?v.repairAt-now:REPAIR_MS
  return Math.ceil(Math.max(0,Math.min(REPAIR_MS,left))/1000)
}
export function repairProgress(v,now=performance.now()){
  if(!v?.repairAt)return v?.condition===100?1:0
  return Math.min(1,Math.max(0,1-(v.repairAt-now)/REPAIR_MS))
}
export function serviceVehicle(v,now=performance.now()){
  if(!(v.condition<100))return
  if(!v.repairAt){v.repairAt=now+REPAIR_MS;return}
  if(now>=v.repairAt){
    if(v.condition===0){
      v.gear=1
      v.handbrake=false
    }
    v.repairAt=0
    v.condition=100
    v.nextDamage=0
    v.limp=false
    v.pendingImpact=0
    v.impact=0
  }
}
