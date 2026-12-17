import {afterEach,test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {FOOT_PITCH,radiansForDrag} from '../../perf/look.js'
import {quality} from '../../perf/settings.js'
import {roadZ} from '../avenue/axis.js'
import {bays} from '../avenue/boulevardDetails.js'
import {sz} from '../store.js'
import {touch} from '../touch/input.js'
import {aimOnFoot} from './aimOnFoot.js'
import {footLook} from './footLook.js'
import {createWalker} from './walker.js'

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} vs ${b}`)
const pixels=angle=>angle/radiansForDrag(1)
const streetX=-91.55,streetZ=roadZ(streetX,1)
afterEach(footLook.reset)

function frame(mode='first',{dt=1/60,x=streetX,z=streetZ,yaw=0,pitch={current:0},body={yaw:Math.PI}}={}){
  const camera=new PerspectiveCamera(55,16/9,.01,500)
  camera.rotation.order='YXZ'
  const model={visible:mode==='third'}
  aimOnFoot(camera,model,{current:null},{height:0},x,z,0,.34,.32,
    {reduce:{matches:true}},{step:()=>({x:0,y:0})},dt,dt,Math.sin(yaw),Math.cos(yaw),yaw,
    null,false,0,{camMode:mode},pitch,body)
  return {camera,model,direction:camera.getWorldDirection(new Vector3())}
}

test('未开始、松手和重置后均忽略鼠标，重置清除未消费的输入',()=>{
  footLook.move(100,100)
  near(frame().camera.rotation.y,0)
  footLook.start()
  footLook.move(100,100)
  footLook.reset()
  footLook.move(100,100)
  const {camera}=frame()
  near(camera.rotation.y,0)
  near(camera.rotation.x,0)
  footLook.start()
  footLook.end()
  footLook.move(100,100)
  near(frame().direction.z,-1)
})

test('沿用鼠标两轴设置和第一人称俯仰倍率，极限处反拖立即生效',t=>{
  const saved={...quality}
  t.after(()=>Object.assign(quality,saved))
  Object.assign(quality,{sensitivity:1.2,horizontal:.5,vertical:1.1,curve:'linear'})
  const pitch=Object.freeze({current:-.1})
  for(const mode of ['first','third']){
    footLook.reset()
    footLook.start()
    // 保持第三人称镜头在地面限位以上，单独验证俯仰倍率。
    footLook.move(100,-30)
    const {camera}=frame(mode,{yaw:.5,pitch})
    near(camera.rotation.y,.5-radiansForDrag(100))
    near(camera.rotation.x,-.1+radiansForDrag(30,false,1,true)*(mode==='first'?.7:1))
  }
  footLook.reset()
  footLook.start()
  footLook.move(0,-10000)
  near(frame().camera.rotation.x,FOOT_PITCH.first[1])
  footLook.move(0,10)
  near(frame().camera.rotation.x,FOOT_PITCH.first[1]-radiansForDrag(10,false,1,true)*.7)
})

test('第三人称连续绕行两圈，半圈时正对可见的人物，整圈回到背后',()=>{
  const body=Object.freeze({yaw:Math.PI})
  footLook.start()
  for(let i=1;i<=8;i++){
    footLook.move(pixels(Math.PI/2),0)
    const {camera,model,direction}=frame('third',{body})
    const angle=-i*Math.PI/2
    near(camera.position.x-streetX,1.55*Math.sin(angle))
    near(camera.position.z-streetZ,1.55*Math.cos(angle))
    near(direction.z,-Math.cos(angle))
    assert.ok(model.visible)
  }
})

test('第三人称环视保留地面限位，切入俯瞰清除偏移并等待下次开始',()=>{
  const normal=frame('overlook').camera
  footLook.start()
  footLook.move(pixels(Math.PI/2),-300)
  near(frame('third').camera.position.y,.07)
  const overhead=frame('overlook').camera
  near(overhead.position.distanceTo(normal.position),0)
  near(overhead.quaternion.angleTo(normal.quaternion),0)
  footLook.move(100,100)
  near(frame('third').direction.z,-1)
})

test('松开沿最短弧平滑回正，不受帧率影响，中途再按从当前位置继续',()=>{
  for(const fps of [25,100]){
    footLook.start()
    footLook.move(pixels(3.5*Math.PI),60)
    const start=frame().camera.rotation
    near(start.y,Math.PI/2)
    footLook.end()
    footLook.move(800,800)
    for(let i=1;i<=fps*.12;i++){
      const {camera}=frame('first',{dt:1/fps})
      assert.ok(camera.rotation.y>0&&camera.rotation.y<start.y)
      if(i===fps*.12){
        near(camera.rotation.y,start.y/2)
        near(camera.rotation.x,start.x/2)
      }
    }
    footLook.start()
    near(frame().camera.rotation.y,start.y/2)
    footLook.end()
    for(let i=0;i<fps*.24;i++)frame('first',{dt:1/fps})
    near(frame().direction.z,-1)
  }
})

test('环视到站亭玻璃一侧时裁剪相机，转回开阔处恢复跟拍距离',()=>{
  const {x,z,yaw,d}=bays(1).find(b=>b.name==='福田站')
  const pos={x:x+.34*Math.sin(yaw),z:z+3.08*d+.34*Math.cos(yaw),yaw}
  const anchor=new Vector3(pos.x,.32,pos.z)
  footLook.start()
  footLook.move(pixels(Math.PI),0)
  const blocked=frame('third',pos)
  assert.ok(blocked.camera.position.distanceTo(anchor)<.18*1.55)
  assert.equal(blocked.model.visible,false)
  footLook.move(pixels(Math.PI),0)
  const clear=frame('third',pos)
  near(clear.camera.position.distanceTo(anchor),1.55)
  assert.ok(clear.model.visible)
})

test('一三人称环视期间持续前进，身体、移动方向与基础视角不变',t=>{
  const saved={...sz},input={...touch}
  t.after(()=>{Object.assign(sz,saved);Object.assign(touch,input)})
  sz.pos=[streetX,streetZ]
  touch.y=1
  const walker=createWalker(),yaw={current:-Math.PI/2},pitch={current:0}
  footLook.start()
  footLook.move(pixels(Math.PI),40)
  for(const mode of ['first','third']){
    const before=sz.pos[0]
    const step=walker.step(1/60,yaw,pitch,.34)
    const {direction}=frame(mode,{x:sz.pos[0],z:sz.pos[1],yaw:step.yaw,pitch,body:sz})
    assert.ok(direction.x<-.95)
    near(sz.pos[0]-before,1/60)
    near(sz.pos[1],streetZ)
    near(sz.yaw,Math.PI/2)
    near(sz.viewYaw,-Math.PI/2)
    near(yaw.current,-Math.PI/2)
    near(pitch.current,0)
  }
})
