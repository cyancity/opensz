import {Quaternion,Vector3} from 'three'

const limit=(x,max)=>Math.max(-max,Math.min(max,x))
const smooth=t=>t*t*(3-2*t)

// Share this per-frame check with the existing eye focus in PlayerAvatar.
// valid() owns the live consent, distance and expiry checks.
export function activeStreetPair(lens){
  const pair=lens?.pair
  return lens?.active&&lens.selfie&&!lens.guest&&pair?.started&&pair.valid?.()===true?pair:null
}

export function createPairPose({frame,gesture:g,player,motion}){
  const target=new Vector3()
  const inverse=new Quaternion()
  let session=null,side=1,elapsed=0
  function reset(){
    elapsed=0
    session=null
    return false
  }

  return function apply(actor,camera,dt,pair){
    // Viewfinder hides the phone. Use the visible hand state, like gripMask.
    if(!pair||frame.reduced.matches||frame.blocked||frame.moving||frame.occupied||frame.handBusy||
      g.id||g.weight||g.seat||g.face!=null||g.wheelOpen||g.slide||g.slideJump||g.lean||
      player.moving||player.running||motion.air||motion.height||motion.land||motion.queued||
      motion.stun||motion.respawn||!Number.isFinite(dt)||dt<=0)return reset()
    // Studio reports overlapping or obstructed previews through hint().
    if(pair.hint?.())return reset()
    const {gait,rig}=actor
    if(gait.move>.01||gait.run>.01||gait.air>.01||gait.stun>.01)return reset()

    // The lens may be off-centre even with zero orbit input. Work in the
    // real rig's centimetres so the parent yaw, pavement and scale all count.
    const {hips,spine,head,eyes}=rig.joints
    camera.getWorldPosition(target)
    hips.worldToLocal(target)
    const yaw=Math.atan2(target.x,target.z)
    if(!Number.isFinite(yaw+target.y)||target.z<15||Math.abs(yaw)>=1.45)return reset()
    if(session!==pair){
      session=pair
      elapsed=0
      // Hold the chosen shoulder across the centre line during a drag.
      side=yaw<0?-1:1
    }
    elapsed=Math.min(.32,elapsed+Math.min(dt,.08))
    const weight=smooth(elapsed/.32)*smooth(Math.min(1,(1.45-Math.abs(yaw))/.5))

    // Slight shoulder turn near centre. Let the chest follow a wider
    // orbit before the neck reaches its comfortable limit.
    const turn=limit(-side*.215+(yaw-limit(yaw,.32))*.85,.25)
    spine.rotation.y+=turn*weight
    spine.rotation.z+=side*.032*weight

    // Re-express the lens in the turned chest. Aim from eye height with
    // an XYZ Euler rotation; preserve blink, facial detail and head scale.
    inverse.copy(spine.quaternion).invert()
    target.sub(spine.position).applyQuaternion(inverse).divide(spine.scale)
    target.sub(head.position)
    target.y-=eyes.position.y
    const pitch=limit(Math.atan2(-target.y,target.z),.21)
    const look=limit(Math.atan2(target.x,Math.hypot(target.y,target.z)),.7)
    const r=head.rotation
    r.set(r.x+(pitch-r.x)*weight,r.y+(look-r.y)*weight,r.z-side*.047*weight)

    // Keep both upper arms down. A little unequal elbow flexion breaks
    // the rigid symmetry without reaching sideways or taking a step.
    for(const limb of rig.legs){
      const near=limb.side===side
      limb.arm.rotation.z-=limb.side*.018*weight
      limb.elbow.rotation.x-=(near ? .135 : .05)*weight
    }
    return true
  }
}
