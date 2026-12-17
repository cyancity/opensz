// Snapshot coordinates, not the live array. Looking around only changes yaw/pitch.
function place(scene,owner,anchor,x,z){
  return Number.isFinite(x)&&Number.isFinite(z)?{scene,owner,anchor,x,z}:null
}

export function samePlace(a,b){
  return !!a&&!!b&&a.scene===b.scene&&a.owner===b.owner&&a.anchor===b.anchor&&
    a.x===b.x&&a.z===b.z
}

export function streetPlace(state,sz,drive,pose,motion){
  if(state.panel||state.portrait||state.camMode==='overlook'||state.job||state.ride||
     state.task?.until||state.route||state.hp<=0||drive.mode!=='walk'||drive.vehicle||
     drive.bicycle||drive.photoActive||sz.moving||sz.running||motion.air||motion.queued||
     motion.stun||motion.respawn||pose.photo||pose.wheelOpen||pose.streetCardOpen||
     pose.slide||pose.slideJump)return null

  const [x,z]=sz.pos
  if(pose.id==='sit')return place('street',sz,pose.seat||pose,x,z)

  // lean is the camera peek axis. The boarding target alone can be 20 m
  // away, so require a parked car within 3 m of its centre (5 m per unit).
  const car=sz.nearVehicleState
  if((pose.id&&!pose.auto)||car?.kind!=='car'||car.driving||car.speed!==0||
     !(Math.hypot(car.x-5*x,car.z-5*z)<=3))return null
  return place('street',sz,car,x,z)
}

export function roofPlace(view,controls){
  const p=controls?.current?.walk
  if(view!=='walk'||!p||p.keys?.size!==0||controls.current.ordering)return null
  // reset('walk') replaces p even when the new spawn has identical coordinates.
  return place('roof',p,p.seat,p.x,p.z)
}
