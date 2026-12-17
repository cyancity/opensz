import * as T from 'three'
import { clamp } from './modeling.js'
import { eyeLevel } from './appearance.js'

const tau=Math.PI*2
const sides=[-1,1]
const lerp=T.MathUtils.lerp
const damp=(a,b,k,dt)=>a+(b-a)*(1-Math.exp(-k*dt))
const hipLevel=96, kneeLevel=52, ankleLevel=10
const thigh=hipLevel-kneeLevel, calf=kneeLevel-ankleLevel

export function proportions(p){
  const female=p.gender==='female'
  const build=p.build==='slim'?-.065:p.build==='athletic'?.075:0
  const chest=(female?.88:1)*(1+build)
  const hip=(female?1.012:1)*(1+build*.52)
  return {
    female,chest,hip,build,depth:(female?.933:1)*(1+build*.74),
    shoulder:19.37*chest,arm:23.26*chest,leg:9.76*hip,neck:female?4.75:5.3,
    hand:female?.89:1,head:female?.958:1,
  }
}

// Absolute centimetre pivots in the bind pose. All visible surfaces share
// these joints; the elbow, shoulder and knee transitions are weight-painted.
export function makeRig(size){
  const bones=[], ids={}, world=[], joints={}
  function add(name,parent,x,y,z){
    const joint=new T.Bone()
    joint.name=name
    const pos=new T.Vector3(x,y,z)
    joint.position.copy(pos)
    if(parent){
      joint.position.sub(world[ids[parent]])
      joints[parent].add(joint)
    }
    ids[name]=bones.length
    joints[name]=joint
    bones.push(joint)
    world.push(pos)
  }
  add('hips',null,0,hipLevel,0)
  add('spine','hips',0,110,0)
  add('head','spine',0,154,1)
  add('eyes','head',0,eyeLevel,10)
  add('tail','head',0,174,-10)
  add('bag','spine',1,122,-14)
  const legs=[]
  for (const side of sides){
    const x=side*size.leg
    add('thigh'+side,'hips',x,hipLevel,0)
    add('shin'+side,'thigh'+side,x,kneeLevel,0)
    add('foot'+side,'shin'+side,x,ankleLevel,0)
    add('arm'+side,'spine',side*size.shoulder,144,0)
    add('elbow'+side,'arm'+side,side*size.arm,113,0)
    add('wrist'+side,'elbow'+side,side*(size.arm+.25),86,2.6)
    add('knuckles'+side,'wrist'+side,side*(size.arm+.25),78.61,3.47)
    legs.push({
      side, thigh:joints['thigh'+side],shin:joints['shin'+side],foot:joints['foot'+side],
      arm:joints['arm'+side],elbow:joints['elbow'+side],wrist:joints['wrist'+side],z:0,lift:0,roll:0,
      fingers:joints['knuckles'+side],
    })
  }
  // Append joints so existing mesh palettes and saved poses keep their indices.
  for(const limb of legs){
    const side=limb.side
    add('thumb'+side,'wrist'+side,side*(size.arm+.25-.56),83.51,5.02)
    limb.thumb=joints['thumb'+side]
  }
  return {bones,ids,joints,legs,handScale:size.hand,shoeScale:size.female?.917:1}
}

export function gaitState(){
  return {time:0,phase:.21,move:0,run:0,air:0,stun:0}
}

// The foot describes a planted backwards stroke, followed by a shorter
// raised return. A two-link solve keeps the sole at the ground under load.
function stepTarget(limb,p,move,run,air,stun){
  const stance=lerp(.615,.387,run)
  const push=p<stance
  const t=push?p/stance:(p-stance)/(1-stance)
  const step=lerp(28,37,run)
  const arc=push?0:Math.sin(t*Math.PI)
  const stroke=push?1-2*t:2*t*t*(3-2*t)-1
  const kick=lerp(5,15,run)*Math.sin(t*tau)
  const foot=p<.16?-.135*(1-p/.16):push ? .17*clamp((t-.72)/.28) : .17*(1-t)-.135*t+arc*(.46+.43*run)
  const pivotLift=foot>0?Math.sin(foot)*16.8:Math.sin(-foot)*8.4
  const drift=limb.side<0?2:-1.3
  const bent=limb.side<0
  limb.z=lerp(lerp(drift,step*stroke-(push?0:kick),move),bent?16:-23,air)
  limb.lift=lerp((pivotLift+arc*(7+21*run))*move,bent?29:16,air)+stun*4
  limb.roll=lerp(foot*move,bent?.12:.54,air)
  return Math.sqrt(Math.max(0,(thigh+calf-.56)**2-limb.z**2))+limb.lift+ankleLevel
}

