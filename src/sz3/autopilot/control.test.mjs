import test from 'node:test'
import assert from 'node:assert/strict'
import {createPilot} from './control.js'

function fixture(){
  const car={x:110,z:-55,speed:0,yaw:.21,kind:'car',condition:100,driving:true}
  const drive={throttle:.7,steer:0}
  const notices=[],frames=[],host=new EventTarget(),query=[]
  const target={pos:[43,0]}
  let phase='driving',remain=105,following=false
  const trip=createPilot({
    host,notify:note=>notices.push(note),blocked:state=>!!state.locked,
    plan:(a,b)=>{
      query.push({a,b})
      return b.x?{distance:Math.hypot(b.x-a.x,b.z-a.z)*5,points:[a,b]}:null
    },
    follow:()=>({step:()=>({controls:drive,turn:1,status:phase,remaining:remain,following})}),
  })
  trip.listen(()=>frames.push(trip.snapshot()))
  const tick=(time,keys={},steering={})=>trip.tick(car,1/60,time,{},keys,steering)
  const key=(code,detail)=>host.dispatchEvent(Object.assign(new Event('keydown'),{code,...detail}))
  return {car,trip,key,tick,host,drive,notices,frames,target,query,
    phase:value=>{phase=value},remain:value=>{remain=value},leader:value=>{following=value}}
}

test('行驶中切换风格立即通知状态条、跟随器和设置，不重建路线',()=>{
  const {car,target}=fixture()
  const saved=[],applied=[],seen=[]
  const trip=createPilot({
    plan:()=>({distance:100,points:[{},{}]}),blocked:()=>false,
    follow:(_,options)=>{
      applied.push(options.mode)
      return {setMode:mode=>applied.push(mode)}
    },
    onModeChange:mode=>saved.push(mode),
  })
  trip.listen(()=>{if(trip.snapshot())seen.push(trip.getMode())})
  assert.equal(trip.start(car,{},target),'')
  const route=trip.path()
  trip.setMode('comfort')
  assert.equal(trip.path(),route)
  assert.equal(trip.owner(),car)
  trip.setMode('active')
  assert.deepEqual(seen,['active','comfort','active'])
  assert.deepEqual(applied,seen)
  assert.deepEqual(saved,['comfort','active'])
  trip.leave()
})

test('行车中可接管至 80 km/h，倒车时仍拒绝',()=>{
  const {trip,car,target}=fixture()
  for(const speed of [8,40/3.6,80/3.6]){
    car.speed=speed
    assert.equal(trip.start(car,{},target),'')
    assert.equal(trip.owner(),car)
  }
  assert.match(trip.start({...car,speed:-1},{},target),/停稳/)
  trip.leave()
})

test('a rejected target never cancels an existing drive or spends money',()=>{
  const {trip,car,target,query}=fixture()
  assert.match(trip.start(null,{},target),/驾驶汽车/)
  assert.match(trip.start(car,{locked:true},target),/无法/)
  assert.match(trip.start({...car,speed:81/3.6},{},target),/80/)
  assert.match(trip.start({...car,condition:30},{},target),/检修/)
  const task=Object.freeze({money:45,task:Object.freeze({id:1})})
  assert.equal(trip.start(car,task,target),'')
  assert.deepEqual(query[0].a,{x:22,z:-11,heading:car.yaw})
  const previous=trip.path()
  assert.match(trip.start(car,task,{pos:[0,0]}),/暂无/)
  assert.match(trip.start(car,task,{pos:[22,-11]}),/很近/)
  assert.equal(trip.path(),previous)
  assert.equal(trip.owner(),car)
  trip.leave()
  assert.equal(trip.owner(),undefined)
})

test('throttle, real steering, gear, door and page hide all release the previous driver',()=>{
  for(const action of ['KeyW','KeyF','KeyA','Space','tap','wheel','gear','hide','car','ban']){
    const {trip,car,target,tick,host,key,drive,notices}=fixture()
    trip.start(car,{},target)
    tick(1)
    key('KeyA',{ctrlKey:true})
    tick(2,{},{active:true,axis:.002})
    assert.equal(car.controls,drive)
    car.paused=true
    key('KeyW')
    tick(3,{throttle:true})
    assert.equal(trip.owner(),car)
    car.paused=false
    const stale=car.autoBrake
    switch(action){
      case 'tap':tick(4,{brake:true});break
      case 'wheel':tick(4,{},{active:true,axis:.05});break
      case 'gear':car.onManualTakeover('paddle');break
      case 'hide':host.dispatchEvent(new Event('pagehide'));break
      case 'car':trip.tick(null,1/60,4,{}, {},{});break
      case 'ban':trip.tick(car,1/60,4,{locked:true},{},{});break
      default:key(action)
    }
    assert.equal(trip.snapshot(),null,action)
    assert.equal(car.turnLamp,0)
    assert.equal(car.autoDriving,false)
    assert.equal(car.controls,null)
    assert.equal(car.onManualTakeover,null)
    assert.equal(car.autoBrake,null)
    stale()
    assert.equal(car.controls,null)
    if(action==='gear')assert.match(notices.at(-1),/换挡/)
    trip.leave()
  }
})

