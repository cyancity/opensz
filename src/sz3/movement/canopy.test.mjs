import {afterEach,test} from 'node:test'
import assert from 'node:assert/strict'
import {Box3,PerspectiveCamera,Ray,Vector3} from 'three'
import {eyeHeight} from '../avatar/appearance.js'
import {bays,canopy,seating} from '../avenue/boulevardDetails.js'
import {addShelter} from '../avenue/boulevardFurniture.js'
import {advanceWalker,clipCamera,radius} from '../collision/move.js'
import {solidAt,supportAt} from '../collision/world.js'
import {GRAVITY,jump,motion,resetMotion} from '../contact.js'
import {playerFloorAt} from '../geo/streetFloor.js'
import {aimOnFoot,followReach} from './aimOnFoot.js'

afterEach(resetMotion)
const dt=1/60,eye=eyeHeight(),head=eye-.02,boom=1.55
const near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,`${a} vs ${b}`)
// 与 collision/perch.test 相同的南侧助跑路线。人物朝向与跟拍相机的方位相差 π。
const routes=[
  {name:'福田站',start:[-96.99396,-195.91975],yaw:-.007102,land:[-97.00107,-194.91898]},
  {name:'市民广场',start:[43.23348,-194.55650],yaw:2.520954,land:[44.32939,-196.08951]},
]

// 直接读取站亭绘制用的几何，独立于 clipCamera 的碰撞网格检查镜头和视线。
function shelter(name){
  const {x,z,yaw,d}=bays(1).find(b=>b.name===name)
  const center=new Vector3(x,0,z+3.08*d),up=new Vector3(0,1,0)
  const local=p=>p.clone().sub(center).applyAxisAngle(up,-yaw)
  const boxes=[]
  function box(_,px,y,pz,w,h,depth){
    const c=local(new Vector3(px,y,pz))
    boxes.push(new Box3().setFromCenterAndSize(c,new Vector3(w,h,depth)))
  }
  const sign=(_,draw,x,y,z,w,h)=>box(null,x,y,z,w,h,.0001)
  addShelter({frame:box,clear:box,box,light:box,sign},name,x,center.z,yaw,d)
  assert.ok(boxes.some(b=>Math.abs(b.max.y-canopy.top)<1e-6))
  assert.ok(boxes.some(b=>Math.abs(b.min.y-(canopy.panelMiddle-canopy.panelHeight/2))<1e-6))
  function clearView(lens,target){
    const from=local(lens),to=local(target)
    const ray=new Ray(from,to.clone().sub(from).normalize()),hit=new Vector3()
    return !boxes.some(b=>ray.intersectBox(b,hit)&&from.distanceTo(hit)<=from.distanceTo(to))
  }
  const at=v=>[x+v*Math.sin(yaw),center.z+v*Math.cos(yaw)]
  return {yaw,at,clearView,inside:p=>boxes.some(b=>b.containsPoint(local(p)))}
}

function view(camera,[x,z],facing,pitch){
  const yaw=facing+Math.PI,sy=Math.sin(yaw),cy=Math.cos(yaw)
  const base=playerFloorAt(x,z,facing),foot=base+motion.height
  const anchor=new Vector3(x,foot+head,z)
  const desired=new Vector3(sy*Math.cos(pitch),-Math.sin(pitch),cy*Math.cos(pitch))
    .multiplyScalar(boom).add(anchor)
  const reach=followReach(camera,x,z,anchor.y,desired,base,foot)
  const lens=camera.position.clone()
  // 与 Player 每帧恢复可见性一致，再走实际第三人称分支，检查最终取景。
  const model={visible:true}
  aimOnFoot(camera,model,{current:null},motion,x,z,base,eye,head,
    {reduce:{matches:true}},{step:()=>({x:0,y:0})},dt,dt,sy,cy,yaw,null,false,0,
    {camMode:'third'},{current:pitch},{yaw:facing})
  near(camera.position.distanceTo(lens),0)
  camera.updateMatrixWorld()
  return {base,foot,anchor,desired,reach,lens,visible:model.visible}
}

function checkFrame(station,camera,pos,yaw,pitch,phase,blocked){
  const v=view(camera,pos,yaw,pitch)
  const {base,foot,anchor,reach,lens,visible}=v
  const distance=lens.distanceTo(anchor)
  const info=`${phase} pitch=${pitch} foot=${foot.toFixed(4)} lensY=${lens.y.toFixed(4)} reach=${reach} distance=${distance.toFixed(4)}`
  assert.ok(visible&&reach>=.18&&reach<=1,info)
  assert.ok(distance>=boom*.18&&distance<=boom+.1,info)
  assert.ok(!solidAt(lens.x,lens.z,.04,lens.y-base)&&!station.inside(lens),info)
  // 跳起时头部可能与标牌等高。胸、腰至少有一处在画内且未被棚顶或背板隔开。
  const inView=[.23,.16].some(h=>{
    const body=new Vector3(pos[0],foot+h,pos[1])
    const p=body.clone().project(camera)
    return Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<=1&&station.clearView(lens,body)
  })
  if(!inView)blocked.push(info)
  return v
}

