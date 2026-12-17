import {afterEach,test} from 'node:test'
import assert from 'node:assert/strict'
import {canLift,GRAVITY,jump,motion} from '../contact.js'
import {roadZ} from '../avenue/axis.js'
import {radius} from '../collision/move.js'
import {registerBox} from '../collision/world.js'
import {beginSlide,newMoves,PEEK,queueLift,tryLift} from './slide.js'
import {advanceOnFoot,gesturePose,resetMoves} from './traversal.js'
import {keys,RUN_SPEED} from './useFootInput.js'

const x=-91.55,z=roadZ(x,1),eye=.32
const rates=[10,30,60,120,240]
const moves=newMoves()
const near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,`${a} vs ${b}`)
afterEach(()=>{
  delete keys.KeyX
  delete keys.KeyZ
  resetMoves(moves)
})

// 面向道路的 +X 方向。W 松开后每帧输入位移为零，只有物理速度能推进角色。
function walker(fps,yaw=-Math.PI/2){
  resetMoves(moves)
  const pos=[x,z],dt=1/fps
  function step(vx=0){
    advanceOnFoot(pos,moves,dt,vx*dt,0,false,vx===RUN_SPEED,yaw,eye)
  }
  return {pos,step}
}

function pressJump(vx){
  queueLift(moves,vx,0)
  return tryLift(moves,canLift(),jump)
}

for(const slide of [false,true]){
  test(slide?'滑铲中松开 W 再跳，保留减速后的动量':'手动跑跳后松开 W，继续前进、下落并停稳',()=>{
    for(const fps of rates){
      const {pos,step}=walker(fps)
      for(let i=0;i<fps/10;i++)step(RUN_SPEED)
      near(pos[0],x+.1*RUN_SPEED)
      let speed=RUN_SPEED
      if(slide){
        assert.ok(beginSlide(moves,RUN_SPEED,0,true,false))
        for(let i=0;i<fps*.3;i++)step()
        assert.ok(moves.speed>0&&moves.speed<RUN_SPEED)
        speed=moves.speed
        near(pos[0],x+.1*RUN_SPEED+.3*(RUN_SPEED+speed)/2)
        assert.ok(gesturePose.slide>.9)
      }
      const takeoff=pos[0]
      assert.ok(pressJump(slide?0:RUN_SPEED))
      assert.equal(moves.speed,0)
      const flight=2*1.27/GRAVITY
      for(let i=1;i<=fps*1.5;i++){
        const t=i/fps
        step()
        near(pos[0],takeoff+speed*Math.min(t,flight))
        near(pos[1],z)
        near(motion.height,Math.max(0,1.27*t-GRAVITY*t*t/2))
        assert.equal(motion.air,t<flight,`${fps} FPS, t=${t}`)
        if(t<flight){
          near(motion.airX,speed)
          near(motion.up,1.27-GRAVITY*t)
          assert.equal(moves.jumpFromSlide,slide)
        }
        if(i===1){
          assert.equal(canLift(),false)
          assert.equal(pressJump(-RUN_SPEED),false)
        }
      }
      near(motion.airX,0)
      near(motion.up,0)
      assert.ok(canLift())
      assert.equal(moves.jumpFromSlide,false)
    }
  })
}

test('松开冲刺后短时间可用助跑速度滑铲，撞墙后停止且不能立即重启',()=>{
  const remove=registerBox({x:x+.65,z,w:.1,d:2,height:1})
  try{
    for(const fps of rates){
      const {pos,step}=walker(fps)
      for(let i=0;i<fps/10;i++)step(RUN_SPEED)
      step()
      assert.ok(moves.runIn>0)
      near(moves.runX,RUN_SPEED)
      assert.ok(beginSlide(moves,moves.runX,moves.runZ,true,false))
      for(let i=0;i<fps*.5&&moves.speed;i++)step()
      near(pos[0],x+.6-radius,.001)
      assert.equal(moves.speed,0)
      assert.ok(moves.cool>0)
      assert.equal(beginSlide(moves,RUN_SPEED,0,true,false),false)
      const stopped=pos[0]
      for(let i=0;i<fps;i++)step()
      near(pos[0],stopped)
      near(gesturePose.slide,0)
      assert.ok(beginSlide(moves,-RUN_SPEED,0,true,false))
    }
  }finally{remove()}
})

for(const side of [-1,1]){
  const key=side<0?'KeyZ':'KeyX',opposite=side<0?'KeyX':'KeyZ'
  const direction=side<0?'左':'右'
  test(direction+'探头受眼高墙面限制，反向无遮挡，松键后回正',()=>{
    for(const yaw of [0,Math.PI/2]){
      const dist=.09,half=.02
      const remove=registerBox({
        x:x+side*Math.cos(yaw)*(dist+half),z:z-side*Math.sin(yaw)*(dist+half),
        w:2*half,d:1,yaw,base:eye-.05,height:.1,
      })
      try{
        for(const fps of rates){
          const {pos,step}=walker(fps,yaw)
          keys[key]=true
          for(let i=0;i<fps;i++)step()
          const lean=side*gesturePose.lean
          assert.ok(lean>0&&lean<1)
          assert.ok(PEEK*lean+.04<dist)
          keys[key]=false
          keys[opposite]=true
          for(let i=0;i<fps;i++)step()
          near(gesturePose.lean,-side)
          keys[opposite]=false
          for(let i=0;i<fps;i++)step()
          near(gesturePose.lean,0)
          assert.deepEqual(pos,[x,z])
        }
      }finally{remove()}
    }
  })

  test(direction+'探头时紧贴眼高障碍，保持按键也要回正',()=>{
    const {step}=walker(60,0)
    keys[key]=true
    for(let i=0;i<60;i++)step()
    near(gesturePose.lean,side)
    const remove=registerBox({x:x+side*.055,z,w:.04,d:1,base:eye-.05,height:.1})
    try{
      step()
      near(gesturePose.lean,0)
    }finally{remove()}
    step()
    near(gesturePose.lean,side)
  })
}
