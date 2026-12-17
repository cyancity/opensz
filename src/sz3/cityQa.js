// 仅供本地开发。存档键在 store 初始化时已绑定，绝不通过改 URL 或替换 Storage 来切档。
import {autopilot} from './script/autopilot.js'
import { drive } from '../drive/store.js'
import { getState, set, sz } from './store.js'
import { saveKey } from './life/profiles.js'
import { trialBays } from './avenue/parkingBays.js'
import { motion } from './contact.js'
import {installP0} from './qualityProbe/index.js'
import {edgeStart,footRead} from './qualityProbe/onFoot.js'
import { avenueHeight, EDGE, laneAt, medianBarrier, roadZ, STOPS } from './avenue/axis.js'
import { blockedByTraffic } from './avenue/mobileCollision.js'
import { fuhuaLane } from './avenue/fuhuaTraffic.js'
import { bridgeHeightAt, driveSweep, solidAt } from './collision/world.js'

const noop = () => {}
const car = () => drive.vehicles?.find(v => v.id === trialBays[0].id)
const midZ = x => (roadZ(x, 1) + roadZ(x, -1)) / 2

// Only the three keyboard tour scenarios use this preflight. Probe the live
// vehicle bodies on lane centrelines, without advancing or editing the flow.
// All distances in these plans are metres. Direction follows increasing x.
const drives = {
  eastbound: { start:-738,span:116,dir:1,front:12,rear:38,laneAt },
  fuhua: { start:72,span:94,dir:-1,front:16,rear:26,laneAt:fuhuaLane },
  pingan: { start:-324,span:58,dir:-1,front:16,rear:26,laneAt:fuhuaLane },
}

function tourStart(plan,seed,v) {
  const {start,span,dir,front,rear}=plan
  let best=null,bestScore=-Infinity
  // An approaching car needs time to notice a stopped vehicle. Select a
  // broad break in the stream rather than the first empty point. Probe every
  // two metres including the runway behind the selected starting position.
  for(let i=0;i<3;i++){
    const lane=((Math.trunc(seed)+i)%3+3)%3
    let free=-rear
    for(let m=-rear;m<=span+front;m+=2){
      const p=plan.laneAt((start+dir*m)/5,dir,lane)
      if(blockedByTraffic(p.x,p.z,.23)){
        free=m+2
        continue
      }
      const low=Math.max(0,free+rear),high=Math.min(span,m-front)
      if(high<low)continue
      const at=(low+high)/2,score=(high-low)-Math.abs(at-span*.5)*.07-i*.8
      if(score<=bestScore)continue
      const q=plan.laneAt((start+dir*at)/5,dir,lane)
      if(solidAt(q.x,q.z,.26) || penetrates(q.x,q.z,q.yaw,true))continue
      if(drive.vehicles.some(o=>o!==v && Math.hypot(o.x-5*q.x,o.z-5*q.z)<5))continue
      const dx=Math.sin(q.yaw),dz=Math.cos(q.yaw)
      // A straight run starts on the local tangent. Reject starts where the
      // curve would carry that tangent outside the bridge test band by the
      // end of its 95 m minimum run, allowing 8 m for the braking distance.
      if(plan===drives.pingan){
        const travel=Math.max(95,q.x*5+455)+8
        if(Math.abs(q.z*5+travel*dz+208)>3.96)continue
      }
      if(driveSweep(q.x-.27*dx,q.z-.27*dz,q.x+dx,q.z+dz,.2,null,true)<1)continue
      bestScore=score
      best=q
    }
  }
  return best
}

// On-demand only, never part of a production update. A disc sweep estimates
// bumper clearance along the actual heading, including a stopped queue ahead.
function trafficClearance() {
  const v=drive.vehicle
  if(!v || drive.mode!=='drive')return null
  const dx=Math.sin(v.yaw),dz=Math.cos(v.yaw)
  function range(sign,limit){
    for(let m=1;m<=limit+2;m+=1.5){
      if(blockedByTraffic((v.x+m*sign*dx)/5,(v.z+m*sign*dz)/5,.22))return Math.max(0,m-2.4)
    }
    return limit
  }
  return {front:range(1,36),rear:range(-1,45)}
}

