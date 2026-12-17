import test from 'node:test'
import assert from 'node:assert/strict'
import {bindDriveContext,bindDriveInput,samplePaddles} from './input.js'
import {advanceVehicleFrame,createVehicleState} from './physics.js'
import {paddleStatus} from './paddles.js'

const W='KeyW',S='KeyS',hz=60,readyFrames=2*hz

// Use the driving input owner and the real split-frame loop. Never set
// pedal values, speed, gear, launch timers or the ready flag in these tests.
function keyboard(t,rate=hz){
  const host=new EventTarget()
  const v=createVehicleState({id:'gpt-992-gt3'},'car',0,0,0)
  v.driving=true
  const detach=bindDriveInput(host)
  const unbind=bindDriveContext(host,()=>({vehicle:v}))
  t.after(()=>{unbind();detach()})
  function key(type,code,repeat=false){
    const e=new Event(type,{cancelable:true})
    host.dispatchEvent(Object.assign(e,{code,repeat}))
  }
  const down=(...keys)=>keys.forEach(code=>key('keydown',code))
  const up=(...keys)=>keys.forEach(code=>key('keyup',code))
  let now=0
  function tick(n=1){
    for(let i=0;i<n;i++){
      samplePaddles(v,!!v.paused,false)
      now+=1000/rate
      advanceVehicleFrame(v,1/rate,null,null,now,now)
    }
  }
  return {host,v,down,up,tick,key}
}

function inactive(v){
  assert.equal(v.launchHold,0)
  assert.equal(v.launchReady,false)
  assert.equal(v.launchDrive,0)
  assert.doesNotMatch(paddleStatus(v,false),/弹射/)
}
function armed(v){
  assert.equal(v.launchReady,true)
  assert.equal(v.launchDrive,0)
  assert.deepEqual([v.gear,v.speed,v.vx,v.vz,v.lastAccel],[1,0,0,0,0])
  assert.match(paddleStatus(v,false),/READY.*W.*松.*S/)
  assert.doesNotMatch(paddleStatus(v,false),/Shift|空格/)
}

for(const [first,second] of [[W,S],[S,W]]){
  test(first+' 先按，再按 '+second+'，车先刹停再连续蓄力两秒，保持 W 松开 S 才弹出',t=>{
    const {v,down,up,tick}=keyboard(t)
    down(first)
    tick(4)
    inactive(v)
    down(second)
    for(let i=0;i<hz&&!v.launchHold;i++){
      tick()
      if(Math.abs(v.speed)>.04)inactive(v)
    }
    assert.ok(v.launchHold>0&&v.launchHold<=1/hz+1e-8)
    const z=v.z
    tick(readyFrames-2)
    assert.ok(!v.launchReady&&v.launchHold>1.9)
    assert.match(paddleStatus(v,false),/蓄力.*W\s*\+\s*S.*2/)
    tick()
    armed(v)
    tick(3*hz)
    armed(v)
    assert.equal(v.z,z)
    up(S)
    tick()
    assert.ok(v.launchDrive>0&&v.speed>0&&v.z>z&&v.gear===1)
    up(W)
    tick()
    inactive(v)
  })
}

test('提前一帧松脚刹正常起步，长帧不能补足两秒或沿用旧蓄力',t=>{
  const {v,down,up,tick}=keyboard(t)
  down(W,S)
  tick(readyFrames-1)
  up(S)
  tick()
  inactive(v)
  assert.ok(v.speed>0)
  down(S)
  tick(10)
  assert.equal(v.launchReady,false)
  assert.ok(v.launchHold>0&&v.launchHold<=10/hz+1e-8)
  advanceVehicleFrame(v,10)
  assert.ok(!v.launchReady&&v.launchHold<.4)
})

for(const duration of [24,readyFrames,5*hz]){
  test('蓄力 '+duration+' 帧松 W 可持续踩 S 驻停，再踩 W 从零重新计时',t=>{
    const {v,down,up,tick}=keyboard(t)
    down(W,S)
    tick(duration)
    assert.equal(v.launchReady,duration>=readyFrames)
    up(W)
    tick(2*hz)
    inactive(v)
    assert.deepEqual([v.z,v.speed,v.gear],[0,0,1])
    down(W)
    tick(readyFrames-1)
    assert.equal(v.launchReady,false)
    tick()
    armed(v)
    up(W,S)
    tick()
    inactive(v)
    down(S)
    tick(8)
    assert.ok(v.gear===-1&&v.speed<0&&v.z<0)
  })
}

for(const order of [[S,W],[W,S]]){
  test('同帧依次松 '+order.join('、')+' 不会误发，下一次 W 和 S 仍能各自起步',t=>{
    const {v,down,up,tick}=keyboard(t)
    down(...order)
    tick(readyFrames)
    armed(v)
    up(...order)
    tick(2*hz)
    inactive(v)
    assert.deepEqual([v.gear,v.z,v.speed],[1,0,0])
    down(W)
    tick(10)
    assert.ok(v.speed>0)
    inactive(v)
    up(W)
    down(S)
    tick(hz)
    assert.ok(v.speed<0&&v.gear===-1)
  })
}

test('原地 Shift 加 W 正常前进，两侧 Shift 都不替代脚刹',t=>{
  const {v,down,up,tick}=keyboard(t)
  for(const shift of ['ShiftLeft','ShiftRight']){
    down(shift,W)
    tick(readyFrames)
    inactive(v)
    assert.ok(v.z>0&&v.speed>0&&v.brake===0)
    up(shift,W)
    down('Space')
    tick(6*hz)
    assert.equal(v.speed,0)
    up('Space')
    tick()
  }
})

