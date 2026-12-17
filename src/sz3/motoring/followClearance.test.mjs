import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {VEHICLE_SPECS} from '../../drive/powertrain.js'
import {roadZ} from '../avenue/axis.js'
import {streetFurniture} from '../collision/streetLayout.js'
import {registerBox,sweepAt} from '../collision/world.js'
import {createDriveFocus,stepDriveFocus} from '../driveFocus.js'
import {SHOP_LAYOUT,shopWindow} from '../geo/shopSigns.js'
import {followReach} from '../movement/aimOnFoot.js'
import {responsiveFov} from '../touch/fov.js'
import {createBoom,frameMoto} from './followClearance.js'
import {followSweep} from './followObstacles.js'
import {createDriverView,selectDriverView} from './driverView.js'

const tree=streetFurniture().trees.find(p=>Math.hypot(p.x-178.52847,p.z-33.97479)<.001)
const x=-91.55,z=roadZ(x,1)
const car=(u,w)=>({kind:'car',spec:VEHICLE_SPECS['city-crossover'],group:{visible:true},
  x:u*5,z:w*5,yaw:0,groundY:.075,speed:0})
const step=(v,f,far=false,yaw=0,pitch=0,hz=60,sweep=followSweep)=>
  stepDriveFocus(f,v,1/hz,far,false,()=>false,sweep,{yaw,pitch})

function view(f,v,aspect){
  const eye=new PerspectiveCamera(responsiveFov(f.fov,aspect,aspect!==16/9),aspect,.045,480)
  eye.position.set(f.x,f.y,f.z)
  eye.lookAt(f.lookX,f.lookY,f.lookZ)
  eye.updateMatrixWorld()
  const center=new Vector3(v.x/5,v.groundY+.23,v.z/5).project(eye)
  assert(Math.max(Math.abs(center.x),Math.abs(center.y),Math.abs(center.z))<1)
  return eye
}

test('车尾和侧窗贴真实树干，近远档转过车头回看，镜头与车辆之间始终有净空',()=>{
  assert(tree)
  for(const [dx,dz] of [[0,.55],[.275,0],[0,-.55]]){
    const v=car(tree.x+dx,tree.z+dz)
    // A side-looking eye used to be forced .37 u out, beyond the trunk.
    if(dx)assert(sweepAt(v.x/5,v.z/5,v.x/5-.37,v.z/5,.045,.235,.44)<1)
    for(const far of [false,true])for(const pitch of [0,-.72,.6]){
      const f=createDriveFocus()
      for(let i=0;i<=72;i++){
        const yaw=Math.PI*i/36
        step(v,f,far,yaw,pitch)
        assert.equal(followSweep(v.x/5,v.z/5,f.x,f.z,.045,.235,f.y-v.groundY),1)
        assert(f.arm>=.37&&f.y>v.groundY+v.spec.height/5+.045)
        assert.equal(v.yaw,0)
        const camera=view(f,v,[375/812,844/390,16/9][i%3])
        if(dx&&i===18){
          // Steering around a tree at full downward pitch used to crop the
          // ends of this car on portrait. Check the four actual body corners.
          for(const a of [-1,1])for(const b of [-1,1]){
            const p=new Vector3(v.x/5+a*v.spec.width/10,v.groundY+.135,
              v.z/5+b*v.spec.length/10).project(camera)
            assert(Math.abs(p.x)<1&&Math.abs(p.y)<1)
          }
        }
      }
    }
  }
})

test('贴柱静止微动不换肩，驾驶席返回与切换近远档立即重新探测',()=>{
  const v=car(tree.x,tree.z+.55)
  const follow=createDriverView(),f=createDriveFocus()
  const select=(cycle,toggle)=>selectDriverView(follow,v,cycle,toggle,false)
  assert.equal(select(false,false),'near')
  let sign=0
  for(let i=0;i<60;i++){
    const view=select(i===15,i===40||i===42)
    if(view==='seat'){
      assert(!v.group.visible)
      f.vehicle=null;sign=0
      continue
    }
    assert(v.group.visible)
    step(v,f,view==='far',.003*Math.cos(i))
    sign||=Math.sign(f.boom.turn)
    assert(sign&&Math.sign(f.boom.turn)===sign)
    assert.equal(followSweep(v.x/5,v.z/5,f.x,f.z,.045,.235,f.y-v.groundY),1)
  }
  assert.equal(follow.selected,'far')
})