function target(spot, seed, driving) {
  if (spot === 'curb') {
    const x = -91.55
    return { x, z: roadZ(x, 1) + EDGE + .23, yaw: Math.PI / 2 }
  }
  // 在指定地貌内按种子选择起点，不更改游戏的全局随机数。
  const junction = STOPS.find(s => s.en === 'Yitian Rd')
  const radius = driving ? .26 : .065
  for (let i = 0; i < 32; i++) {
    const n = (Math.trunc(seed) + i * 13) & 31
    let p
    if (spot === 'junction') {
      p = laneAt(junction.x + (n % 8 - 3.5) * .65, 1, n >> 3)
    } else if (spot === 'median') {
      // 东行内侧，车头朝向隔离带，避免直接生成在护栏里。
      const x = -91.55 - n * .65
      if (!medianBarrier(x, midZ(x))) continue
      p = { x, z: roadZ(x, 1) - EDGE + .85, yaw: Math.PI }
    } else if (spot === 'plaza') {
      // 市民广场通道处两幅道路分开，避开普通中央隔离带。
      const x = (n - 16) * 2
      if (roadZ(x, 1) - roadZ(x, -1) <= 9.2) continue
      p = { x, z: midZ(x), yaw: Math.PI }
    } else throw new RangeError('未知 QA 地点')
    if (solidAt(p.x, p.z, radius) || blockedByTraffic(p.x, p.z, radius)) continue
    if (!driving || !penetrates(p.x, p.z, p.yaw, true)) return p
  }
  throw new Error('QA 起点不可用')
}

function moveCar(v, { x, z, yaw }) {
  const groundY = avenueHeight(x, z) || bridgeHeightAt(x, z) || .061
  x *= 5
  z *= 5
  Object.assign(v, {
    x, z, yaw, groundY, _px: x, _pz: z, _pyaw: yaw, velYaw: yaw,
    _planting: false, _curb: 0, vx: 0, vz: 0, speed: 0, steer: 0, yawRate: 0,
    impact: 0, pendingImpact: 0, paused: false, condition: 100, repairAt: 0,
    wheelAngle: 0, suspPitch: 0, suspRoll: 0,
  })
}

// 只测车身与结构层的重叠，排除可压过的绿植。车长约 4.4 m，宽约 1.8 m。
function penetrates(x, z, yaw, driving) {
  if (!driving) return !!solidAt(x, z)
  const dx = .26 * Math.sin(yaw), dz = .26 * Math.cos(yaw)
  return driveSweep(x - dx, z - dz, x + dx, z + dz, .18) < 1
}

function pressF(type) {
  document.dispatchEvent(new KeyboardEvent(type, {
    code: 'KeyF', key: 'f', bubbles: true, cancelable: true,
  }))
}

