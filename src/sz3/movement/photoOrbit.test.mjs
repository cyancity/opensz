import {afterEach,test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {avatarScale,eyeHeight} from '../avatar/appearance.js'
import {phoneLens,turnLens} from '../hand/state.js'
import {postcards} from '../postcard/runtime.js'
import {responsiveFov} from '../touch/fov.js'
import {streetFloorAt} from '../geo/streetFloor.js'
import {aimOnFoot} from './aimOnFoot.js'
import {photoOrbit} from './photoOrbit.js'

const screens=[[1180,690,false],[844,390,true],[375,812,true],[320,915,true],[1024,768,true]]
const dt=1/60,x=-91.55,z=-195.51,yaw=Math.PI/2,floor=streetFloorAt(x,z)
const player=Object.freeze({yaw}),pitch=Object.freeze({current:-.105})
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} vs ${b}`)
const original={...phoneLens}
afterEach(()=>{
  postcards.stop()
  delete phoneLens.pair
  Object.assign(phoneLens,original)
})

function render(camera,height,camMode='third'){
  const eye=eyeHeight({height})
  aimOnFoot(camera,{visible:true},{current:null},{height:0},x,z,floor,eye,eye-.02,
    {reduce:{matches:true}},{step:()=>({x:0,y:0})},dt,dt,0,1,0,null,false,0,
    {camMode,appearance:{height}},pitch,player)
  camera.updateMatrixWorld()
}

function checkBody(camera,height,w,h){
  const scale=avatarScale({height})
  // Model centimetres, including both heels and the tips of the soles.
  function project(side,y,front){
    const p=new Vector3(x+front*scale,floor+y*scale,z-side*scale).project(camera)
    assert.ok(Math.abs(p.x)<1&&Math.abs(p.z)<1)
    return (1-p.y)/2
  }
  const top=project(0,188,10)
  const label=`${w}×${h} / ${height} cm`
  assert.ok(top*h>=54+8&&top<.22,`${label} hair ${top}`)
  for(const side of [-11,11]){
    project(side*3,130,7)
    for(const front of [-9,20]){
      const bottom=1-project(side,0,front)
      assert.ok(bottom>=.04,`${label} shoe ${bottom}`)
      if(h>560)assert.ok(bottom*h>=90+8,`${label} shutter ${bottom}`)
    }
  }
  assert.ok(project(0,0,0)-project(0,180,0)>.58,label)
}

test('按触屏和桌面实际视野投影，150–200 cm 站姿头脚避开控件，鞋底留出至少 4%',()=>{
  for(const [w,h,mobile] of screens){
    const aspect=w/h,fov=responsiveFov(48,aspect,mobile)
    const camera=new PerspectiveCamera(fov,aspect,.01,195)
    for(let height=150;height<=200;height++){
      const eye=eyeHeight({height})
      const {anchor,distance,angle}=photoOrbit({pitch:0},null,dt,aspect,fov,floor+eye,eye,true)
      camera.position.set(x+distance*Math.cos(angle),anchor+distance*Math.sin(angle),z)
      camera.lookAt(x,anchor,z)
      camera.updateMatrixWorld()
      checkBody(camera,height,w,h)
    }
  }
})

test('原街拍站位合影结束，重拍从街景切回自拍，沿用本人朝向与当前视角',()=>{
  for(const [w,h] of screens.slice(0,3))for(const height of [150,180,200]){
    const camera=new PerspectiveCamera(55,w/h,.01,195)
    camera.rotation.order='YXZ'
    Object.assign(phoneLens,{active:true,selfie:true,pair:{started:true,aim(cam){
      cam.position.set(1,2,3)
      return true
    }}})
    render(camera,height)
    assert.deepEqual(camera.position.toArray(),[1,2,3])
    phoneLens.pair=null
    phoneLens.selfie=false
    render(camera,height)
    near(camera.position.y,floor+eyeHeight({height}))
    phoneLens.selfie=true
    for(const mode of ['first','third','overlook']){
      render(camera,height,mode)
      near(camera.fov,responsiveFov(48,w/h))
      near(camera.rotation.y,yaw)
      checkBody(camera,height,w,h)
    }
  }
})

test('拖动后保持偏航和俯仰，连续帧与横竖切换均不抢镜，退出恢复步行视角',()=>{
  const camera=new PerspectiveCamera(55,16/9,.01,195)
  camera.rotation.order='YXZ'
  Object.assign(phoneLens,{active:true,selfie:true})
  turnLens(phoneLens,-.37,.21)
  for(const aspect of [16/9,375/812,375/812,844/390]){
    camera.aspect=aspect
    camera.updateProjectionMatrix()
    render(camera,180)
    near(camera.rotation.y,yaw-.37)
    near(camera.rotation.x,.21-.14)
    near(phoneLens.yaw,-.37)
    near(phoneLens.pitch,.21)
  }
  turnLens(phoneLens,0,1)
  render(camera,200)
  near(camera.rotation.x,.72-.14)
  assert.ok(camera.position.y>floor)
  turnLens(phoneLens,0,-.04)
  render(camera,200)
  near(camera.rotation.x,.68-.14)
  Object.assign(phoneLens,original)
  render(camera,180,'first')
  near(camera.rotation.x,pitch.current)
  near(camera.rotation.y,0)
})

test('已选取景点保留原地标轨道、方向和模式',()=>{
  Object.assign(phoneLens,{active:true,selfie:true})
  turnLens(phoneLens,-.12,.24)
  for(const mode of ['solo','pair']){
    assert.ok(postcards.start('station',mode))
    const active=postcards.getState().active
    const camera=new PerspectiveCamera(55,375/812,.01,195)
    render(camera,150)
    const anchor=floor+eyeHeight({height:150})-.064
    near(camera.position.distanceTo(new Vector3(x,anchor,z)),.53)
    near(camera.position.y,anchor+.53*Math.sin(.14-.24))
    near(Math.atan2(camera.position.x-x,camera.position.z-z),yaw-.12)
    assert.equal(postcards.getState().active,active)
  }
})