test('道路净空每帧一次查询，梁下压低，驶出后渐升并恢复正常取景',()=>{
  const v=car(x,z),f=createDriveFocus()
  let n=0
  function probe(...args){n++;return followSweep(...args)}
  for(let i=0;i<20;i++)step(v,f,false,Math.PI/2,0,60,probe)
  assert.equal(n,20)
  const above=f.y
  const off=registerBox({x:x-.72,z,w:.88,d:1.25,base:.51,height:.27})
  try{
    for(let i=0;i<8;i++){
      step(v,f,false,Math.PI/2)
      assert(f.y-v.groundY<.475&&f.arm>1.2)
      assert.equal(followSweep(x,z,f.x,f.z,.045,.235,f.y-v.groundY),1)
    }
  }finally{off()}
  let prior=f.y
  for(let i=0;i<120;i++){
    step(v,f,false,Math.PI/2)
    assert(f.y>=prior-1e-8&&f.y-prior<.07)
    prior=f.y
  }
  assert.equal(f.y,above)
})

test('侧墙没有退让空间时服从实体边界，暂停下也不会隔墙看车',()=>{
  const v=car(x,z)
  v.paused=true
  const off=registerBox({x:x-.31,z,w:.18,d:3,height:3})
  try{
    const f=step(v,createDriveFocus(),false,Math.PI/2)
    assert(f.arm<.22&&x-f.x<.22)
    assert.equal(followSweep(x,z,f.x,f.z,.045,.235,f.y-v.groundY),1)
    view(f,v,375/812)
  }finally{off()}
})

test('行人与单车在树干、树冠旁转头，保留人物并看得见躯干',()=>{
  const c=new PerspectiveCamera(55,16/9,.045,480)
  for(const arm of [1.55,1.23])for(const gap of [.15,.37,.89,1.45]){
    const u=tree.x,w=tree.z+gap
    const base=.075,eye=base+(arm===1.55?.31:.269)
    for(const pitch of [0,-.45,-1.1])for(let i=0;i<48;i++){
      const yaw=Math.PI*i/24
      const wanted=new Vector3(u+Math.sin(yaw)*Math.cos(pitch)*arm,eye-Math.sin(pitch)*arm,
        w+Math.cos(yaw)*Math.cos(pitch)*arm)
      const k=followReach(c,u,w,eye,wanted,base,base)
      const p=c.position
      assert(k>=.18)
      assert.equal(followSweep(u,w,p.x,p.z,.036,.21,p.y-base),1)
    }
  }
})

test('摩托对实际缓动位置裁剪，无遮拦时不修改原来的视线和高度',()=>{
  const b=createBoom(),eye=new Vector3(x-1,.525,z),look=new Vector3(x+1.2,.275,z)
  const a=eye.clone(),c=look.clone()
  frameMoto(b,followSweep,eye,look,x,.075,z,1/60,true)
  assert(eye.equals(a)&&look.equals(c))
  const u=tree.x,w=tree.z+.36
  eye.set(u,.525,w-1)
  assert(followSweep(u,w,eye.x,eye.z,.05,.33,.45)<1)
  frameMoto(b,followSweep,eye,look,u,.075,w,1/60,false)
  assert.equal(followSweep(u,w,eye.x,eye.z,.05,.23,eye.y-.075),1)
  assert(Math.abs(eye.x-tree.x)>.12&&Math.abs(look.x-tree.x)>.04)
})

test('真实门店灯箱和广告挑檐只影响相机，墙体以外仍可步行',()=>{
  for(const s of [SHOP_LAYOUT.find(a=>a.locId==='shop_mcdonalds'),
    SHOP_LAYOUT.find(a=>a.poiId==='n3775417868')]){
    const y=s.yc-shopWindow(s).base+(s.locId?0:s.h/2+.07)
    const d=s.locId?.043:.115,u=s.x+s.nx*d,w=s.z+s.nz*d
    assert.equal(sweepAt(u,w,u,w,.006,y,y),1)
    const hit={}
    assert.equal(followSweep(u,w,u,w,.006,y,y,hit),0)
    assert(hit.shape.base>.28)
    assert.equal(followSweep(u,w,u,w,.006,.25,.25),1)
  }
})