export function installCityQA() {
  if (!import.meta.env.DEV || typeof window === 'undefined') return noop
  const { hostname, search } = window.location
  const params = new URLSearchParams(search)
  if (!['localhost', '127.0.0.1'].includes(hostname) || params.get('qa') !== '1') return noop
  if (window.__cityQA) return noop

  // 只认实际存档键中的 QA 档名，防止无效 profile 回落到主档。
  const profile = params.get('profile') ?? 'qa'
  const isolated = /^(?:city[-_]?)?qa(?:\d+|[-_][a-z0-9_-]+)?$/i.test(profile)
    && typeof saveKey === 'string'
    && (saveKey === profile || ['.', ':', '/', '_', '-'].some(sep => saveKey.endsWith(sep + profile)))
  if (!isolated) return noop

  let active = true, placing = false, held = false, frame, wake
  let last = 0, start = 0, count = 0, fps = 0, speed = 0
  let px = sz.pos[0], pz = sz.pos[1]

  function tick(now) {
    const [x, z] = sz.pos
    if (!start) start = now
    if (now > last && last) {
      speed = placing ? 0 : Math.hypot(x - px, z - pz) * 5000 / (now - last)
      count++
      if (!fps || now - start >= 500) {
        fps = Math.round(count * 1000 / (now - start))
        start = now
        count = 0
      }
    }
    last = now
    px = x
    pz = z
    frame = requestAnimationFrame(tick)
    wake?.()
    wake = null
  }

  function checkActive() {
    if (!active) throw new Error('QA 已卸载')
  }

  async function until(test) {
    const limit = performance.now() + 15000
    while (active && !test()) {
      if (performance.now() > limit) throw new Error('等待街景或上下车超时')
      await new Promise(resolve => { wake = resolve })
    }
    checkActive()
  }

  function release() {
    if (held) pressF('keyup')
    held = false
  }

  // 让 SzDrive 自行消费按键边沿、执行接管与 emitDrive，并确认驾驶的是目标车辆。
  async function toggle(vehicle) {
    held = true
    try {
      pressF('keydown')
      await until(() => drive.mode === (vehicle ? 'drive' : 'walk') && drive.vehicle === vehicle)
    } finally {
      release()
    }
  }

  async function place(request) {
    const {kind,spot,seed=0}=request
    if (placing) throw new Error('正在放置')
    if (!['walk', 'car'].includes(kind) || !Number.isFinite(seed)) throw new TypeError('QA 参数无效')
    placing = true
    try {
      await until(car)
      checkActive()
      const v = car()
      const driving = kind === 'car'
      if (getState().job || getState().task?.until) throw new Error('测试档有进行中的任务')
      set({ panel: null, route: null, near: null, camMode: 'third', hp: 100 })
      sz.requestCar = null
      await until(() => !motion.stun && !motion.respawn && !motion.air)
      checkActive()
      if (drive.vehicle && (!driving || drive.vehicle !== v)) {
        await toggle(null)
        checkActive()
      }
      let p
      if(driving && Object.hasOwn(drives,spot)){
        let next=0
        await until(()=>{
          const now=performance.now()
          if(now<next)return false
          next=now+200
          p=tourStart(drives[spot],seed,v)
          return !!p
        })
      }else if(!driving&&spot==='edge')p=edgeStart(request)
      else p=target(spot,seed,driving)
      if (v !== car()) throw new Error('试驾车已卸载')
      // 步行用例开始前将试驾车送回原车位，避免与同一地点的玩家重叠。
      moveCar(v, driving ? p : trialBays[0])
      sz.pos[0] = p.x
      sz.pos[1] = p.z
      sz.yaw = p.yaw
      sz.travelYaw = p.yaw - Math.PI
      sz.running = false
      if(!drive.vehicle){
        autopilot.teleportTo=[p.x,p.z]
        await until(()=>!autopilot.teleportTo)
      }
      drive.player.pos.x = p.x * 5
      drive.player.pos.z = p.z * 5
      speed = 0
      sz.calledVehicle = null
      if (driving && drive.vehicle !== v) {
        sz.calledVehicle = v
        try {
          await toggle(v)
        } finally {
          if (sz.calledVehicle === v) sz.calledVehicle = null
        }
      }
      if(driving)moveCar(v,p)
      const before = last
      await until(() => last !== before && (!driving || (v.driving && drive.vehicle === v)))
      return true
    } finally {
      placing = false
    }
  }

  function read() {
    const v = drive.mode === 'drive' ? drive.vehicle : null
    const x = v ? v.x : sz.pos[0] * 5
    const z = v ? v.z : sz.pos[1] * 5
    const yaw = v ? v.yaw : sz.yaw
    const ready = active && !placing && !!car() && !document.querySelector('.sz-entry:not([hidden])') && (!window.__cityTiles || window.__cityTiles.ready)
    return {
      ...footRead(x*.2,z*.2,yaw),
      x, z, yaw, speed: v ? v.speed : speed, driving: !!v, fps,
      hp: getState().hp, wear: 100 - (v?.condition ?? 100),
      penetration: ready && penetrates(x / 5, z / 5, yaw, !!v), ready,
    }
  }

  const api = { place, read, trafficClearance }
  window.__cityQA = api
  const detachP0=installP0(api)
  frame = requestAnimationFrame(tick)
  return () => {
    active = false
    detachP0()
    cancelAnimationFrame(frame)
    release()
    wake?.()
    if (window.__cityQA === api) delete window.__cityQA
  }
}
