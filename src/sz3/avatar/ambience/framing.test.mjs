import {test,afterEach} from 'node:test'
import assert from 'node:assert/strict'
import {conversationFrame} from './framing.js'
import {PerspectiveCamera,Vector3} from 'three'
import {gesturePose} from '../gestures.js'
import {aimOnFoot} from '../../movement/aimOnFoot.js'
import {footLook} from '../../movement/footLook.js'
import {lookInput} from '../../../perf/look.js'
import {streetFloorAt} from '../../geo/streetFloor.js'
import {freeStep,canTalk} from '../crowdGround.js'
import {makeAvatar} from '../character.js'
import {avatarScale} from '../appearance.js'
import {createGestureRig} from '../gestureRig.js'
import {hands} from '../../hand/state.js'
import {gripMask,RIGHT} from '../../hand/handMask.js'

function scene(aspect,distance,hz=60,own=180,visitor=180,angle=0){
  const camera=new PerspectiveCamera(55,aspect,.01,500)
  camera.rotation.order='YXZ'
  const framing={reduce:{matches:false}}
  const x=-99,z=-195.48,ground=streetFloorAt(x,z)
  const topic={x:x-Math.sin(angle)*distance,z:z-Math.cos(angle)*distance,height:visitor/500,id:'6',generation:2}
  topic.y=streetFloorAt(topic.x,topic.z)
  const eye=own*.3344/180,faceY=topic.y+visitor*.3344/180
  const player={yaw:Math.PI,pos:[x,z],moving:false}
  const spring={step:()=>({x:0,y:0})}
  const model={visible:true},pitch={current:-.105}
  const dt=1/hz
  function talk(person=topic){
    gesturePose.streetCardOpen=!!person
    gesturePose.streetSpeaker=person
  }
  function step(mode='third',yaw=0,s={}){
    const state={camMode:mode,...s}
    model.visible=mode!=='first'
    aimOnFoot(camera,model,{current:null},{height:0},x,z,ground,eye,eye-.02,framing,spring,
      dt,dt,Math.sin(yaw),Math.cos(yaw),yaw,null,false,0,state,pitch,player)
    camera.updateMatrixWorld(true)
    return camera.position.clone()
  }
  function project(y=faceY,dx=0,dz=0){
    const point=new Vector3(topic.x+dx,y,topic.z+dz).project(camera)
    return {x:(1+point.x)/2,y:(1-point.y)/2,z:point.z}
  }
  return {camera,framing,topic,faceY,talk,step,project,player,pitch,model,ground}
}

afterEach(()=>{
  gesturePose.streetCardOpen=false
  gesturePose.streetSpeaker=null
  footLook.reset()
})

test('福田站 1.5 米与 7.8 米交谈，近远、高矮、窄屏均有净空，脸不被玩家与卡片挡住',()=>{
  for(const aspect of [390/844,844/390,16/9]){
    for(const d of [.15,.3,1.56])for(const height of [150,200])for(const h of [160,190]){
      const {step,talk,camera,project,faceY,topic,player,framing,model}=scene(aspect,d,30,height,h)
      const [x,z]=player.pos
      assert.ok(freeStep(x,z,0)&&freeStep(topic.x,topic.z,0)&&canTalk(x,z,topic))
      talk(null)
      step()
      const fov=camera.fov
      talk()
      for(let j=0;j<24;j++)step()
      assert.equal(framing.street.weight,1)
      assert.equal(camera.fov,fov)
      assert.equal(model.visible,true)
      const top=project(topic.y+topic.height+.003)
      const bottom=project(faceY-.025)
      const face=project()
      assert.ok(top.y>.12&&bottom.y<(aspect>1?.55:.49)&&Math.abs(face.z)<1)
      assert.ok(Math.abs(face.x-(aspect>1?.56:.5))<.025)
      assert.ok(Math.abs(face.y-(aspect>1?.4:.33))<.015)
      for(const side of [-.022,.022]){
        const edge=project(faceY,side)
        assert.ok(edge.x>(aspect>1?.45:.08)&&edge.x<.93)
      }
      // Distance of the eye-to-camera ray from the centre of the player's head.
      const cx=camera.position.x,cz=camera.position.z
      const clearance=Math.abs((x-cx)*(topic.z-cz)-(z-cz)*(topic.x-cx))/Math.hypot(topic.x-cx,topic.z-cz)
      assert.ok(clearance>.075)
    }
  }
})

test('20 / 60 / 120 帧均平滑进入与离开，随后精确回到起初跟随镜头',()=>{
  for(const hz of [20,60,120]){
    const {step,talk,camera,framing,player,pitch}=scene(390/844,.3,hz)
    talk(null)
    const home=step(),q=camera.quaternion.clone()
    talk()
    assert.ok(step().distanceTo(home)<.06)
    for(let j=0;j<hz;j++)step()
    const close=step()
    assert.ok(close.distanceTo(home)>.9)
    talk(null)
    assert.ok(step().distanceTo(close)<.06)
    for(let j=0;j<hz;j++)step()
    assert.equal(framing.street,null)
    assert.ok(step().distanceTo(home)<1e-7)
    assert.ok(camera.quaternion.angleTo(q)<1e-6)
    assert.equal(player.yaw,Math.PI)
    assert.equal(pitch.current,-.105)
  }
})

