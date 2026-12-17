import {Group,MathUtils,Vector3} from 'three'
import {makeAvatar} from '../../avatar/character.js'
import {normalizeAppearance} from '../../avatar/appearance.js'
import {createGestureRig,gestureUsesBothHands} from '../../avatar/gestureRig.js'
import {createGroundFeet} from '../../avatar/groundFeet.js'
import {seatNear} from '../../avatar/seats.js'
import {LEFT,RIGHT,gripMask,makePresentation} from '../../hand/presentation.js'
import {cycling} from '../pose.js'
import {makePeerCycle} from './cycle.js'
import {peerGeometry} from './peerGeometry.js'
import {createFaceSelector} from './peerFace.js'
import {propPose} from './props.js'

// Only the standing peer facing a nearby viewer needs the narrower carry.
// Fade out with angle, distance and aspect to avoid snapping during a turn.
function cupTuck(s,pose,h,camera,v){
  const item=h.right?.item
  if(s.scene!=='roof'||pose!=='idle'||!(camera?.aspect<1)||
    (s.gesture&&h.action!=='sip')||(item!=='tea'&&item!=='coffee'))return 0
  camera.getWorldPosition(v)
  const dx=v.x-s.x,dz=v.z-s.z,d=Math.hypot(dx,dz)
  if(!d||d>=1.8)return 0
  const facing=(dx*Math.sin(s.yaw)+dz*Math.cos(s.yaw))/d
  camera.getWorldDirection(v)
  const looking=-(dx*v.x+dz*v.z)/d
  const {smoothstep}=MathUtils
  return smoothstep(Math.min(facing,looking),.86,.97)*(1-smoothstep(d,1.35,1.8))*
    (1-smoothstep(camera.aspect,.53,.85))
}

// The source portrait fills 1024 × 1536 pixels. Peers never use the full
// avatar editor, so cut this upload to a quarter without changing face UVs.
function shrinkPortrait(texture){
  if(!texture?.image||typeof document==='undefined')return
  const c=document.createElement('canvas')
  c.width=texture.image.width/2
  c.height=texture.image.height/2
  const ctx=c.getContext('2d')
  if(!ctx)return
  ctx.drawImage(texture.image,0,0,c.width,c.height)
  texture.image=c
  texture.needsUpdate=true
}

function surface(s){
  if(s.scene==='roof'){
    // Seat tops from terrace.js (timber slats) and roof.js (café).
    return {height:s.x>=10&&s.z>1.45?.5015:.483}
  }
  const bench=seatNear(s.x,s.z)
  return bench&&Math.hypot(bench.x-s.x,bench.z-s.z)<.035?bench:null
}

export function makeWalker(outfit,unit,pool=new Map()){
  const profile=normalizeAppearance({look:outfit.id})
  const face=unit===.2?createFaceSelector():null
  const actor=makeAvatar(profile,outfit.top,peerGeometry(pool,face))
  try{
    shrinkPortrait(actor.mesh.material.map)
  }catch(error){
    actor.dispose()
    throw error
  }
  const root=new Group(),model=new Group(),eyes=new Vector3()
  const third={camMode:'third',cupTuck:0}
  const actions=createGestureRig()
  const feet=unit===.2?createGroundFeet():null
  const motion={stun:0,air:false,land:0}
  const g={time:0,id:null,weight:0,seat:null,slide:0,slideJump:0,lean:0}
  const pos=[0,0]
  let t=0,kit=null,gear=null,code=-1,sx,sz,bike=null,releaseAt=0,disposed=false
  root.name='同行 · 行人'
  model.name='同行 · 角色'
  model.add(actor.mesh)
  root.add(model)
  const body={root,frame,dispose,focus:actor.focus,fullFace,height:1.8*unit,vehicle:false,riding:false}

  function fullFace(){face?.restore(actor.mesh)}
  function frame(s,pose,dt,camera,distance=0,canvas=null){
    if(disposed)return
    t+=dt
    const scale=s.height*unit/18000
    model.scale.setScalar(scale)
    model.position.set(s.x,s.y,s.z)
    model.rotation.y=s.yaw
    body.riding=cycling(s)
    if(body.riding){
      feet?.reset()
      if(!bike){
        bike=makePeerCycle(pool)
        root.add(bike.root)
      }
      if(!bike.root.visible){
        // Release both grips, including gestureRig's separate selfie phone.
        if(kit)kit.root.visible=false
        gear=g.id=g.seat=null
        sx=sz=undefined
        code=-1
        g.slide=g.weight=g.time=motion.land=motion.stun=0
        motion.air=false
        actions.apply(actor,g,scale,0)
      }
      bike.frame(s,dt,distance,actor,model)
      releaseAt=t+2
    }else{
      if(bike){
        bike.hide(actor)
        if(t>=releaseAt){bike.dispose();bike=null}
      }
      onFoot(s,pose,Math.min(.1,dt),scale,camera,distance)
    }
    actor.rig.joints.eyes.getWorldPosition(eyes)
    face?.frame(actor.mesh,eyes,scale,dt,camera,canvas)
    body.height=eyes.y-s.y+12.8*scale
  }

  function onFoot(s,pose,step,scale,camera,distance){
    const now=t*1000
    const walking=pose==='walk',running=pose==='run'
    const speed=running?3.55:walking?1.52:0
    motion.stun=pose==='stun'?.5:0
    motion.land=motion.air&&pose!=='jump'?.16:Math.max(0,motion.land-step)
    motion.air=pose==='jump'
    actor.pose(step,speed,running,motion)

    // On a held pose resend only position, never restart its clock.
    const key=(((walking||running?0:s.pose)*32+s.gesture)*6+s.left)*13+s.right
    if(key!==code){
      const previous=gear
      gear=propPose(s,pose,now)
      if(previous?.gesture!==gear.gesture){
        g.id=gear.gesture
        g.time=0
      }
      code=key
    }
    g.time+=step
    g.weight=g.id==='sit'||g.id==='crouch'?1:Math.min(1,g.time/.13)
    g.slide=pose==='slide'?1:0
    if(g.id==='sit'){
      if(sx!==s.x||sz!==s.z){
        g.seat=surface(s)
        sx=s.x
        sz=s.z
      }
    }else{
      g.seat=null
      sx=sz=undefined
    }
    // Street-only visual contact, before the hand rig copies the spine.
    // Never adjust the transmitted position or the seat/vehicle anchors.
    feet?.apply(actor,model,scale,step,speed,motion,g,pose!=='idle'&&!walking,distance)
    const held=gear.hands
    const h=held?.action==='eat'&&now>=held.start+held.duration?null:held
    const mask=h&&!gestureUsesBothHands(g.id)?gripMask(h,g,now):0
    actions.apply(actor,g,scale,mask&LEFT?1:mask&RIGHT?-1:0)
    if(!g.id&&!g.slide)actor.rig.joints.head.rotation.x-=MathUtils.clamp(s.pitch,-.7,.7)*.54
    if(mask){
      if(!kit){
        kit=makePresentation()
        // The kit copies the spine's world matrix. Its parent is the
        // identity frame, never the scaled model or an animated bone.
        root.add(kit.root)
      }
      pos[0]=s.x
      pos[1]=s.z
      third.cupTuck=cupTuck(s,pose,h,camera,eyes)
      kit.frame(h,actor,model,camera,third,false,pos,profile.skin,outfit.top,now,step,mask)
    }else if(kit)kit.root.visible=false
  }

  function dispose(){
    if(disposed)return
    disposed=true
    root.removeFromParent()
    actions.dispose()
    kit?.dispose()
    bike?.dispose()
    actor.dispose()
  }

  return body
}
