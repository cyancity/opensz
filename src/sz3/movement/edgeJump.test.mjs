import {afterEach,test} from 'node:test'
import assert from 'node:assert/strict'
import {canLift,GRAVITY,jump,motion,resetMotion} from '../contact.js'
import {advanceWalker,radius} from '../collision/move.js'
import {registerBox,supportAt} from '../collision/world.js'
import {roadZ,slopeAt} from '../avenue/axis.js'
import {seating} from '../avenue/boulevardDetails.js'
import {playerFloorAt} from '../geo/streetFloor.js'
import {Y} from '../geo/surfaceLevels.js'
import {stoneBedHeight} from '../geo/wongteeLayout.js'
import {newMoves,queueLift,tryLift} from './slide.js'
import {advanceOnFoot,resetMoves} from './traversal.js'

const near=(actual,expected,eps=1e-6)=>
  assert.ok(Math.abs(actual-expected)<eps,`${actual} vs ${expected}`)
const rates=[10,30,60,144,240]
const moves=newMoves()
afterEach(()=>resetMoves(moves))

// 只切短最后一帧，按同一物理时刻采样，不从被测的 grace 倒推按键时间。
function advanceFor(seconds,fps,step){
  for(let i=0;i/fps<seconds-1e-10;i++)step(Math.min(1/fps,seconds-i/fps))
}

// 与 perch.test 共用实景落点。草地本身只提供铺面高度。
const ledges=[
  {name:'市民广场草地斜跳端座',start:[43.23348,-194.55650],yaw:2.520954,
    height:seating.height,exit:Math.PI-Math.atan(slopeAt(46,1)),grass:true},
  {name:'皇庭广场石花台',start:[-4,-45.02],yaw:Math.PI,height:stoneBedHeight/5,exit:0},
  {name:'市民广场草地上的测试台沿',start:[43.23348,-194.55650],yaw:2.520954,
    height:.09,exit:2.520954+Math.PI,grass:true,fixture:true},
]
function walkOff({start,yaw,height,exit,grass,fixture},fps,delay){
  resetMotion()
  const pos=[...start]
  if(grass)near(playerFloorAt(...pos,yaw),Y.park)
  const speed=fixture?0:2.2
  jump(speed*Math.sin(yaw),speed*Math.cos(yaw))
  advanceFor(1,fps,dt=>advanceWalker(pos,0,0,dt))
  assert.equal(motion.air,false)
  near(motion.height,height)
  near(supportAt(...pos,radius,height),height)

  // 用短步找到第一个无支撑的位置，防止一帧内的碰撞细分吃掉部分窗口。
  const vx=Math.sin(exit),vz=Math.cos(exit),stride=Math.min(.01,1/fps)
  for(let i=0;i*stride<1&&supportAt(...pos,radius,height)>0;i++){
    advanceWalker(pos,vx*stride,vz*stride,stride)
  }
  assert.equal(supportAt(...pos,radius,height),0)
  if(fixture)near(playerFloorAt(...pos,exit),Y.park)
  advanceFor(delay,fps,dt=>advanceWalker(pos,vx*dt,vz*dt,dt))
  assert.ok(motion.air&&motion.up<0)
  near(motion.height,height-GRAVITY*delay**2/2)
  return {pos,vx,vz}
}

for(const ledge of ledges){
  // 在真实草地上临时注册一段低台，保证走出台沿时脚下仍是草地。
  function setup(t){
    if(!ledge.fixture)return
    const [x,z]=ledge.start
    t.after(registerBox({x,z,w:.26,d:.26,height:ledge.height}))
  }
  test(ledge.name+'，走出边缘 119 ms 松开 W 仍能借原速度起跳',t=>{
    setup(t)
    for(const fps of rates){
      const {pos,vx,vz}=walkOff(ledge,fps,.119)
      const [x,z]=pos,h=motion.height
      assert.ok(canLift(),`${fps} FPS`)
      queueLift(moves,0,0)
      assert.ok(tryLift(moves,canLift(),jump))
      assert.equal(canLift(),false)
      advanceFor(.1,fps,dt=>advanceWalker(pos,0,0,dt))
      assert.ok(motion.air&&motion.up>0&&motion.height>h)
      near(pos[0],x+.1*vx)
      near(pos[1],z+.1*vz)
    }
  })

  test(ledge.name+'，走出边缘 121 ms 仍在下落，起跳请求失效',t=>{
    setup(t)
    for(const fps of rates){
      const {pos}=walkOff(ledge,fps,.121)
      const h=motion.height
      assert.equal(canLift(),false,`${fps} FPS`)
      jump(0,0)
      assert.equal(motion.queued,false)
      advanceWalker(pos,0,0,1/fps)
      assert.ok(motion.air&&motion.up<0&&motion.height<h)
    }
  })
}

test('离台后立即起跳会消耗宽限，原窗口内再按也不能二段跳',()=>{
  for(const fps of rates){
    const {pos}=walkOff(ledges[1],fps,.01)
    jump(0,0)
    advanceWalker(pos,0,0,.02)
    assert.ok(motion.up>0)
    const up=motion.up
    assert.equal(canLift(),false)
    jump(0,-2.2)
    assert.equal(motion.queued,false)
    advanceWalker(pos,0,0,1/fps)
    near(motion.up,up-GRAVITY/fps)
  }
})

// 和键盘一样先尝试立即起跳，后续帧由实际步行控制器重试缓存。
function checkBuffer(early,fps){
  resetMoves(moves)
  const x=-91.55,pos=[x,roadZ(x,1)],flight=2*1.27/GRAVITY
  const frame=dt=>advanceOnFoot(pos,moves,dt,0,0,false,false,0,.32)
  jump(0,0)
  advanceFor(flight-early,fps,frame)
  assert.ok(motion.air&&motion.up<0)
  queueLift(moves,1,0)
  assert.equal(tryLift(moves,canLift(),jump),false)
  // 按键后保持完整帧长，让物理触地时刻落在帧内。允许在触地当帧或下一帧起跳。
  for(let i=1;i<=Math.ceil(early*fps)+1;i++){
    frame(1/fps)
    if(i/fps<early){
      assert.ok(motion.air&&motion.up<0)
      near(pos[0],x)
    }
    if(motion.up>0)break
    if(!motion.air){
      frame(1/fps)
      break
    }
  }
  assert.equal(motion.air,early<.12,`${fps} FPS，提前 ${early*1000} ms`)
  if(early<.12)assert.ok(motion.up>0&&pos[0]>x)
  advanceFor(1.2,fps,frame)
  assert.equal(motion.air,false)
  near(pos[0],early<.12?x+flight:x)
}
for(const fps of rates){
  test(`${fps} FPS，落地前 90 ms 缓存一次，150 ms 过期`,()=>{
    checkBuffer(.09,fps)
    checkBuffer(.15,fps)
  })
  test(`${fps} FPS，落地前 110 ms 按跳，跨帧仍触发一次`,()=>checkBuffer(.11,fps))
  test(`${fps} FPS，按触地时刻区分提前 119 ms 和 121 ms 的输入`,()=>{
    checkBuffer(.119,fps)
    checkBuffer(.121,fps)
  })
}
