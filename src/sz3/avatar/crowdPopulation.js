import {createRoster} from '../life/residents.js'
import {walkerStyle} from './crowd.js'
import {crowdPaths,resetPedestrian,residentStyle,trySpawn} from './crowdSteering.js'
import {createSupply} from './crowdSupply.js'
import {gesturePose} from './gestures.js'
import {phoneLens} from '../hand/state.js'

export const crowdLimits=[50,95,165,260]

export function freezePopulation(s){
  return !!(s.panel||s.portrait||s.ride||phoneLens.active||gesturePose.photo||
    gesturePose.id==='selfie'||gesturePose.wheelOpen||gesturePose.streetCardOpen)
}

export function createPopulation(CAND,safety){
  // 候选点空间索引（30u 网格）
  const CELL = 30
  const GRID = new Map()
  const cellKey = (cx, cz) => cx * 4096 + cz
  CAND.forEach((c, idx) => {
    const k = cellKey(Math.floor(c.x / CELL), Math.floor(c.z / CELL))
    let arr = GRID.get(k)
    if (!arr) { arr = []; GRID.set(k, arr) }
    arr.push(idx)
  })

  // 每个街景拥有独立的复用数组。
  const _scratch = [], _local=[], _block=[] // 重生候选收集（复用）

  // 收集玩家 radius 内的候选点下标到 _scratch（无则保持空）
  function gatherNear(px, pz, radius) {
    _scratch.length = _local.length = _block.length = 0
    const r2 = radius * radius
    const c0x = Math.floor((px - radius) / CELL), c1x = Math.floor((px + radius) / CELL)
    const c0z = Math.floor((pz - radius) / CELL), c1z = Math.floor((pz + radius) / CELL)
    for (let cx = c0x; cx <= c1x; cx++) {
      for (let cz = c0z; cz <= c1z; cz++) {
        const arr = GRID.get(cellKey(cx, cz))
        if (!arr) continue
        for (let i = 0; i < arr.length; i++) {
          const c = CAND[arr[i]]
          const dx = c.x - px, dz = c.z - pz
          const d2=dx*dx+dz*dz
          if (d2<=r2) _scratch.push(arr[i])
          if (d2<34*34) _block.push(arr[i])
          if (d2<9*9) _local.push(arr[i])
        }
      }
    }
    return _scratch
  }

  const supply=createSupply(CAND,crowdPaths),roster=createRoster(),point={}
  let walkers,active,px,pz,initial,time,minute,yaw
  function spawn(index,target=null,far=false){
    const n=walkers[index]
    const pool=index<8&&_local.length?_local:index<40&&_block.length?_block:_scratch
    for(let attempt=0;attempt<8;attempt++){
      const c=target??(pool.length?CAND[pool[Math.floor(Math.random()*pool.length)]]:CAND[Math.floor(Math.random()*CAND.length)])
      if(!trySpawn(point,c,safety,index,walkers,active,px,pz,initial,yaw))continue
      if(!initial&&!supply.safe(point))continue
      if(target&&attempt<5){
        const flow=supply.forward(point)
        if(far&&(initial&&index%2!==0?flow<0:flow>0))continue
        if(!far&&(flow<-.1||(point.x-px)**2+(point.z-pz)**2>3.95**2))continue
      }
      // Probe on scratch storage: a rejected replacement must leave the
      // original walker, its location and its generation untouched.
      Object.assign(n,point)
      n.keep=far?180:target?22:pool===_local?22:pool===_block?68:180
      n.fallback=!pool.length
      n.speed=.226+.143*Math.random()
      n.style=residentStyle(n,roster)??walkerStyle(index)
      resetPedestrian(n,index,minute)
      n.reservedUntil=target?time+(far?42:6):0
      return true
    }
    return false
  }
  function refresh(state,count,x,z,day,clock,viewYaw,camera,distance,frozen,walking){
    walkers=state.walkers
    active=count;initial=state.active===0;time=state.time
    px=x;pz=z;minute=clock;yaw=viewYaw
    // Raising the quality again may expose old, inactive slots with stale
    // locations or a resident already assigned to another live walker.
    if(!initial)for(let i=state.active;i<active;i++){
      const n=walkers[i]
      if(n.friendId==null)n.placed=false
    }
    if(!initial&&frozen)return
    supply.observe(camera,distance,x,z,viewYaw)
    gatherNear(px,pz,150)
    roster.begin(walkers,Math.min(active,state.active),day,minute)
    for(let i=0;i<active;i++){
      const n=walkers[i]
      if(n.friendId!=null)continue
      if(!initial&&n.placed){
        const d2=(n.x-px)**2+(n.z-pz)**2
        const known=n.residentId!=null||n.metGeneration!=null&&n.metGeneration===n.generation
        if(known&&d2<68**2)continue
        if((!n.fallback&&d2<=n.keep*n.keep)||!supply.away(n,time))continue
      }
      const first=initial&&supply.opening(i,_local,_scratch)
      if(!first||!spawn(i,first,true))spawn(i)
    }
    if(!initial&&walking)supply.choose(walkers,active,time,_local,_scratch,spawn)
  }
  return {refresh,near:gatherNear}
}