export function pose(rig,a,dt,speed=0,running=false,motion=null){
  const {hips,spine,head,eyes,tail,bag}=rig.joints
  dt=Math.min(.09,Math.max(0,dt))
  a.time+=dt
  const moving=speed>.025 && speed<32
  a.move=damp(a.move,moving?clamp(speed/.64):0,15,dt)
  a.run=damp(a.run,moving&&running?1:0,10,dt)
  a.air=damp(a.air,motion?.air?1:0,18,dt)
  a.stun=damp(a.stun,clamp((motion?.stun||0)*4),16,dt)
  if (moving) a.phase=(a.phase+dt*Math.min(lerp(1.24,1.83,a.run),Math.max(.57,speed/lerp(1.18,2.02,a.run))))%1
  const {time,move,run,air,stun}=a
  const breath=Math.sin(time*2.01)
  const stride=Math.sin((a.phase+.18)*tau)*move
  const turn=Math.cos((a.phase-.07)*tau)*move
  const land=clamp((motion?.land||0)*5)
  const lean=move*(.054+run*.133)+air*.10+stun*.39+land*.07
  let height=hipLevel-.62-move*(.86+run*3.6)
  for (const limb of rig.legs) {
    const p=(a.phase+(limb.side>0?.5:0))%1
    height=Math.min(height,stepTarget(limb,p,move,run,air,stun))
  }
  height-=land*4+stun*5.2
  hips.position.set(-1.37*turn+.32*breath*(1-move),height,0)
  hips.rotation.set(0,.074*stride,0)
  spine.rotation.set(lean+.009*breath,-.152*stride,turn*.038+.01*breath)
  spine.scale.set(1+.003*breath,1+.0055*breath,1+.009*breath)
  head.rotation.set(-lean*.76-.008*breath+stun*.14,.067*stride+.061*Math.sin(time*.82)*(1-move),-.026*turn)
  tail.rotation.x=.09*Math.sin(time*2.5)+move*(.245+.132*Math.sin(a.phase*tau*2))+.17*air
  tail.rotation.z=-.18*turn+.042*Math.sin(time*1.91)
  bag.rotation.z=.043*turn
  bag.rotation.x=.031*run*(1-Math.sin(a.phase*tau*2))+.097*air
  // Eyelids close vertically over a short interval. A second, irregular
  // interval keeps the cadence independent of the walk cycle.
  const clock=time%8.37
  const blink=Math.min(Math.abs(clock-3.27),Math.abs(clock-7.81))
  eyes.scale.y=motion?.preview?1:.032+.968*clamp(blink/.095)
  for (const limb of rig.legs){
    const side=limb.side, reach=height-ankleLevel-limb.lift
    const angle=Math.acos(T.MathUtils.clamp((reach*reach+limb.z*limb.z-thigh*thigh-calf*calf)/(2*thigh*calf),-.999,.9999))
    const thighPitch=-Math.atan2(limb.z,reach)-Math.atan2(calf*Math.sin(angle),thigh+calf*Math.cos(angle))
    limb.thigh.rotation.set(thighPitch,-.032*side,.008*side)
    limb.shin.rotation.x=angle
    limb.foot.rotation.set(limb.roll-thighPitch-angle,.106*side-.053*stride,0)
    const lift=side===-1?1:-1
    const swing=lift*stride
    limb.arm.rotation.set(.057+run*.34+swing*(.37+.31*run)-air*(.48+.46*lift)-lean*.51,
      .077*side,side*(.057+.059*run+.44*air+.41*stun))
    limb.elbow.rotation.set(-.112-.17*move-.82*run-.12*swing-.56*air,-side*(.12+.22*run),-.054*side)
    limb.wrist.rotation.set(.066-.069*move,side*.092,.033*side)
    limb.thumb.rotation.set(0,0,0)
    limb.fingers.rotation.set(0,0,-side*(.06+.12*move+.76*run-.09*air))
  }
}
