import {useMemo,useEffect} from 'react'
import {drive,emitDrive} from '../../drive/store.js'
import {createVehicleState} from '../../drive/physics.js'
import {fleetBounds} from '../mapBoundary/travel.js'
import {streetTrialVehicle,usePreview} from '../../mods/session.js'
import {mergeStatic} from '../../perf/merge.js'
import {roadCarId} from '../life/economy.js'
import {streetCars} from '../avenue/streetFleet.js'
import {parkedObstacle} from './vehicleFootprint.js'
import {sz,useSz} from '../store.js'

// ---- 静态合批（szlook：单车 160~240 个小 mesh 是 sz 场景 draw call 爆炸的主因）----
// 车轮 pivot 与摩托运动件保持独立（转向/滚动/压弯动画），其余一律按材质合并。
// mergeStatic 把矩阵烘焙成相对 root 的局部坐标；把合并结果挂回 root 子级即还原世界变换。
function mergeInPlace(root) {
  let stats = null
  try {
    const r = mergeStatic(root)
    stats = r.stats
    // 隐藏被合并的原始 mesh（mergeStatic 跳过规则：instanced/skinned/不可见/noMerge 祖先链）
    root.traverse((obj) => {
      if (!obj.isMesh || !obj.visible) return
      if (obj.isInstancedMesh || obj.isSkinnedMesh) return
      let noMerge = false
      for (let p = obj; p && p !== root.parent; p = p.parent) {
        if (p.userData && p.userData.noMerge) { noMerge = true; break }
      }
      if (!noMerge) obj.visible = false
    })
    root.add(r.group)
  } catch { /* 合并失败则按原样渲染，不阻塞游戏 */ }
  return stats
}

function mergeVehicleVisuals(state) {
  const outer = state.group
  if (!outer) return
  try {
    // 1) 运动件标记跳过：车轮 pivot（含辐条/刹车盘整组）、摩托运动件
    if (Array.isArray(state.wheels)) {
      for (const w of state.wheels) {
        if (w && w.obj) w.obj.userData.noMerge = true
      }
    }
    // 2) 车身（含车内外全部静态件）按材质合并：~200 mesh → ~10
    mergeInPlace(outer)
    // 3) 每个车轮 pivot 内部再合并一轮（辐条等几十个小件 → 每材质 1 个），滚动动画不受影响
    if (Array.isArray(state.wheels)) {
      for (const w of state.wheels) {
        const pivot = w && w.obj
        if (!pivot) continue
        pivot.userData.noMerge = false // pivot 内部的 mesh 不再跳（noMerge 在祖先链上，根自身标记不影响子树检测：mergeStatic 从 obj 向上查，含 pivot 自身）
        mergeInPlace(pivot)
      }
    }
  } catch { /* 静默 */ }
}

export function useFleet(){
  // 车辆状态 + 障碍物（构建期一次性，允许分配）
  const ownedId=roadCarId(useSz())
  const trial=streetTrialVehicle(usePreview())
  const ordinary = useMemo(() => {
    const list = []
    for (const s of streetCars(ownedId)) {
      const {model}=s
      // u → 米：xm = xu × 5
      const state = createVehicleState(model, s.kind, s.x * 5, s.z * 5, s.yaw)
      state._px = state.x   // 上一帧位置（楼体碰撞回退用，米制）
      state._pz = state.z
      state.bound = fleetBounds
      list.push({ state, model, kind: s.kind })
    }
    return list
  }, [ownedId])
  const vehicles=useMemo(()=>{
    const list=ordinary.map(entry=>({...entry}))
    if(trial){
      const {model,position:p}=trial
      const state=createVehicleState(model,'car',p.x*5,p.z*5,p.yaw)
      Object.assign(state,{_px:state.x,_pz:state.z,_pyaw:p.yaw,bound:fleetBounds})
      list.push({state,model,kind:'car'})
    }
    // 保留 SzDrive 的 circle 接口，实际接触使用两车当下的姿态和标称尺寸。
    const bodies = list.map(({state})=>parkedObstacle(state))
    list.forEach((entry, i) => {
      entry.circle = bodies[i]
      // 每车预分配自己的障碍数组（排除自身），避免渲染期分配
      entry.obstacles = bodies.filter((_, j) => j !== i)
    })
    return list
  }, [ordinary,trial])

  // 挂载时注册进 drive.vehicles，卸载时清空；
  // 同帧把每辆车的静态件合并（Vehicle useMemo 已建好 group/车轮 pivot，先于本 effect 完成）
  useEffect(() => {
    for (const v of vehicles) if(v.state.group && !v.state.group.userData.cityMerged){
      mergeVehicleVisuals(v.state)
      v.state.group.userData.cityMerged=true
    }
    drive.vehicles = vehicles.map((v) => v.state)
    if(trial)sz.calledVehicle=vehicles.at(-1).state
    return () => {
      if(sz.calledVehicle?.id?.startsWith("mod-"))sz.calledVehicle=null
      drive.vehicles = []
      if (drive.vehicle) { drive.vehicle = null; drive.mode = 'walk'; emitDrive() }
      sz.nearVehicle = sz.nearVehicleState = null
    }
  }, [vehicles,trial])
  return {vehicles,ownedId}
}
