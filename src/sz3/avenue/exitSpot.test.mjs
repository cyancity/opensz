import test from 'node:test'
import assert from 'node:assert/strict'
import {exitSpot,requestExit} from './exitSpot.js'
import {laneAt,roadZ} from './axis.js'
import {avenueTrees,avenueBeds} from '../collision/avenueLayout.js'
import {registerBox,solidAt,sweepAt,driveSweep} from '../collision/world.js'
import {SPAWN_POINT} from '../streetData.js'
import {pedestrianGround} from './walkSafety.js'
import {responsiveFov} from '../touch/fov.js'
import {VEHICLE_SPECS} from '../../drive/powertrain.js'

test('福田站双向绿篱开口下车优先选安全步道，不在路中间或车身上生成',()=>{
  for(const d of [1,-1]){
    const p=laneAt(-94,d,3)
    const pos=exitSpot(p.x,p.z,p.yaw)
    assert.ok(pos&&pedestrianGround(...pos))
    assert.equal(sweepAt(p.x,p.z,...pos,.074),1)
    assert.ok(Math.hypot(pos[0]-p.x,pos[1]-p.z)>.3)
    assert.equal(exitSpot(p.x,p.z,p.yaw,()=>true),null)
  }
})

test('福田站东向 -90 处有连续绿篱，不能为选步道穿过花坛，反向开口仍可到达',()=>{
  for(const d of [1,-1]){
    const p=laneAt(-90,d,3),pos=exitSpot(p.x,p.z,p.yaw)
    assert.ok(pos&&!solidAt(...pos,.074))
    assert.equal(sweepAt(p.x,p.z,...pos,.074),1)
    if(d<0)assert.ok(pedestrianGround(...pos))
    else {
      const hit={}
      assert.ok(sweepAt(p.x,p.z,p.x,p.z+1,.074,0,0,hit)<1)
      assert.equal(hit.shape.planting,true)
      assert.ok(pos[1]>p.z+.3&&pos[1]<p.z+.56)
    }
  }
})

const x=-90,z=roadZ(x,1)
const vehicle=()=>({x:x*5,z:z*5,yaw:0,kind:'car'})
const atStation=([a,b])=>Math.hypot(a-SPAWN_POINT.x,b-SPAWN_POINT.z)<3.2
const trapped=(a,b)=>Math.hypot(a-x,b-z)<1.4

test('GT3 跨在低缘上也能一次下车，左门被挡改走右门，两侧被挡走车尾',()=>{
  const v={...vehicle(),spec:VEHICLE_SPECS['gpt-992-gt3']}
  const off=[registerBox({x,z,w:.06,d:.7,height:.034,surface:'curb'})]
  try {
    assert.ok(requestExit(v).point[0]>x)
    off.push(registerBox({x:x+.32,z,w:.1,d:1.4}))
    const right=requestExit(v).point
    assert.ok(right[0]<x && !solidAt(...right,.078))
    assert.equal(sweepAt(...right,right[0]-.16,right[1],.078),1)
    off.push(registerBox({x:x-.32,z,w:.1,d:1.4}))
    const rear=requestExit(v).point
    assert.ok(rear[1]<z-.56 && !solidAt(...rear,.078))
  } finally { for(const remove of off)remove() }
})

test('车辆压在真实花坛或树旁时，出口避开树干、车体和花坛实体',()=>{
  for(const d of [1,-1]){
    const tree=avenueTrees(d).find(t=>t.palm&&t.x>-101&&t.x<-91)
    const cx=tree.x,cz=tree.z-d*.265
    const out=exitSpot(cx,cz,d*Math.PI/2)
    assert.ok(out&&!solidAt(...out,.074))
    assert.ok(Math.abs(out[0]-cx)>.56 || Math.abs(out[1]-cz)>.28)
    assert.equal(driveSweep(cx,cz,...out,.074),1,'不能越过树干')
    const bed=avenueBeds(d).find(b=>b.hedge&&b.x>=-93)
    assert.ok(solidAt(bed.x,bed.outer,.074))
    const bank=exitSpot(bed.x,bed.outer,d*Math.PI/2)
    assert.ok(bank&&!solidAt(...bank,.074))
    assert.ok(pedestrianGround(...bank))
    assert.equal(sweepAt(bed.x,bed.outer+d*.281,...bank,.074),1)
  }
})