test('hazard immediately overrides throttle and owns brakes until a standstill',()=>{
  const {trip,car,tick,target,notices}=fixture()
  trip.start(car,{},target)
  tick(0)
  car.speed=9
  car.autoBrake()
  assert.equal(car.controls.brake,1)
  tick(.1)
  assert.equal(trip.snapshot().status,'hit')
  assert.equal(notices.length,0)
  car.speed=.01
  tick(.2)
  assert.equal(trip.snapshot(),null)
  assert.equal(car.speed,0)
  assert.match(notices.at(-1),/停车/)
})

test('同伴导航失效立即清路径，减速停车或手动接管，不跟随复用的位置',()=>{
  for(const manual of [true,false]){
    const {trip,car,target,notices,drive,query}=fixture()
    const pin={...target,scope:'companion',kind:'pin'}
    assert.match(trip.start(car,{},pin),/已失效/)
    assert.equal(query.length,0)
    const step=(t,current,keys={})=>trip.tick(car,1/60,t,{pin:current},keys,{})
    assert.equal(trip.start(car,{pin},pin),'')
    step(1,pin)
    assert.equal(car.controls,drive)
    assert.ok(trip.path().length)
    car.speed=8
    car.paused=true
    step(2,{...pin})
    assert.equal(trip.path(),undefined)
    assert.equal(car.controls.throttle,0)
    assert.equal(car.controls.brake,1)
    assert.equal(car.turnLamp,0)
    car.paused=false
    step(3,pin)
    assert.equal(trip.snapshot().status,'expired')
    assert.equal(car.controls.brake,1)
    if(!manual)car.speed=.02
    step(4,null,{brake:manual})
    assert.equal(trip.snapshot(),null)
    assert.equal(car.controls,null)
    assert.equal(car.autoDriving,false)
    assert.match(notices.at(-1),manual?/手动驾驶/:/碰面标记.*停车/)
    assert.equal(car.speed,manual?8:0)
  }
})

test('普通地图和任务目标不依赖同伴标记生命周期',()=>{
  const {trip,car,target,tick,drive}=fixture()
  for(const scope of [undefined,'map']){
    assert.equal(trip.start(car,{}, {...target,scope}),'')
    tick(1)
    assert.equal(car.controls,drive)
    assert.ok(trip.path())
    trip.leave()
  }
})

test('the HUD limits distance updates but signal and arrival changes publish immediately',()=>{
  const {trip,car,tick,target,notices,frames,phase,remain}=fixture()
  trip.start(car,{},target)
  tick(1)
  remain(97)
  tick(1.04)
  assert.equal(frames.at(-1).remaining,105)
  phase('red')
  tick(1.05)
  assert.equal(frames.at(-1).remaining,97)
  phase('arrived')
  tick(1.08)
  assert.equal(frames.at(-1),null)
  assert.match(notices[0],/目的地.*车道临停.*来车/)
  assert.doesNotMatch(notices[0],/车位|靠边停车/)
})

test('按速度和前车证据给提示，同一驾驶阶段切换提示也保留里程和控制',()=>{
  const {trip,car,tick,target,phase,leader,drive}=fixture()
  trip.start(car,{},target)
  let time=1
  for(const [status,speed,following,cue,throttle=.7] of [
    ['yield',14,true,'跟车中'],['yield',14,false,'避让中'],['yield',0,false,'礼让中'],
    ['red',.048,false,'驶近路口',.8],['red',7.273,false,'驶近路口',.8],
    ['red',10,true,'灯前减速',0],['red',0,false,'等信号',0],['driving',4,true,''],
  ]){
    phase(status)
    leader(following)
    drive.throttle=throttle
    car.speed=speed
    tick(time)
    time+=.2
    assert.deepEqual(trip.snapshot(),{status,cue,turn:1,remaining:105})
    assert.equal(car.controls,drive)
  }
  trip.leave()
})
