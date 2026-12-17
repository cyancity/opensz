// Physics operates in metres. Street coordinates use 1u = 5m.
import {useMemo,useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import VehicleEffects from './motoring/VehicleEffects.jsx'
import ExhaustEffects from './motoring/ExhaustEffects.jsx'
import PlayerLights from './motoring/PlayerLights.jsx'
import Vehicle from '../drive/Vehicle.jsx'
import {drive} from '../drive/store.js'
import {sz,getState} from './store.js'
import {sampleRoadClock} from './qualityProbe/roadClock.js'
import {useDriver,takeDoorInput,parkIfRestricted} from './motoring/useDriver.js'
import {useFleet} from './motoring/useFleet.js'
import {summon,doors} from './motoring/access.js'
import {motion} from './contact.js'
import {vehicleFloor,showLocalFleet} from './motoring/streetSupport.js'
import {serviceVehicle} from './carCondition.js'

export default function SzDrive({night}) {
  const fleet=useRef(null)
  const driver=useDriver()
  const advanceRoad=useMemo(()=>(v,elapsed,clockMs)=>{
    driver.advance(v,elapsed,getState(),clockMs)
    parkIfRestricted(v,getState())
  },[driver])
  const {vehicles,ownedId,roster}=useFleet()

  useFrame(({clock}) => {
    const st=getState()
    showLocalFleet(fleet.current,st.panel)
    const fHit=takeDoorInput(st,drive.mode==='drive'&&!!drive.vehicle,motion,drive.bicycle||sz.nearVehicleState?.kind==='bicycle')
    if (!vehicles.length) return
    if(import.meta.env.DEV)sampleRoadClock(clock.elapsedTime)
    const now=performance.now()
    if(sz.requestCar)summon(vehicles,ownedId,st,now,roster)
    // ---- 1) 障碍圆跟随车辆现位置（6 次赋值，无分配）----
    for (let i = 0; i < vehicles.length; i++) {
      const e = vehicles[i]
      if(e.state.condition<100)serviceVehicle(e.state,now,e.state===drive.vehicle)
      if(e.state!==drive.vehicle||drive.mode!=='drive')e.state.groundY=vehicleFloor(e.state,false)
      e.circle.x = e.state.x
      e.circle.z = e.state.z
    }

    // ---- 2) 驾驶中车辆：楼体碰撞回退 + 世界边界钳制 ----
    const v = drive.vehicle
    if (v && drive.mode === 'drive') {
      parkIfRestricted(v,getState())
      v.groundY=vehicleFloor(v,true)
      sz.yaw=v.yaw
      if(v.group){
        v.group.position.set(v.x*.2,(v.y||0)*.2+v.groundY+(v.group.userData.bodyOffsetY||0),v.z*.2)
        v.group.rotation.y=v.yaw
      }
      // 驾驶中 sz.pos 跟随车辆：外卖送达/地点检测/存档都按车的位置算
      // （下车时步行位置从此处附近起算；世界边界由 physics v.bound 矩形钳制，无需重复）
      sz.pos[0] = v.x * 0.2
      sz.pos[1] = v.z * 0.2
    }

    // ---- 3) 步行玩家位置同步进 drive.player（米制，供生态内其他读取方）----
    drive.player.pos.x = sz.pos[0] * 5
    drive.player.pos.z = sz.pos[1] * 5

    doors(vehicles,ownedId,fHit,now)
  })

  // Visibility of a light changes the shader key of every lit surface.
  // Keep the exhaust light mounted at zero power during a passenger ride.
  return <>
    <group ref={fleet} name="街头 · 本地车辆">
      {vehicles.map(e=><Vehicle
        key={e.state.id}
        model={e.model}
        kind={e.kind}
        state={e.state}
        obstacles={e.obstacles}
        onStep={advanceRoad}
        worldScale={0.2}
      />)}
      <VehicleEffects/>
      <PlayerLights night={night}/>
    </group>
    <ExhaustEffects/>
  </>
}