test('两门旁有窄护栏，从车头或尾部落地，不能横穿护栏和车体',()=>{
  for(const yaw of [0,.73,Math.PI/2]){
    const c=Math.cos(yaw),s=Math.sin(yaw)
    const tidy=[-1,1].map(side=>registerBox({x:x+c*.33*side,z:z-s*.33*side,w:.04,d:2,height:.4,yaw}))
    try {
      for(const dir of [-1,1]){
        const blocked=(a,b)=>((a-x)*s+(b-z)*c)*dir<-.3
        const exit=exitSpot(x,z,yaw,blocked)
        assert.ok(exit)
        assert.ok(((exit[0]-x)*s+(exit[1]-z)*c)*dir>.56)
        assert.equal(sweepAt(x,z,...exit,.074),1)
      }
    } finally {for(const remove of tidy)remove()}
  }
})

test('动态车流占住近点时，不能直接跳到车流另一侧，留有一步移动空间',()=>{
  // A narrow busy strip and a free far endpoint in each direction.
  const strip=(a,b,r)=>Math.abs(Math.hypot(a-x,b-z)-.63)<r
  const exit=exitSpot(x,z,0,strip)
  assert.ok(exit&&Math.hypot(exit[0]-x,exit[1]-z)<.55)
  const fence=(a,b,r)=>Math.abs(Math.abs(a-x)-.32)<r||Math.abs(Math.abs(b-z)-.61)<r
  assert.equal(exitSpot(x,z,0,fence),null)
  const onlyPocket=(a,b)=>Math.hypot(a-x+.35,b-z)>.078
  assert.equal(exitSpot(x,z,0,onlyPocket),null)
})

test('所有出口封闭时二次确认福田站救援，不移动原车，动态空隙恢复优先就近下车',()=>{
  const v=vehicle(),initial={...v}
  assert.equal(requestExit(v,trapped,100).point,null)
  assert.equal(requestExit(vehicle(),trapped,500).point,null,'不能替另一辆车确认')
  assert.equal(requestExit(v,trapped,9000).point,null,'过期后重新确认')
  const local=requestExit(v,undefined,9400)
  assert.ok(local.point&&!local.rescue)
  assert.equal(requestExit(v,trapped,9500).point,null)
  const rescue=requestExit(v,trapped,9900)
  assert.ok(rescue.rescue&&atStation(rescue.point))
  assert.ok(pedestrianGround(...rescue.point)&&!solidAt(...rescue.point,.074))
  assert.deepEqual(v,initial)
  assert.equal(requestExit(v,trapped,10000).point,null)
  assert.ok(requestExit(v,()=>true,10300).unavailable)
  const smallPocket=(a,b)=>Math.hypot(a-SPAWN_POINT.x,b-SPAWN_POINT.z)>.08
  assert.ok(requestExit(v,smallPocket,10400).unavailable,'救援点也要留出一步')
  v.x+=1
  assert.equal(requestExit(v,trapped,10500).point,null,'挪车后不得误触发远程救援')
})
test('横竖屏共用垂直视野补偿，桌面不改变，旋转不累加',()=>{
  const portrait=responsiveFov(55,390/844,true),landscape=responsiveFov(55,844/390,true)
  assert.ok(portrait>landscape&&landscape>55&&portrait<85)
  assert.equal(responsiveFov(55,16/9,false),55)
  assert.equal(responsiveFov(55,390/844,true),portrait)
  assert.equal(responsiveFov(95,.5,true),95)
})
