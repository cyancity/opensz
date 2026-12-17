import {Group,Mesh,MeshStandardMaterial,Quaternion,Vector3} from 'three'
import {canShowHand,firstPersonPose,makeMotion,poseHeldArm,sampleAction} from './kinematics.js'
import {propGeometry} from './props.js'
import {fitSleeve,gripGeometry} from './grip.js'
import {LEFT,RIGHT,MEAL,SEATED,gripMask} from './handMask.js'
export {LEFT,RIGHT,gripMask}

const faceCamera=new Quaternion(0,1,0,0),cm=new Vector3(.002,.002,.002)

function makeGrip(root,material,name){
  const handle=new Group(),m=makeMotion()
  handle.name=name
  handle.visible=false
  root.add(handle)
  let prop=null,hand=null,item=null,color=null,skin=null,cloth=null,side=0,pack=null,variant=null
  function create(geometry){
    const obj=new Mesh(geometry,material)
    handle.add(obj)
    return obj
  }
  function release(mesh){
    if(mesh){
      handle.remove(mesh)
      mesh.geometry.dispose()
    }
    return null
  }
  function equip(hands,first,tone,dye){
    const bundle=hands.pack?.length>1?hands.pack:null
    if(!prop||item!==m.item||pack!==bundle||(!bundle&&(color!==hands.color||variant!==hands.variant))){
      prop=release(prop)
      if(item!==m.item)hand=release(hand)
      item=m.item
      color=hands.color
      pack=bundle
      variant=hands.variant
      prop=create(propGeometry(item,color,pack,variant))
    }
    if(first&&(!hand||side!==m.side||tone!==skin||dye!==cloth)){
      hand=release(hand)
      side=m.side
      skin=tone
      cloth=dye
      hand=create(gripGeometry(item,side,skin,cloth))
      // The screen-anchored sleeve extends beyond its original static bounds.
      hand.frustumCulled=false
    }
    if(hand)hand.visible=first
  }
  function show(hands,actor,camera,first,tone,dye,now,step,seated=false,cupTuck=0){
    handle.visible=!!hands
    if(!hands)return
    sampleAction(m,hands,now,first?0:cupTuck)
    m.seated=seated
    equip(hands,first,tone,dye)
    if(item==='bite'){
      const g=prop.geometry
      g.setDrawRange(0,m.swallow?g.userData.sticks:g.index.count)
    }
    if(first){
      firstPersonPose(m,camera,now,step)
      fitSleeve(hand.geometry,m,camera)
    }else poseHeldArm(m,actor)
    handle.position.copy(m.point)
    handle.quaternion.copy(m.rotation)
  }
  function dispose(){
    prop=release(prop)
    hand=release(hand)
  }
  return {show,dispose,handle}
}

// Share geometry across cameras. A five-bag cluster is one draw. Bowl and
// chopsticks borrow both hands for a bite, without detaching paid items.
export function makePresentation(){
  const root=new Group(),rotation=new Quaternion()
  const material=new MeshStandardMaterial({vertexColors:true,roughness:.61,metalness:.048})
  root.name='随身物品'
  root.visible=false
  root.matrixAutoUpdate=false
  const right=makeGrip(root,material,'右手'),left=makeGrip(root,material,'左手')
  const mealL={item:'bowl',side:'left',action:'eat'},mealR={item:'bite',side:'right',action:'eat'}
  let bowl,bite,x=null,z=null,step=0
  function frame(hands,actor,model,camera,state,driving,pos,tone,dye,now,dt,mask=gripMask(hands,null,now)){
    root.visible=false
    if(!mask||!actor||!model||!canShowHand(hands,driving,state.ride))return
    const first=state.camMode==='first'&&!state.portrait
    if(!first&&(!model.visible||state.camMode==='overlook'))return
    const moving=x!==null&&(pos[0]!==x||pos[1]!==z)
    step+=(Number(moving)-step)*(1-Math.exp(-12*Math.min(dt,.1)))
    if(mask&MEAL){
      bowl??=makeGrip(root,material,'饭碗')
      bite??=makeGrip(root,material,'筷子')
      left.handle.visible=right.handle.visible=false
      mealL.start=mealR.start=hands.start
      mealL.duration=mealR.duration=hands.duration
      bowl.show(mealL,actor,camera,first,tone,dye,now,step)
      bite.show(mealR,actor,camera,first,tone,dye,now,step)
    }else{
      if(bowl)bowl.handle.visible=bite.handle.visible=false
      left.show(mask&LEFT?hands.left||hands:null,actor,camera,first,tone,dye,now,step,!!(mask&SEATED))
      right.show(mask&RIGHT?hands.right||hands:null,actor,camera,first,tone,dye,now,step,false,state.cupTuck)
    }
    if(first)root.matrix.compose(camera.position,rotation.copy(camera.quaternion).multiply(faceCamera),cm)
    else{
      const spine=actor.rig.joints.spine
      spine.updateWorldMatrix(true,false)
      root.matrix.copy(spine.matrixWorld)
    }
    x=pos[0]
    z=pos[1]
    root.matrixWorldNeedsUpdate=root.visible=true
  }
  function dispose(){
    left.dispose()
    right.dispose()
    bite?.dispose()
    bowl?.dispose()
    material.dispose()
    root.visible=false
  }
  return {root,frame,dispose}
}
