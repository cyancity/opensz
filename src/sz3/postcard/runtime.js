import {drive} from '../../drive/store.js'
import {getPedestrians} from '../avatar/crowdMotion.js'
import {motion} from '../contact.js'
import {view} from '../guide/camera.js'
import {phoneLens} from '../hand/state.js'
import {scopedKey} from '../life/profiles.js'
import {sz,getState} from '../store.js'
import {notebook,hasCard,hasResidentCard} from '../../npc-lab/friends/book.js'
import {createWalk} from './session.js'
import {streetFrame} from './street.js'

function companions(read,paired){
  const peers=[]
  // This is an in-memory pose interface only. Peer metadata is discarded.
  if(paired&&typeof read==='function')try{
    const poses=read()
    if(Array.isArray(poses))for(const {x,z,y,height,visible} of poses.slice(0,64)){
      if(visible===true)peers.push({x,z,y,height,visible})
    }
  }catch{ /* A dropped player is never replaced by a passing resident. */ }
  if(paired)return peers
  for(const p of getPedestrians()){
    if(p.status==='recovering')continue
    if(hasCard(notebook,p.friendId)||hasResidentCard(notebook,p.residentId)){
      peers.push({x:p.x,z:p.z,y:p.y,height:p.height,visible:true})
    }
  }
  return peers
}

function readFrame(mode,source){
  const state=getState(),[x,z]=sz.pos
  const active=phoneLens.active&&!drive.photoActive&&drive.mode==='walk'&&!state.ride&&
    !state.portrait&&!motion.air&&!motion.stun&&!motion.respawn
  const selfie=phoneLens.selfie
  const paired=!!phoneLens.pair
  const peers=active&&mode==='pair'&&selfie?companions(source,paired):[]
  const frame=streetFrame({x,z,camera:view.camera,active,selfie,peers})
  if(frame)frame.partner=paired?'player':'resident'
  return frame
}

export const postcards=createWalk({readFrame,key:scopedKey('opensz-postcard-walk-v1')})
