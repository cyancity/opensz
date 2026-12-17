import {Frustum,Group,Matrix4,Mesh,MeshBasicMaterial,PlaneGeometry,Sphere,Vector3} from 'three'
import {phoneLens} from '../../hand/state.js'
import {outfits} from '../../avatar/lookbook.js'
import {radial} from '../../avenue/streetKit.js'
import {sweepAt} from '../../collision/world.js'
import {poseNames} from '../pose.js'
import {makeBadge} from './badge.js'
import {makeWalker} from './walker.js'
import {carFor,makeVehicle} from './vehicle.js'

const index=(n,limit)=>Number.isInteger(n)&&n>=0&&n<=limit
function usable(peer,zone){
  const s=peer?.state
  return s?.scene===zone&&peer.online!==false&&Number.isSafeInteger(peer.id)&&peer.id>0&&
    Number.isFinite(s.x)&&Number.isFinite(s.z)&&Number.isFinite(s.y)&&Number.isFinite(s.yaw)&&Number.isFinite(s.pitch)&&
    s.height>=140&&s.height<=205&&Number.isInteger(s.height)&&index(s.look,29)&&index(s.pose,8)&&
    index(s.gesture,31)&&index(s.car,32)&&index(s.right,12)&&index(s.left,5)
}

// Shared spawn points and passengers may briefly put the camera inside
// another body. Keep its resources warm, but do not draw its inner shell.
function inside(eye,s,body,unit){
  const dy=eye.y-s.y
  if(dy<-.07*unit||dy>(body?.height||s.height*.01*unit)+.16*unit)return false
  const x=eye.x-s.x,z=eye.z-s.z
  if(!body?.vehicle)return x*x+z*z<(.29*unit)**2
  const sn=Math.sin(s.yaw),cs=Math.cos(s.yaw)
  return Math.abs(x*cs-z*sn)<body.width*.49&&Math.abs(x*sn+z*cs)<body.length*.51
}

function groundShadow(){
  const map=radial()
  const plane=new PlaneGeometry(1,1)
  const material=new MeshBasicMaterial({map,color:0x142333,transparent:true,depthWrite:false,opacity:.64})
  function create(){
    const mark=new Mesh(plane,material)
    mark.name='同行 · 接触阴影'
    mark.raycast=()=>{}
    mark.rotation.order='YXZ'
    mark.rotation.x=-Math.PI/2
    return mark
  }
  return {create,dispose(){plane.dispose();material.dispose();map.dispose()}}
}