test('长椅上再次起跳受个人身高和真实顶棚限制，露天保留完整高度',()=>{
  for(const cm of [150,165,170,180,200]){
    for(const fps of [20,60,120]){
      resetMotion()
      const p=[...routes[0].land]
      motion.height=seating.height
      jump(0,0)
      let peak=0
      const room=canopy.top-canopy.height-playerFloorAt(...p,0)
      for(let i=0;i<fps;i++){
        advanceWalker(p,0,0,1/fps,cm/500)
        peak=Math.max(peak,motion.height)
        assert.ok(motion.height+cm/500-.008<=room+.00001)
      }
      near(peak,Math.min(seating.height+1.27**2/(2*GRAVITY),room-cm/500+.008),.004)
      near(motion.height,seating.height)
    }
  }
})
function checkVisibility(blocked){
  assert.equal(blocked.length,0,`躯干被遮挡或出画 ${blocked.length} 次，首次 ${blocked[0]}，末次 ${blocked.at(-1)}`)
}

for(const {name,start,yaw,land} of routes){
  const station=shelter(name)
  for(const repeat of [false,true]){
    test(name+(repeat?'，座板上原地再跳':'，助跑跳上座板')+'，跟拍经过最高点至落稳',()=>{
      const camera=new PerspectiveCamera(55,844/390,.01,500)
      const vx=2.2*Math.sin(yaw),vz=2.2*Math.cos(yaw)
      const pos=[start[0]-.1*vx,start[1]-.1*vz],blocked=[]
      function sample(phase){
        for(const pitch of [-.105,-.85])checkFrame(station,camera,pos,yaw,pitch,phase,blocked)
      }
      for(let i=0;i<6;i++){
        if(!repeat)sample('助跑 '+i)
        advanceWalker(pos,vx*dt,vz*dt,dt)
      }
      near(pos[0],start[0]);near(pos[1],start[1])
      if(repeat){
        jump(vx,vz)
        for(let i=0;i<60;i++)advanceWalker(pos,0,0,dt)
        near(motion.height,seating.height)
      }
      sample('起跳前')
      jump(repeat?0:vx,repeat?0:vz)
      let peak=0
      for(let i=1;i<=60;i++){
        advanceWalker(pos,0,0,dt)
        peak=Math.max(peak,motion.height)
        sample((motion.air?'腾空 ':'着地 ')+i)
      }
      if(repeat){
        const ceiling=canopy.top-canopy.height
        // Highest standing rebound is bounded by the actual canopy mesh.
        near(peak+playerFloorAt(...land,yaw)+.36-.008,ceiling,.001)
      }else near(peak,1.27**2/(2*GRAVITY),.001)
      assert.equal(motion.air,false)
      near(motion.height,seating.height)
      near(pos[0],land[0],.001);near(pos[1],land[1],.001)
      near(supportAt(...pos,.001),seating.height)
      checkVisibility(blocked)
    })
  }

  test(name+'，站亭正中起跳，平视遇标牌、低头先遇棚顶，均能从标牌下跟拍',()=>{
    const camera=new PerspectiveCamera(55,375/812,.01,500)
    const pos=station.at(-.16),blocked=[]
    assert.ok(!solidAt(...pos,radius))
    jump(0,0)
    for(let i=0;i<28;i++)advanceWalker(pos,0,0,dt)
    near(motion.height,1.27**2/(2*GRAVITY),.001)
    const bottom=canopy.panelMiddle-canopy.panelHeight/2
    for(const [pitch,first] of [[-.105,bottom],[-.85,canopy.top-canopy.height]]){
      const v=checkFrame(station,camera,pos,station.yaw,pitch,'标牌下最高点',blocked)
      // 证明原始轨道确实被压进隐藏人物的范围，避免场景变化后空跑。
      const contact={}
      const raw=clipCamera(camera,...pos,v.anchor.y,v.desired,v.base,contact)
      assert.ok(raw<.18)
      near(v.base+contact.shape.base,first)
      assert.ok(v.lens.y<bottom)
    }
    checkVisibility(blocked)
  })

  test(name+'，贴玻璃挡板低头保持墙面裁剪，走远后恢复原视角',()=>{
    const camera=new PerspectiveCamera(55,375/812,.01,500)
    const facing=station.yaw,pos=station.at(.34)
    assert.ok(!solidAt(...pos,radius))
    const {anchor,base,desired,reach,lens}=view(camera,pos,facing,-1.25)
    const contact={},raw=clipCamera(camera,...pos,anchor.y,desired,base,contact)
    assert.equal(contact.shape?.base,0)
    assert.ok(raw<.18)
    near(reach,raw)
    near(lens.distanceTo(camera.position),0)
    assert.ok(!station.inside(lens)&&station.clearView(lens,anchor))
    for(let i=0;i<60;i++)advanceWalker(pos,2*dt*Math.sin(facing),2*dt*Math.cos(facing),dt)
    const far=station.at(2.34)
    near(pos[0],far[0]);near(pos[1],far[1])
    for(const pitch of [-1.25,-.105]){
      const v=view(camera,pos,facing,pitch)
      assert.ok(v.visible)
      near(v.reach,1)
      near(v.lens.distanceTo(v.desired),0)
      near(v.lens.distanceTo(v.anchor),boom)
      near(camera.getWorldDirection(new Vector3()).y,Math.sin(pitch))
    }
  })
}