test('进入会话、打断与快速换页都不修改第一人称、手动控制和已选镜头',()=>{
  for(const action of ['first','panel','move','pointer','right','reduce']){
    const {step,talk,camera,framing,player}=scene(16/9,.3)
    talk(null)
    const standard=step('first')
    const view=camera.quaternion.clone()
    const follow=step()
    talk()
    if(action==='first'){
      for(let j=0;j<45;j++)assert.ok(step('first').distanceTo(standard)<1e-8)
      assert.ok(camera.quaternion.angleTo(view)<1e-7)
    }else{
      for(let j=0;j<45;j++)step()
      const yaw=camera.rotation.y
      if(action==='panel')step('third',0,{panel:'phone'})
      if(action==='move'){player.moving=true;step();player.moving=false}
      if(action==='pointer'){
        lookInput.sequence++
        step('third',.12)
        assert.ok(camera.rotation.y>yaw+.10)
      }
      if(action==='right'){
        footLook.start()
        footLook.move(48,12)
        step()
        assert.ok(Math.abs(camera.rotation.y-yaw)>.015)
        footLook.end()
      }
      if(action==='reduce'){framing.reduce.matches=true;step();framing.reduce.matches=false}
    }
    for(let j=0;j<60;j++)step()
    assert.ok(step().distanceTo(follow)<1e-7,action)
    assert.equal(framing.street.stopped,true)
    talk(null)
    step()
    assert.equal(framing.street,null)
  }
})

test('只在开场试探两肩，站柱挡住则换肩，两侧均挡或选中身后的人不会穿墙抢镜',()=>{
  const {topic,player,ground}=scene(16/9,.3)
  const [x,z]=player.pos
  const args=[topic,.05,'third',0,-.105,x,z,ground+.3344,ground,false,false]
  let probes=0
  const firstBlocked=()=>++probes===1?.3:1
  const framing={}
  for(let j=0;j<25;j++)assert.ok(conversationFrame(framing,...args,firstBlocked).side>0)
  assert.equal(probes,3)
  const wall={}
  assert.equal(conversationFrame(wall,...args,()=>.2),null)
  assert.equal(conversationFrame(wall,...args,()=>1),null)
  topic.z=z+.3
  assert.equal(conversationFrame({},...args,()=>1),null)
})

test('主角实际蒙皮的手指、手腕和前臂不扫过对方的眼睛，持杯换手或双手提物均成立',t=>{
  const saved={...hands},layer=createGestureRig()
  t.after(()=>{Object.assign(hands,saved);layer.dispose()})
  const v=new Vector3(),ray=new Vector3()
  for(const height of [180,200]){
    const actor=makeAvatar({height}),scale=avatarScale({height})
    t.after(()=>actor.dispose())
    const {mesh,rig}=actor,{position,skinIndex}=mesh.geometry.attributes
    const ids=new Set(Object.entries(rig.ids).filter(([name])=>/thumb|knuckles|wrist|elbow/.test(name)).map(([,id])=>id))
    const verts=[]
    for(let i=0;i<position.count;i++)if(ids.has(skinIndex.getX(i)))verts.push(i)
    assert.ok(verts.length>1500)
    for(const d of [.15,.3])for(const item of ['none','tea','both']){
      const cup={item:'tea',side:'right'}
      Object.assign(hands,{item:item==='none'?null:'tea',left:item==='both'?{item:'bag'}:null,
        right:item==='none'?null:cup,hidden:false,action:null})
      const {step,talk,camera,player,topic,ground,faceY}=scene(16/9,d,30,height,180)
      talk()
      for(let i=0;i<25;i++)step()
      const eye=camera.position
      ray.set(topic.x,faceY,topic.z+.021).sub(eye)
      const distance=ray.length()
      ray.normalize()
      for(let i=0;i<22;i++){
        const g={id:'wave',weight:1,time:.3+i*.08,slide:0,slideJump:0}
        const mask=gripMask(hands,g,performance.now())
        actor.pose(.08,0,false,null)
        layer.apply(actor,g,scale,mask===RIGHT?-1:mask?1:0)
        mesh.updateMatrixWorld(true)
        // Project each skinned vertex onto the partner's eye plane. The
        // player faces -Z. Keep an 8.5 cm radius clear around the eyes.
        for(const j of verts){
          v.fromBufferAttribute(position,j)
          mesh.applyBoneTransform(j,v)
          v.set(player.pos[0]-v.x*scale,ground+v.y*scale,player.pos[1]-v.z*scale).sub(eye)
          const depth=v.dot(ray)
          if(depth<=0||depth>=distance)continue
          assert.ok(v.addScaledVector(ray,-depth).length()*distance/depth>.017)
        }
      }
    }
  }
})
