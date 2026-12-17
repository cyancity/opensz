import {useEffect,useMemo,useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import {field} from '../../mods/activities/ui/field.js'
import {drive} from '../../drive/store.js'
import {getState,set,sz} from '../store.js'
import {motion} from '../contact.js'
import MountedCycle from '../cycling/MountedCycle.jsx'
import Avatar from '../avatar/Avatar.jsx'
import {avatarScale,normalizeAppearance} from '../avatar/appearance.js'
import {gesturePose,stopGesture,tickGesture,itemInMotion} from '../avatar/gestures.js'
import {createGestureRig,gestureUsesBothHands} from '../avatar/gestureRig.js'
import {activeStreetPair,createPairPose} from './pairPose.js'
import {hands,phoneLens} from './state.js'
export {focusGesture,phoneLens} from './state.js'
import {LEFT,RIGHT,gripMask,makePresentation} from './presentation.js'

export default function PlayerAvatar({modelRef,visible,cloth,appearance}){
  const actor=useRef(null)
  const kit=useMemo(makePresentation,[])
  const actions=useMemo(createGestureRig,[])
  const frame=useMemo(()=>({x:sz.pos[0],z:sz.pos[1],
    reduced:window.matchMedia('(prefers-reduced-motion: reduce)')}),[])
  const pose=useMemo(()=>createPairPose({frame,gesture:gesturePose,player:sz,motion}),[frame])
  const skin=normalizeAppearance(appearance).skin
  const scale=avatarScale(appearance)
  useEffect(()=>()=>{actions.dispose();kit.dispose();stopGesture()},[actions,kit])
  // The player and gait run at priority zero. Read the final camera and
  // blend only the occupied arm before CityRenderer submits the scene at 1.
  useFrame(({camera,gl},dt)=>{
    const state=getState(),driving=drive.mode==='drive',model=modelRef.current
    const g=gesturePose,now=performance.now()
    const takingPhoto=phoneLens.active||state.portrait||drive.photoActive
    const occupied=hands.item&&!hands.hidden
    const seated=g.id==='sit'
    frame.blocked=driving||drive.bicycle||state.ride||state.job||state.task?.until||state.camMode==='overlook'||
      (state.panel&&!phoneLens.active&&!(seated&&state.panel==='phone'))||motion.air||motion.stun||motion.respawn
    frame.moving=Math.abs(sz.pos[0]-frame.x)+Math.abs(sz.pos[1]-frame.z)>.0002
    frame.x=sz.pos[0];frame.z=sz.pos[1]
    frame.handBusy=!seated&&itemInMotion(hands,now)
    frame.occupied=occupied
    frame.photo=takingPhoto
    frame.noIdle=frame.reduced.matches||state.camMode==='first'||state.route
    tickGesture(dt,frame)
    field.frame()
    if(drive.bicycle){
      kit.root.visible=false
      g.restoreView=false
      return
    }
    if(g.restoreView){
      if(state.camMode!=='third')g.restoreView=false
      else if(!g.id){
        g.restoreView=false
        set({camMode:'first'})
      }
    }
    // Two-handed poses temporarily put the model away. The carried order,
    // receipt, action timers and selected hand stay untouched.
    const holding=occupied&&!gestureUsesBothHands(g.id)?gripMask(hands,g,now):0
    if(model?.visible&&actor.current){
      const pair=activeStreetPair(phoneLens)
      if(pair){
        actor.current.focus?.(gl.domElement,phoneLens.exposure?.pair===phoneLens.pair)
      }
      if(g.face!=null){
        const a=g.face-model.rotation.y
        model.rotation.y+=Math.atan2(Math.sin(a),Math.cos(a))*g.weight
      }
      if(g.seat){
        const a=g.seat.yaw-model.rotation.y
        model.rotation.y+=Math.atan2(Math.sin(a),Math.cos(a))*g.weight
        model.position.x+=(g.seat.x-model.position.x)*g.weight
        model.position.z+=(g.seat.z-model.position.z)*g.weight
        model.position.y+=(g.seat.floor-model.position.y)*g.weight
      }
      actions.apply(actor.current,g,scale,holding&LEFT?1:holding&RIGHT?-1:0)
      pose(actor.current,camera,dt,pair)
    }
    if(!holding){kit.root.visible=false;return}
    kit.frame(hands,actor.current,model,camera,state,driving,sz.pos,skin,cloth,now,dt,holding)
  },.25)
  return <>
    <group ref={modelRef} visible={visible}>
      <Avatar cloth={cloth} appearance={appearance} actorRef={actor}/>
    </group>
    <MountedCycle actor={actor} modelRef={modelRef} scale={scale}/>
    <primitive object={kit.root} dispose={null}/>
  </>
}