// All frame parents stay untransformed. Each child owns its already
// interpolated transform. The loop never advances game state or emits input.
export function createCompanions({scene,zone}){
  if(zone!=='street'&&zone!=='roof')throw new TypeError('同行场景必须为 street 或 roof')
  const unit=zone==='roof'?1:.2
  const slots=new Map(),pool=new Map(),seen=new Set(),occupied=[]
  const bounds=new Sphere(),vp=new Matrix4(),view=new Frustum(),eye=new Vector3()
  const layer=new Group()
  layer.name='同行'
  layer.userData.companionLayer=true
  let labels=true,disposed=false,shadow=null,tick=0
  scene.add(layer)

  function drop(slot){
    slot.frame.removeFromParent()
    slot.body?.dispose()
    slot.badge?.dispose()
    slots.delete(slot.id)
  }

  function hide(slot){
    if(!slot?.frame.visible)return
    slot.frame.visible=false
    slot.body?.fullFace?.()
  }

  function setLabelsVisible(on){
    labels=!!on
    if(!labels)for(const p of slots.values()){
      if(p.badge)p.badge.root.visible=false
      p.body?.fullFace?.()
    }
  }

  function update(peers,dt,camera,lensPeer=null,shared=0,canvas=null){
    if(disposed)return
    seen.clear()
    occupied.length=0
    const step=Number.isFinite(dt)?Math.max(0,Math.min(dt,.15)):0
    tick+=step
    if(camera){
      camera.getWorldPosition(eye)
      view.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    }
    const buffer=zone==='street'&&labels&&!phoneLens.active&&lensPeer===null&&!shared?canvas:null
    let built=false
    for(const peer of peers||[]){
      if(seen.size>=7)break
      if(!usable(peer,zone)||seen.has(peer.id))continue
      const {state:s,id}=peer
      const pose=poseNames[s.pose]
      const model=pose==='drive'?carFor(s.car):null
      const key=model?model.id:s.look
      let p=slots.get(id)
      bounds.center.set(s.x,s.y+unit,s.z)
      const d=camera?bounds.center.distanceTo(eye)/unit:0
      const limit=model?86:54
      if(d>limit+(p?8:0))continue
      seen.add(id)
      if(lensPeer!==null&&id!==lensPeer){
        hide(p)
        continue
      }
      bounds.radius=(model?3.7:1.55)*unit
      if(camera&&(!view.intersectsSphere(bounds)||inside(eye,s,p?.key===key?p.body:null,unit))){
        hide(p)
        continue
      }
      if(!p){
        const frame=new Group()
        frame.name='同行 #'+id
        layer.add(frame)
        p={id,frame,changes:0,ready:0}
        slots.set(id,p)
      }
      if(p.key!==key){
        // Stagger expensive joins. The first transition is immediate, but
        // rapid changes of look or vehicle cannot rebuild at packet rate.
        if(built||tick<p.ready){
          hide(p)
          continue
        }
        p.body?.dispose()
        p.body=model?makeVehicle(pool,model,unit):makeWalker(outfits[s.look],unit,pool)
        p.frame.add(p.body.root)
        p.key=key
        if(p.changes++>0)p.ready=tick+.32
        built=true
        if(camera&&model&&inside(eye,s,p.body,unit)){
          hide(p)
          continue
        }
      }
      p.frame.visible=true
      if(model)p.body.occupy(d<=32?id===shared?2:1:0)
      p.body.frame(s,pose,step,camera,d,buffer)
      p.x=s.x
      p.y=s.y
      p.z=s.z

      if(typeof document!=='undefined'){
        if(!p.mark){
          shadow??=groundShadow()
          p.mark=shadow.create()
          p.frame.add(p.mark)
        }
        p.mark.visible=pose!=='jump'
        p.mark.position.set(s.x,s.y+.012*unit,s.z)
        p.mark.rotation.y=s.yaw
        if(model)p.mark.scale.set(p.body.width*1.34,p.body.length*1.21,1)
        else if(p.body.riding)p.mark.scale.set(1.4*unit,2.43*unit,1)
        else p.mark.scale.set(1.52*unit,1.28*unit,1)
      }

      const height=p.body.height
      // Opaque geometry occludes the sprite per fragment. Also test the
      // head in the street grid to suppress labels peeking above a fence.
      const show=camera&&labels&&!phoneLens.active&&d<29&&d>.45&&
        (zone==='roof'||sweepAt(eye.x,eye.z,s.x,s.z,.008,eye.y-.075,s.y+height*.89-.075)>=1)
      if(show){
        if(!p.badge){
          p.badge=makeBadge(id)
          p.frame.add(p.badge.root)
        }
        p.badge.show(peer,camera,s.y+height+.19*unit,occupied)
      }else if(p.badge)p.badge.root.visible=false
    }
    for(const p of slots.values())if(!seen.has(p.id))drop(p)
  }

  function subjects(){
    const result=[]
    for(const p of slots.values()){
      if(!p.frame.visible||!p.body||p.body.vehicle)continue
      result.push({x:p.x,z:p.z,y:p.y,height:p.body.height,visible:true})
    }
    return result
  }
  function dispose(){
    if(disposed)return
    disposed=true
    for(const p of slots.values())drop(p)
    shadow?.dispose()
    seen.clear()
    occupied.length=0
    layer.removeFromParent()
  }
  function focus(id,canvas,exposing){
    const p=slots.get(id)
    if(p?.frame.visible){
      p.body?.fullFace?.()
      p.body?.focus?.(canvas,exposing)
    }
  }
  return {update,dispose,setLabelsVisible,subjects,focus}
}
