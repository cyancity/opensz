import assert from 'node:assert/strict'
import test from 'node:test'
import {benches,seatNear} from '../../avatar/seats.js'
import {benchPair,clearAngle,benchPrompt,roomToStack} from './benchPair.js'
import {benchFrame,pairDistance,watchBenchInput} from './benchView.js'
import {touchLayout} from '../../touch/layout.js'

const board=benches.find(b=>b.name==='福田站'&&Math.abs(b.x+97)<.01)
const seat=seatNear(board.x,board.z)
const pose={seat,id:'sit',weight:1,time:.9}
function person(at,side=.144,front=0){
  const c=Math.cos(at.yaw),s=Math.sin(at.yaw)
  return {online:true,state:{scene:'street',pose:6,
    x:at.x+c*side+s*front,z:at.z-s*side+c*front,y:at.floor}}
}
const pair=benchPair(pose,[person(seat)])

test('双方在同一真实长椅才允许双人取景，不按玩家名和接近半径猜测',()=>{
  assert.ok(pair)
  assert.ok(Math.abs(pair.span-.144)<1e-7)
  for(const guest of [person(seat,0),person(seat,.27),person(seat,.145,.2),
    {...person(seat),online:false},null,{},person(benches.at(-1))])
    assert.equal(benchPair(pose,[guest]),null)
  for(const patch of [{scene:'roof'},{pose:0},{y:board.floor+.18},{x:NaN}]){
    const guest=person(seat)
    Object.assign(guest.state,patch)
    assert.equal(benchPair(pose,[guest]),null)
  }
  for(const patch of [{id:'wave'},{weight:.4},{photo:true},{time:.1},{seat:null},
    {seat:{...seat,kind:'end'}},{seat:{...seat,z:seat.z+.1}}])
    assert.equal(benchPair({...pose,...patch},[person(seat)]),null)
  assert.ok(benchPair(pose,[person(seat,-.144)]))
})

test('同伴隔着第三人时选邻座，取景不留姓名或消息',()=>{
  const side=seatNear(board.x+Math.cos(board.yaw)*.20,board.z-Math.sin(board.yaw)*.20)
  const a=person(side,-.335),b=person(side,-.144)
  b.name='example'
  const result=benchPair({...pose,seat:side},[a,b])
  assert.ok(Math.abs(result.span-.144)<1e-6)
  assert.ok(!JSON.stringify(result).includes('example'))
})

test('选择固定机位避开近处路人，远处和别层行人不会触发自动摆头',()=>{
  const visit=(depth,side=0,h=0)=>(x,z,u,v,take)=>take(
    pair.x+pair.sn*depth+pair.cs*side,pair.z+pair.cs*depth-pair.sn*side,seat.floor+h)
  assert.equal(clearAngle(pair,visit(2)),0)
  assert.equal(clearAngle(pair,visit(.3,0,.25)),0)
  assert.equal(clearAngle(pair,visit(.3,.07)),-.45)
  assert.equal(clearAngle(pair,visit(.3,-.07)),.45)
})

test('对话与起身在真实触控布局上纵向保留 12px，镜像和大按钮不进顶栏',()=>{
  for(const [w,h] of [[375,812],[390,844],[320,568],[344,620],[372,670],[768,1024]]){
    for(const buttonSize of [.6,1,1.3])for(const mirror of [true,false]){
      const {car,near2,near3}=touchLayout(w,h,{mirror,buttonSize,stickSize:1},false).buttons
      const top=h-car.bottom-car.height
      const across=(mirror?-1:1)*(car.width+12)
      for(const vehicle of [false,true]){
        const stack=roomToStack(top,car.height,vehicle)
        const rows=vehicle?2:1,talk=vehicle?near3:near2
        if(h>=812)assert.equal(stack,true)
        if(w===320&&buttonSize===1.3)assert.equal(stack,false)
        if(!stack)continue
        assert.equal(talk.left+rows*across,car.left)
        const target=top-rows*(talk.height+12)
        assert.ok(target>=140)
        assert.equal(target+talk.height,top-(rows-1)*(car.height+12)-12)
        if(w===375&&buttonSize===1&&!mirror)assert.ok(car.left>239+52)
      }
    }
  }
})

test('桌面、横屏、竖屏和宽间隔两人均给身侧、鞋子和举杯留出余量',()=>{
  for(const [aspect,fov] of [[1180/690,55],[375/812,78],[844/390,61],[320/900,84]]){
    for(const span of [.144,.23,.45]){
      const arm=pairDistance(aspect,fov,span)
      const height=arm*2*Math.tan(fov*Math.PI/360)
      assert.ok(height>=.65)
      assert.ok(height*aspect*.74>span+.225)
      if(span===.144)assert.ok(arm<1.05)
    }
  }
})

test('双人近景须手动进入，拖动优先，松开渐进回正，起身后交还且不改变视角偏好',()=>{
  const state={reduce:{matches:false}},view={shot:null,manual:false}
  const step=(at=seat)=>benchFrame(state,at,1/60,.46,78,seat.yaw-.18,.05,seat.x,seat.z,view)
  assert.equal(step(),null)
  view.shot={...pair,angle:0}
  const start=step().weight
  assert.ok(start>0&&start<.2)
  for(let i=0;i<60;i++)step()
  const still=step()
  assert.ok(still.weight>.999&&Math.abs(still.yaw-.18)<1e-6)
  view.manual=true
  assert.ok(step().weight>.6)
  for(let i=0;i<50;i++)step()
  assert.equal(step(),null)
  view.manual=false
  for(let i=0;i<60;i++)step()
  const weight=step(null).weight
  assert.ok(weight>.75&&weight<1)
  for(let i=0;i<60;i++)step(null)
  assert.equal(step(null),null)
  assert.equal(view.shot.seat,seat)
})

test('提示等候空闲，点击关闭或定时退出后不会因重坐重复弹出',()=>{
  for(const how of ['dismiss','timeout','leave']){
    const hint=benchPrompt()
    assert.equal(hint.update(9000,false),false)
    assert.ok(hint.update(12000,true))
    assert.ok(hint.update(15000,true))
    if(how==='dismiss')hint.dismiss()
    if(how==='leave')hint.update(15100,false)
    assert.equal(hint.update(how==='timeout'?17800:15400,true),false)
    assert.equal(hint.update(24000,true),false)
  }
})

test('触屏多指和右键移出画布都能释放，切走清除全部监听',()=>{
  const canvas=new EventTarget(),tasks=new Map(),state={manual:false}
  Object.assign(canvas,{tagName:'CANVAS',document:{pointerLockElement:null},
    setTimeout(fn){tasks.set(fn,fn);return fn},clearTimeout(fn){tasks.delete(fn)}})
  const send=(type,id)=>canvas.dispatchEvent(Object.assign(new Event(type),{pointerId:id}))
  const done=watchBenchInput(canvas,state)
  send('pointerdown',1);send('pointerdown',2);send('pointercancel',1)
  assert.ok(state.manual&&!tasks.size)
  send('lostpointercapture',2)
  for(const fn of tasks.values())fn()
  assert.equal(state.manual,false)
  send('pointerdown',3)
  assert.ok(state.manual)
  done()
  send('pointerdown',1)
  assert.equal(state.manual,false)
})
