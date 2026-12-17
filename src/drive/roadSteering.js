import {feel,roadResponse} from './feel.js'

// Ordinary GT3 steering, in radians and inverse seconds. The caller retains
// the normal bicycle model, road-contact limits and wheel animation.
const tuning = new WeakMap()

// 7.6 front-wheel rad/s is below the GT3 steering wheel's 120 rad/s
// visual limit even at the highest (14.2:1) part of its variable rack.
const maxRate = 7.6

function settings(v){
  let state=tuning.get(v)
  if (!state) {
    state={turning:0,response:0,yaw:0,grip:0,steer:0,returnRate:0}
    tuning.set(v,state)
  }
  return state
}

function rack(state,current,target,dt) {
  if (!(dt>0)) return current
  const distance = Math.abs(current)
  // Ignore only a numerically lingering centre after a completed release.
  if (current*target<0 && (distance>.002*state.turning || state.returnRate)) {
    // Retrace the existing lock first. Keep the rate chosen at reversal:
    // recomputing it from the remaining distance would never cross centre.
    if (!state.returnRate || current!==state.steer) {
      const fraction = Math.min(1,distance/state.turning)
      // At 15 Hz a 35 ms correction can span a full 66.7 ms sample.
      // Keep that entire sample on the original side, even on partial lock.
      state.returnRate = Math.min(maxRate,distance/(.071+.005*fraction))
    }
    const untilCentre = distance/state.returnRate
    if (dt<untilCentre) return current-Math.sign(current)*state.returnRate*dt
    dt -= untilCentre
    current = 0
  }
  state.returnRate = 0
  // Integrate the velocity-limited part exactly, then ease into the target.
  // A long display frame uses only its remaining time after crossing centre.
  const delta = target-current, rate = state.response
  const linear = (Math.abs(delta)-maxRate/rate)/maxRate
  if (linear>0) {
    const step = Math.sign(delta)*maxRate
    if (dt<=linear) return current+step*dt
    current += step*linear
    dt -= linear
  }
  return target+(current-target)*Math.exp(-rate*dt)
}

// Keep each car's usual lock and input response, but give a correction the
// same centre crossing as the GT3. This path never sees autonomous steering.
export function roadRack(v,input,turning,response,dt){
  const state=settings(v)
  state.turning=turning
  state.response=response
  state.steer=rack(state,v.steer,turning*input,dt)
  return state.steer
}

export function roadSteering(v,input,maxSteer,dt=0) {
  if (v.spec.id !== 'gpt-992-gt3' || !v.driving || v.autoDriving || v.hold || v.kind !== 'car') return null
  const out = settings(v)
  const speed = Math.abs(v.speed)
  const u = Math.max(0,Math.min(1,(speed-7)/32))
  const fast = u*u*(3-2*u)
  // The road solver caps yaw at 13 / speed. At speed a fixed rack angle
  // would hit that cap from a tiny stick input, then take too long to unwind.
  // Retain parking lock. Away from parking speeds keep the requested
  // lateral acceleration below the tyre limit, with a little more margin
  // on a fast straight. This also keeps partial stick travel proportional.
  const tune=feel.road,high=roadResponse(speed)
  const base=9.1-.7*fast
  // 先保留轻点时的小舵量。前轮已经接近满舵且玩家仍向同侧打时，再逐渐加深。
  const lock=v.steer*input/Math.atan2(v.spec.wheelbase*base,speed*speed)
  const held=Math.max(0,Math.min(1,(lock-tune.gtLock)/tune.gtRamp))
  const radius = speed*speed/(base+(tune.gtLateral-base)*held*high)
  out.turning = Math.min(.6,maxSteer,Math.atan2(v.spec.wheelbase,radius))
  const release = !input
  const reverseYaw = v.yawRate*input*v.speed < 0
  out.response = 20-3*fast+high*tune.gtResponse+(release?2:0)
  out.yaw = 25-4*fast+high*tune.gtResponse+(release?2:reverseYaw?1:0)
  out.grip = 22-4*fast+(release?2:reverseYaw?1:0)
  out.steer = rack(out,v.steer,out.turning*input,dt)
  return out
}
