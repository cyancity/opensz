import { Quaternion, Vector3 } from 'three'
import { ROAD_Y, WALK_Y } from '../avenue/axis.js'
import { streetFloorAt } from '../geo/streetFloor.js'
import { Y } from '../geo/surfaceLevels.js'

// Only ordinary pavements and their adjoining low surfaces. Steps, vehicles,
// bridge decks and the lowered mall are supported by their own controllers.
const layers=new Set([Y.ground,Y.park,Y.minor,Y.major,Y.sidewalk,Y.paving,Y.curb,ROAD_Y,WALK_Y])
const pavement=y=>y===Y.paving||y===Y.curb||y===WALK_Y
const mixed=(a,b)=>layers.has(b)&&a!==b&&Math.abs(a-b)<.04&&(pavement(a)||pavement(b))

// The tread is rigid and weighted to the foot. Keep its own bind vertices
// only; each outfit supplies the actual width, toe curve and heel length.
function outsole(actor){
  const positions=actor.mesh.geometry.attributes.position.array
  const result=[[],[]]
  for(let i=0;i<positions.length;i+=3){
    const y=positions[i+1]
    if(y>4)continue
    const x=positions[i],side=+(x>0)
    result[side].push(x-actor.rig.legs[side].thigh.position.x,y-10,positions[i+2])
  }
  return result
}
const ring=[1,0,.707,.707,0,1,-.707,.707,-1,0,-.707,-.707,0,-1,.707,-.707]
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))

// Use the freshly posed joints. The shin and foot offsets are already in
// their parent space and include the current stride, heel lift and toe roll.
function ankle(delta,leg){
  return delta.copy(leg.foot.position).applyQuaternion(leg.shin.quaternion)
    .add(leg.shin.position).applyQuaternion(leg.thigh.quaternion)
}

