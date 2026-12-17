import {test,afterEach} from 'node:test'
import assert from 'node:assert/strict'
import {jump,motion,resetMotion,GRAVITY} from '../contact.js'
import {advanceWalker,radius} from './move.js'
import {driveSweep,solidAt,supportAt,sweepAt} from './world.js'
import {playerFloorAt} from '../geo/streetFloor.js'
import {Y} from '../geo/surfaceLevels.js'
import {mallGround,stoneBedHeight} from '../geo/wongteeLayout.js'
import {slopeAt,WALK_Y,MEDIAN_Y} from '../avenue/axis.js'
import {bays,canopy,seating,endSeat} from '../avenue/boulevardDetails.js'
import {addShelter} from '../avenue/boulevardFurniture.js'
import {avenueBeds} from './avenueLayout.js'

afterEach(resetMotion)
const near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,`${a} vs ${b}`)
const local=(x,z,a,u,v)=>[x+u*Math.cos(a)+v*Math.sin(a),z-u*Math.sin(a)+v*Math.cos(a)]

function checkTop(p,height,planting=false){
  assert.ok(solidAt(...p,radius,height-.0001))
  assert.equal(supportAt(...p,radius,height-.0001),0)
  assert.equal(supportAt(...p,radius,height),height)
  assert.ok(!solidAt(...p,radius,height))
  assert.equal(driveSweep(...p,...p,.01,null,planting),0)
}

test('双向站亭的实际座板和端座贴合路面，前排及座间仍可通行',()=>{
  for(const d of [-1,1])for(const {name,x,z,yaw} of bays(d)){
    const base=z+d*3.08
    let tops=0
    const noop=()=>{}
    const box=(_,px,y,pz,w,h,b,a)=>{
      if((w!==seating.width&&w!==endSeat.width)||h!==seating.thickness)return
      tops++
      near(a,yaw)
      checkTop([px,pz],seating.height)
      near(playerFloorAt(px,pz,a)+seating.height,y+h/2)
    }
    addShelter({box,frame:noop,light:noop,clear:noop,sign:noop},name,x,base,yaw,d)
    assert.equal(tops,11)
    for(const side of [-1,1]){
      const at=(u,v)=>local(x,base,yaw,side*u,v*d)
      assert.ok(!solidAt(...at(.55,seating.offset),radius))
      assert.ok(!supportAt(...at(endSeat.u+endSeat.width/2+.01,0),.001))
      assert.equal(sweepAt(...at(1.8,-.3),...at(0,-.3),radius),1)
      assert.ok(solidAt(...at(0,.24),radius,.39))
    }
    assert.ok(seating.height+1.27**2/(2*GRAVITY)<canopy.top-canopy.height-WALK_Y)
    assert.equal(supportAt(x,base,.001,1),0)
  }
})

test('市民广场弯道花境按模型切线收边，保留车辆植被层',()=>{
  const {x,inner}=avenueBeds(-1).find(b=>Math.abs(b.x-48.36)<.001)
  const a=-Math.atan(slopeAt(x,-1)),at=v=>local(x,inner,a,-.5,v)
  assert.equal(supportAt(...at(-.235),.001),0)
  assert.equal(supportAt(...at(.19),.001),.205)
  near(playerFloorAt(...at(0),a),MEDIAN_Y)
  assert.equal(driveSweep(...at(-.32),...at(.32),.01),1)
  assert.ok(driveSweep(...at(-.32),...at(.32),.01,null,true)<1)
})

// yaw 为人物朝向。冲刺按下跳跃后松开方向，落点须在可见台面内。
const cases=[
  {name:'市民广场南侧草地斜跳站亭端座',start:[43.23348,-194.55650],yaw:2.520954,
    land:[44.32939,-196.08951],base:WALK_Y,height:seating.height,exit:Math.PI-Math.atan(slopeAt(46,1)),grass:true},
  {name:'福田站南侧正跳长椅',start:[-96.99396,-195.91975],yaw:-.007102,
    land:[-97.00107,-194.91898],base:WALK_Y,height:seating.height,exit:Math.PI-.007102},
  {name:'皇庭广场前庭石花台',start:[-4,-45.02],yaw:Math.PI,
    land:[-4,-46.78146],base:mallGround/5,height:stoneBedHeight/5,exit:0},
  {name:'市民广场弯道中央花境',start:[47.84985,-206.56090],yaw:0,
    land:[47.84985,-204.96309],base:MEDIAN_Y,height:.205,exit:Math.PI,planting:true},
]
for(const {name,start,yaw,land,base,height,exit,grass,planting} of cases){
  test(name+'，站稳再跳，走下回地面',()=>{
    for(const fps of [10,20,30,60,120,144,240]){
      resetMotion()
      const dt=1/fps,vx=2.2*Math.sin(yaw),vz=2.2*Math.cos(yaw)
      const pos=[start[0]-.1*vx,start[1]-.1*vz]
      if(grass)near(playerFloorAt(...pos,yaw),Y.park)
      const steps=Math.ceil(.1*fps)
      for(let i=0;i<steps;i++)advanceWalker(pos,.1*vx/steps,.1*vz/steps,.1/steps)
      near(pos[0],start[0]);near(pos[1],start[1])
      if(grass)near(playerFloorAt(...pos,yaw),Y.park)
      for(const repeat of [false,true]){
        jump(repeat?0:vx,repeat?0:vz)
        let peak=0
        for(let i=0;i<fps*2;i++){
          advanceWalker(pos,0,0,dt)
          peak=Math.max(peak,motion.height)
          if(i>=fps){
            assert.equal(motion.air,false)
            near(motion.height,height)
            near(playerFloorAt(...pos,yaw)+motion.height,base+height)
          }
        }
        // A second jump from the elevated bench reaches the roof before the
        // free-flight apex. Sampled frames can miss the precise contact instant.
        if(repeat&&base===WALK_Y){
          const clearance=canopy.top-canopy.height-WALK_Y-(.36-.008)
          assert.ok(peak<=clearance+1e-7)
          near(peak,clearance,.5*GRAVITY*dt*dt+.0002)
        }else near(peak,(repeat?height:0)+1.27**2/(2*GRAVITY),.004)
        near(pos[0],land[0],.001);near(pos[1],land[1],.001)
        checkTop(pos,height,planting)
        near(supportAt(...pos,.001),height)
      }
      let fell=false
      for(let i=0;i<fps;i++){
        advanceWalker(pos,Math.sin(exit)*dt,Math.cos(exit)*dt,dt)
        fell ||= motion.air&&motion.up<0
      }
      assert.ok(fell)
      assert.equal(motion.air,false)
      assert.equal(motion.height,0)
      assert.ok(!solidAt(...pos,radius))
    }
  })
}
