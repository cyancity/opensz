import test from 'node:test'
import assert from 'node:assert/strict'
import {makeLookSpring,makeLookCurve,tiltPitch,radiansForDrag} from './look.js'
import {sanitize} from './settings.js'

function turn(hz,speed,mode='natural'){
  const curve=makeLookCurve()
  curve.reset(0)
  let angle=0
  for(let i=1;i<=hz;i++){
    const distance=speed/hz
    angle+=radiansForDrag(distance,false,curve.sample(distance,0,1000*i/hz,false,mode))
  }
  return angle
}
test('相同手势在 60、125、500、1000 Hz 的转角相同',()=>{
  for(const speed of [72,620,2150])for(const mode of ['natural','linear','soft']){
    for(const hz of [60,125,500])assert.ok(Math.abs(turn(hz,speed,mode)-turn(1000,speed,mode))<1e-8)
  }
})
test('缓慢微调降低增益，快速转身增加增益，线性模式保持固定',()=>{
  assert.ok(turn(125,60)<turn(125,60,'linear'))
  assert.ok(turn(125,2000)>turn(125,2000,'linear'))
  assert.ok(turn(125,2000,'soft')<turn(125,2000))
  assert.ok(Math.abs(turn(125,2000,'linear')-radiansForDrag(2000))<1e-8)
})
test('俯仰末端逐渐收速，回拉立刻响应，反复横扫不越界',()=>{
  assert.ok(tiltPitch(1.35,.08)<1.43)
  assert.ok(Math.abs(tiltPitch(1.5,-.08)-1.42)<1e-8)
  assert.equal(tiltPitch(0,0),0)
  assert.ok(Math.abs(tiltPitch(tiltPitch(1,.4),.4)-tiltPitch(1,.8))<1e-9)
  let p=0
  for(let i=0;i<150;i++){p=tiltPitch(p,i%2?8:-4);assert.ok(p>=-1.49&&p<=1.51)}
})
test('相机偏好兼容老存档并安全处理损坏的值',()=>{
  assert.equal(sanitize({curve:undefined,vertical:'bad'}).vertical,.82)
  assert.equal(sanitize({curve:'sprint'}).curve,'natural')
  assert.equal(sanitize({vertical:0}).vertical,.35)
})

test('回弹只在快速扫视触发，60–400 FPS 快速转身回到原落点',()=>{
  for(const fps of [30,60,100,144,200,400]){
    const s=makeLookSpring(),dt=1/fps
    for(let i=0;i<fps;i++){
      s.push(.65*dt,.12*dt)
      assert.deepEqual(s.step(dt,.38),{x:0,y:0})
    }
    for(let i=0;i<fps/4;i++)s.push(9*dt,8*dt),s.step(dt,.38)
    const peak=s.step(dt,.38)
    assert.ok(peak.x>.006&&peak.x<=.01749)
    assert.ok(peak.y>0&&peak.y<peak.x*.5)
    for(let i=0;i<fps*.35;i++)s.step(dt,.38)
    assert.deepEqual(s.step(dt,.38),{x:0,y:0})
    s.push(1,.15)
    assert.deepEqual(s.step(dt,0),{x:0,y:0})
  }
})
test('鼠标、触屏和回弹可以独立调节',()=>{
  const o=sanitize({sensitivity:1.6,touchSensitivity:.9,rebound:0})
  assert.equal(o.sensitivity,1.6)
  assert.equal(o.touchSensitivity,.9)
  assert.equal(o.rebound,0)
  assert.equal(sanitize({rebound:9}).rebound,1)
})

test('鼠标左右可独立减速，上下、触屏与旧版鼠标总倍率不变',async()=>{
  const {quality,editQuality,prefs}=await import('./settings.js')
  const before={...prefs()}
  try{
    editQuality({horizontal:1,sensitivity:1.2,vertical:.75})
    const x=radiansForDrag(115),y=radiansForDrag(115,false,1,true),touch=radiansForDrag(115,true)
    editQuality({horizontal:.45})
    assert.equal(quality.horizontal,.45)
    assert.equal(radiansForDrag(115),x*.45)
    assert.equal(radiansForDrag(115,false,1,true),y)
    assert.equal(radiansForDrag(115,true),touch)
    assert.equal(sanitize({horizontal:0}).horizontal,.1)
    assert.equal(sanitize({horizontal:9}).horizontal,2)
  }finally{editQuality(before)}
})