export function createGroundFeet(floor=streetFloorAt){
  const delta=new Vector3(),target=new Vector3(),point=new Vector3()
  const rotation=new Quaternion(),correction=new Quaternion()
  let checkX=Infinity,checkZ=Infinity,checkY,mixedGround=false
  let supportL,supportR,pelvis,idleX
  const plant={}
  let elapsed=0

  // Cache broad rejection on level blocks. 0.15u reaches past a 200cm
  // walker's leading toe between the 0.018u (9cm) refreshes.
  function nearEdge(x,z,base){
    if(base===checkY&&(x-checkX)**2+(z-checkZ)**2<.018**2)return mixedGround
    checkX=x;checkZ=z;checkY=base
    mixedGround=base===Y.curb
    for(let i=0;i<ring.length&&!mixedGround;i+=2)
      mixedGround=mixed(base,floor(x+.15*ring[i],z+.15*ring[i+1]))
    return mixedGround
  }

  // The projected hull consists of the actual rim points, including a
  // grazing contact on either side of the sole during toe roll.
  let xs,zs,hull
  function outline(n){
    let start=0
    for(let i=1;i<n;i++)if(xs[i]<xs[start]||xs[i]===xs[start]&&zs[i]<zs[start])start=i
    let a=start,count=0
    do{
      hull[count++]=a
      const x=xs[a],z=zs[a]
      let b=0,dx=xs[0]-x,dz=zs[0]-z
      for(let i=1;i<n;i++){
        const u=xs[i]-x,v=zs[i]-z
        const cross=dx*v-dz*u
        if(cross<0||cross===0&&u*u+v*v>dx*dx+dz*dz){
          b=i;dx=u;dz=v
        }
      }
      a=b
    }while(a!==start&&count<n)
    return count
  }
  let soles
  const earlier=[{},{}]
  function projectAnkle(rig,leg){
    const hips=rig.joints.hips
    rotation.multiplyQuaternions(hips.quaternion,leg.thigh.quaternion)
      .multiply(leg.shin.quaternion).multiply(leg.foot.quaternion)
    return ankle(delta,leg).add(leg.thigh.position).applyQuaternion(hips.quaternion).add(hips.position)
  }
  // A cached lower contact is unsafe if any corner of the moving shoe
  // could have crossed the lip between samples. Check a conservative
  // rectangle that includes the rounded toe and the heel at toe-off.
  function safe(rig,leg,x,z,sn,cs,scale,level){
    if(level===Y.curb||level===WALK_Y)return true
    const pivot=projectAnkle(rig,leg)
    for(let i=0;i<4;i++){
      point.set(i&1?7.8:-7.8,-8,i&2?22:-10).applyQuaternion(rotation).add(pivot)
      const y=floor(x+(cs*point.x+sn*point.z)*scale,z+(cs*point.z-sn*point.x)*scale)
      if(y>level)return false
    }
    return true
  }
  function support(rig,leg,x,z,sn,cs,scale,base,dt,speed){
    const pivot=projectAnkle(rig,leg)
    const sole=soles[+(leg.side>0)]
    const n=sole.length/3
    if(!n)return base
    if(!xs||xs.length<n){
      xs=new Float64Array(n);zs=new Float64Array(n);hull=new Uint16Array(n)
    }
    for(let i=0;i<n;i++){
      point.fromArray(sole,3*i).applyQuaternion(rotation).add(pivot)
      xs[i]=x+(cs*point.x+sn*point.z)*scale
      zs[i]=z+(cs*point.z-sn*point.x)*scale
    }
    const count=outline(n)
    const last=earlier[+(leg.side>0)]
    const ax=x+(cs*pivot.x+sn*pivot.z)*scale,az=z+(cs*pivot.z-sn*pivot.x)*scale
    const dx=ax-(last.x??ax),dz=az-(last.z??az)
    last.x=ax;last.z=az
    let high=-Infinity,low=Infinity
    for(let i=0;i<count;i++){
      const y=floor(xs[hull[i]],zs[hull[i]])
      if(y!==base&&!mixed(base,y))return base
      high=Math.max(high,y)
      low=Math.min(low,y)
    }
    // A stationary toe can be the only part which overhangs the edge.
    // Settle onto that part of the rounded tread, not its lowest point.
    if(idleX!==undefined&&high>low){
      let contact=low
      for(let i=0;i<n;i++){
        point.fromArray(sole,3*i).applyQuaternion(rotation).add(pivot)
        if(point.y*scale>=high-contact)continue
        const y=floor(xs[i],zs[i])
        if(y<=contact||y>high)continue
        if(y===high&&point.y<.12)return high
        contact=Math.max(contact,y-Math.max(0,point.y)*scale)
      }
      return contact
    }
    // Project the ankle trajectory by at most 95 ms. Four short steps
    // start the lift before the sole reaches the riser, including when
    // landing obliquely or walking parallel to a kerb.
    if(speed<.025||high===Y.curb||high===WALK_Y||dt<=0)return high
    const len=Math.hypot(dx,dz)
    if(len<.00005||len>.071)return high
    // Only the forward silhouette can contact a riser first. Compress
    // those indices in place so repeated floor tests skip the back face.
    const first=hull[0]
    let prev=hull[count-1],front=0
    for(let i=0;i<count;i++){
      const k=hull[i],j=i+1===count?first:hull[i+1]
      if((zs[k]-zs[prev])*dx>(xs[k]-xs[prev])*dz||
        (zs[j]-zs[k])*dx>(xs[j]-xs[k])*dz)hull[front++]=k
      prev=k
    }
    const t=Math.min(.095/dt,.095/len)
    // At the accelerated keyboard walking speed the next riser can
    // reach both shoes together. Keep the stance leg low until contact.
    const lift=1-.4*clamp((speed-2)/3,0,1)*clamp(1-leg.lift/4,0,1)
    for(let j=1;j<=4;j++){
      const s=t*j*.25
      for(let i=0;i<front;i++){
        const y=floor(xs[hull[i]]+dx*s,zs[hull[i]]+dz*s)
        if(y>high+.003&&mixed(high,y))return high+(y-high)*(1-.2*j)*lift
      }
    }
    return high
  }

  // Solve each affected leg in hip space. Keep the original ankle's
  // horizontal coordinates, orientation and both bone lengths, including
  // when the stance foot is rolling through its push-off.
  function bend(leg,rise){
    if(rise<.001)return
    const {thigh,shin,foot}=leg
    const a=shin.position.length(),b=foot.position.length()
    rotation.multiplyQuaternions(thigh.quaternion,shin.quaternion).multiply(foot.quaternion)
    ankle(target,leg)
    target.y+=rise
    const k=clamp((target.lengthSq()-a*a-b*b)/(2*a*b),-.999,.9999)
    shin.rotation.set(Math.acos(k),0,0)
    correction.setFromUnitVectors(ankle(delta,leg).normalize(),target.normalize())
    thigh.quaternion.premultiply(correction)
    foot.quaternion.multiplyQuaternions(thigh.quaternion,shin.quaternion).invert().multiply(rotation)
  }

  function release(){
    elapsed=0
    supportL=supportR=pelvis=idleX=plant.x=undefined
    earlier[0].x=earlier[0].z=earlier[1].x=earlier[1].z=undefined
  }
  function reset(){
    release()
    checkX=Infinity
  }

  function apply(actor,model,scale,dt,speed,motion,gesture,blocked=false,distance=null){
    const {rig,gait}=actor
    if(blocked||speed>5.5||gait.run>.05||gait.air>.01||gait.stun>.01||
      motion.air||motion.height||motion.stun||motion.land||gesture.seat||gesture.slide||gesture.slideJump||
      gesture.id==='sit'||gesture.id==='dance'||gesture.id==='crouch'){
      reset()
      return
    }
    const {x,y,z}=model.position
    let base=y
    // Peer positions interpolate the transmitted height, including the
    // few frames between consecutive pavement levels. Keep the exact
    // scene position, correcting only the offset of the skinned body.
    if(distance!==null&&!layers.has(y)&&y>Y.ground&&y<WALK_Y){
      const surface=floor(x,z)
      if(layers.has(surface)&&Math.abs(surface-y)<.04)base=surface
    }
    if(!layers.has(base)||!nearEdge(x,z,base)){
      release()
      return
    }
    // A steady stance must not cross a lip because of the 3 mm breathing sway.
    if(speed<.025&&gait.move<.005){
      idleX??=rig.joints.hips.position.x
      rig.joints.hips.position.x=idleX
    }else idleX=undefined
    soles??=outsole(actor)
    const yaw=model.rotation.y,sn=Math.sin(yaw),cs=Math.cos(yaw)
    const left=rig.legs[0],right=rig.legs[1]
    // Reuse the contact until the settled player moves or rotates.
    const still=idleX!==undefined&&gait.move<1e-7
    elapsed+=dt
    const interval=distance>=40?1/15:distance>=14?1/30:0
    const same=scale===plant.scale&&base===plant.y&&plant.x!==undefined
    const settled=same&&plant.still&&still&&x===plant.x&&z===plant.z&&yaw===plant.yaw
    // Only thin floor samples for distant walking companions. Always
    // animate the original gait, hands and IK on the current frame.
    const reuse=same&&!still&&!plant.still&&elapsed+1e-6<interval&&
      Math.abs(yaw-plant.yaw)<.11&&(x-plant.x)**2+(z-plant.z)**2<.065**2&&
      layers.has(plant.left)&&layers.has(plant.right)&&
      safe(rig,left,x,z,sn,cs,scale,plant.left)&&safe(rig,right,x,z,sn,cs,scale,plant.right)
    if(!settled&&!reuse){
      plant.x=x;plant.z=z;plant.yaw=yaw;plant.y=base;plant.scale=scale;plant.still=still
      plant.left=support(rig,left,x,z,sn,cs,scale,base,elapsed,speed)
      plant.right=support(rig,right,x,z,sn,cs,scale,base,elapsed,speed)
    }
    if(!reuse)elapsed=0
    // Clear a rising edge immediately. A shoe leaving the kerb plants over
    // at most 90 ms. Never ease an ascending sole through a solid surface.
    const drop=clamp(dt,0,.1)*.45
    supportL=Math.max(plant.left,(supportL??plant.left)-drop)
    supportR=Math.max(plant.right,(supportR??plant.right)-drop)
    const lower=Math.min(supportL,supportR)
    pelvis=Math.min(lower,(pelvis??lower)+drop)
    rig.joints.hips.position.y+=(pelvis-y)/scale
    bend(left,(supportL-pelvis)/scale)
    bend(right,(supportR-pelvis)/scale)
  }
  return {apply,reset}
}
