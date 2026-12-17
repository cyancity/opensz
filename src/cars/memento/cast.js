import {Group,PlaneGeometry,Mesh,MeshBasicMaterial} from 'three'
import {makeAvatar} from '../../sz3/avatar/character.js'
import {createGestureRig} from '../../sz3/avatar/gestureRig.js'
import {outfits} from '../../sz3/avatar/lookbook.js'
import {radial} from '../../sz3/avenue/streetKit.js'
import {roofPose} from '../../sz3/social/pose.js'
import {seated} from './framing.js'

// This layer contains model geometry and contact shadows only. Public outfit
// indices are sufficient for the second subject. A local custom appearance
// stays local and never modifies the shared, metre-scale roof state.
function subject(profile,scale,shadow){
  const actor=makeAvatar(profile)
  const rig=createGestureRig()
  const root=new Group(),body=new Group(),mark=new Mesh(shadow.plane,shadow.material)
  mark.rotation.x=-Math.PI/2
  body.scale.setScalar(scale)
  body.add(actor.mesh)
  root.add(body,mark)
  const g={time:0,id:null,weight:1,seat:null,slide:0,slideJump:0,lean:0}
  function pose(s,dt,camera,gesture){
    body.position.set(s.x,s.y,s.z)
    body.rotation.y=seated(s)?s.yaw:Math.atan2(camera.position.x-s.x,camera.position.z-s.z)
    mark.position.set(s.x,s.y+.013,s.z)
    actor.pose(dt,0,false,null)
    const action=seated(s)?'sit':gesture
    if(action!==g.id){g.time=0;g.id=action}
    g.time+=dt
    g.seat=seated(s)?{height:s.x>=10&&s.z>1.45?.5015:.483}:null
    rig.apply(actor,g,scale,0)
  }
  function dispose(){
    root.removeFromParent()
    rig.dispose()
    actor.dispose()
  }
  return {root,pose,dispose}
}

export function createCast(scene){
  const root=new Group()
  const shadow={map:typeof document==='undefined'?null:radial(),plane:new PlaneGeometry(1.55,1.31)}
  shadow.material=new MeshBasicMaterial({map:shadow.map,color:0x142337,transparent:true,depthWrite:false,opacity:.65})
  const cast=[]
  root.name='天台 · 取景'
  scene.add(root)
  function trim(n){
    while(cast.length>n)cast.pop().dispose()
  }
  const self=(walk,style)=>roofPose(walk,style,null)
  function show(subjects,appearance,dt,camera,gesture){
    trim(subjects.length)
    for(const [i,s] of subjects.entries()){
      const id=i?s.look+'-'+s.height:appearance
      const profile=i?{look:outfits[s.look].id}:appearance
      if(cast[i]?.id!==id){
        trim(i)
        const member=subject(profile,s.height/18000,shadow)
        member.id=id
        cast.push(member)
        root.add(member.root)
      }
      cast[i].pose(s,Math.min(.08,dt),camera,i?null:gesture)
    }
  }
  return {self,show,clear:()=>trim(0),dispose(){
    trim(0)
    root.removeFromParent()
    shadow.map?.dispose();shadow.plane.dispose();shadow.material.dispose()
  }}
}
