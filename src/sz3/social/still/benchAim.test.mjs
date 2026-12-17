import {test,afterEach} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {gesturePose,stopGesture} from '../../avatar/gestures.js'
import {seatNear} from '../../avatar/seats.js'
import {aimOnFoot} from '../../movement/aimOnFoot.js'
import {footLook} from '../../movement/footLook.js'
import {newPortrait,adjustPortrait} from '../../portrait.js'
import {benchPair} from './benchPair.js'
import {benchView} from './benchView.js'

const pos=[-97,-195.13]
const seat=seatNear(...pos)
const peer=seatNear(...pos,null,[{state:{scene:'street',pose:6,x:seat.x,y:seat.floor,z:seat.z}}])
const friend={state:{scene:'street',pose:6,x:peer.x,y:peer.floor,z:peer.z}}
function scene(aspect,hz,angle){
  const camera=new PerspectiveCamera(55,aspect,.01,500)
  camera.rotation.order='YXZ'
  const framing={reduce:{matches:false}}
  const yaw=seat.yaw,c=Math.cos(yaw),s=Math.sin(yaw),dt=1/hz
  const pitch=Object.freeze({current:-.105})
  const player=Object.freeze({yaw, pos})
  const spring={step:()=>({x:0,y:0})}
  const model={visible:true}
  Object.assign(gesturePose,{id:'sit',weight:1,time:2,seat,eyeOffset:-.076})
  const shot={...benchPair(gesturePose,[friend]),angle}
  function step(mode='third',portrait=null){
    aimOnFoot(camera,model,{current:null},{height:0},...pos,seat.floor,.3344,.3144,
      framing,spring,dt,dt,s,c,yaw,portrait,!!portrait,0,{camMode:mode},pitch,player)
    camera.updateMatrixWorld(true)
    return camera.position.clone()
  }
  function check(){
    for(const actor of [seat,peer])for(const hand of [-.071,.071]){
      for(const [height,front] of [[0,.106],[.29,0],[.193,.115]]){
        const point=new Vector3(actor.x+c*hand+s*front,seat.floor+height,actor.z-s*hand+c*front)
        const p=point.project(camera)
        assert.ok(Math.abs(p.x)<.96&&Math.abs(p.y)<.96&&Math.abs(p.z)<1)
      }
    }
    assert.ok(model.visible)
  }
  return {step,shot,check,camera,framing,pitch}
}

afterEach(()=>{
  stopGesture()
  footLook.reset()
  benchView.shot=null
  benchView.manual=false
})

test('福田站同一长椅，桌面、横屏、竖屏及左右让位角都能放下双人的外臂、鞋尖、头顶和杯子',()=>{
  for(const aspect of [1180/690,375/812,844/390])for(const angle of [-.45,0,.45]){
    const {step,check,camera,shot}=scene(aspect,60,angle)
    const far=step()
    const fov=camera.fov
    benchView.shot=shot
    for(let i=0;i<42;i++)step()
    check()
    assert.ok(camera.position.distanceTo(far)>.45)
    assert.equal(camera.fov,fov)
    benchView.shot=null
    for(let i=0;i<42;i++)step()
    assert.ok(camera.position.distanceTo(far)<1e-7)
  }
})

test('20、60、120 帧中起身第一步无瞬移，末态和普通第三人称相同',()=>{
  for(const hz of [20,60,120]){
    const {step,shot,framing}=scene(375/812,hz,0)
    benchView.shot=shot
    for(let i=0;i<hz;i++)step()
    const close=step()
    stopGesture()
    benchView.shot=null
    assert.ok(close.distanceTo(step())<.06)
    for(let i=0;i<hz;i++)step()
    assert.equal(framing.bench,null)
    const ref=step()
    assert.ok(ref.distanceTo(close)>.55)
    assert.ok(step().distanceTo(ref)<1e-8)
  }
})

test('右键旋转即时生效，释放回到合影位置，特写和第一人称抢占，不改用户俯仰',()=>{
  const {step,shot,camera,framing,pitch}=scene(1180/690,60,0)
  benchView.shot=shot
  for(let i=0;i<36;i++)step()
  const close=step()
  footLook.start()
  benchView.manual=true
  footLook.move(100,12)
  assert.ok(step().distanceTo(close)>.02)
  footLook.end()
  for(let i=0;i<20;i++)step()
  benchView.manual=false
  for(let i=0;i<34;i++)step()
  assert.ok(step().distanceTo(close)<.0001)
  const portrait=newPortrait()
  adjustPortrait(portrait,.4,seat.yaw)
  step('third',portrait)
  assert.equal(framing.bench,null)
  assert.ok(camera.fov<=42)
  const first=step('first')
  assert.equal(framing.bench,null)
  assert.ok(Math.hypot(first.x-seat.x,first.z-seat.z)<.001)
  assert.equal(pitch.current,-.105)
})