test('弹射准备时按松 Shift 不会释放或延长准备，仍由 S 决定起步',t=>{
  const {v,down,up,tick}=keyboard(t)
  down(S,W)
  tick(40)
  down('ShiftLeft')
  tick(readyFrames-41)
  assert.ok(!v.launchReady&&v.launchHold>1.9)
  tick()
  armed(v)
  up('ShiftLeft')
  tick(8)
  armed(v)
  assert.equal(v.z,0)
  up(S)
  tick()
  assert.ok(v.speed>0&&v.launchDrive>0)
})

test('空格驻车不代替 S，准备好后按空格取消，松开空格和两键后仍可普通起步',t=>{
  const {v,down,up,tick}=keyboard(t)
  down('Space',W)
  tick(readyFrames+1)
  inactive(v)
  assert.ok(v.handbrake&&v.speed===0&&v.z===0)
  down(S)
  tick(readyFrames)
  inactive(v)
  up('Space')
  tick(readyFrames)
  armed(v)
  down('Space')
  tick()
  inactive(v)
  up(S,W,'Space')
  tick(15)
  assert.equal(v.z,0)
  down(W)
  tick(6)
  assert.ok(v.speed>0)
  inactive(v)
})

test('手动 M2 蓄力锁一挡，拨片不能误升挡，取消恢复原挡，弹出时保持 M1',t=>{
  const {v,down,up,tick}=keyboard(t)
  down('ArrowUp')
  up('ArrowUp')
  tick(hz)
  assert.ok(v.manual&&v.gear===2)
  down(W,S)
  tick(readyFrames)
  armed(v)
  down('ArrowUp')
  up('ArrowUp')
  tick()
  armed(v)
  up(W)
  tick(hz)
  inactive(v)
  assert.ok(v.manual&&v.gear===2&&v.speed===0)
  down(W)
  tick(readyFrames)
  armed(v)
  up(S)
  tick(5)
  assert.ok(v.manual&&v.gear===1&&v.launchDrive>0&&v.speed>0)
})

function coasting(t,rate=hz){
  const r=keyboard(t,rate)
  const {v,down,up,tick}=r
  down('ArrowDown')
  up('ArrowDown')
  tick()
  down(W)
  tick(Math.round(rate*.7))
  up(W)
  tick(Math.max(1,Math.round(rate*.08)))
  assert.ok(v.spec.drive==='rwd'&&v.manual&&v.gear===1)
  assert.ok(v.speed>2&&v.lastAccel<0&&v.throttle===0&&!v.powerSlide)
  return r
}

for(const rate of [15,30,60,120]){
  test(rate+' Hz · 后驱 M1 滑行时两帧间一次完整 W 点按只补油一帧',t=>{
    const {v,down,up,tick}=coasting(t,rate)
    const before=v.speed
    down(W)
    up(W)
    tick()
    assert.equal(v.throttle,1)
    assert.ok(v.speed>before&&v.speed-before<=v.spec.traction/rate+1e-6)
    for(let i=0;i<5;i++){
      const previous=v.speed
      tick()
      assert.equal(v.throttle,0)
      assert.ok(v.speed<previous)
    }
  })
}

for(const pedal of [S,'Space'])for(const mode of ['held','brake-first','gas-first']){
  test(pedal+' 与 W 短点重叠时不夹带补油，后续独立点按正常 · '+mode,t=>{
    const {v,down,up,tick}=coasting(t)
    const before=v.speed
    if(mode==='gas-first')down(W,pedal)
    else down(pedal,W)
    up(W)
    if(mode!=='held')up(pedal)
    tick()
    assert.equal(v.throttle,0)
    assert.ok(v.speed<=before)
    up(pedal)
    for(let i=0;i<6;i++){
      tick()
      assert.equal(v.throttle,0)
    }
    down(W)
    up(W)
    tick()
    assert.equal(v.throttle,1)
  })
}

for(const cause of ['blur','sz-controls-release','pause','impact']){
  test('点油未采样即被 '+cause+' 打断，恢复后不重放旧点按',t=>{
    const {host,v,down,up,tick}=coasting(t)
    const before=v.speed
    down(W)
    up(W)
    if(cause==='pause')v.paused=true
    else if(cause==='impact')v.hitStopUntil=Infinity
    else host.dispatchEvent(new Event(cause))
    tick()
    v.paused=false
    v.hitStopUntil=0
    for(let i=0;i<3;i++){
      tick()
      assert.equal(v.throttle,0)
    }
    assert.ok(v.speed<before)
    down(W)
    up(W)
    tick()
    assert.equal(v.throttle,1)
  })
}

for(const event of ['blur','sz-controls-release']){
  test(event+' 时蓄力清零，自动连发不恢复，重新按键可再次起步',t=>{
    const {host,v,down,up,tick,key}=keyboard(t)
    down(W,S)
    tick(readyFrames)
    armed(v)
    host.dispatchEvent(new Event(event))
    key('keydown',W,true)
    tick(hz)
    inactive(v)
    assert.equal(v.z,0)
    up(S,W)
    down(W,S)
    tick(readyFrames)
    armed(v)
    up(S)
    tick()
    assert.ok(v.launchDrive>0&&v.speed>0)
  })
}
