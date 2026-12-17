import {test} from 'node:test'
import assert from 'node:assert/strict'
import {actions,activate,available,shortcuts,streetMode} from './actions.js'
import {bikeNearby,boardingHint,liftReason,onBike,rideReadout,watchRide} from './riding.js'
import {makeRide,stepRide} from '../cycling/dynamics.js'
import {controlLayout} from '../touch/bicycle.js'
import {touchDefaults} from '../touch/preferences.js'

const walk={mode:'walk',vehicle:null,bicycle:false}
const cycle={...walk,bicycle:true}
const stop={law:{reason:'pedestrian',lockedUntil:Date.now()+60000}}
const near={nearVehicle:'共享单车 · 福田站',nearVehicleState:{kind:'bicycle',condition:100}}
const menu=(drive,sz={},state={},ride={},motion={})=>Object.fromEntries(
  actions(state,drive,sz,motion,{},{},0,ride).map(item=>[item.id,item]))

test('步行靠近换为骑车，离开后原扇区不能误上机动车，停驾只限制机动车',()=>{
  assert.equal(streetMode(walk),'walk')
  assert.ok(bikeNearby(near))
  assert.deepEqual(boardingHint(near,false),{action:'F 骑车',title:near.nearVehicle})
  assert.deepEqual(boardingHint(near,true),{action:'骑车',title:near.nearVehicle})
  const sent=[],tap=key=>sent.push(key)
  for(const state of [{},stop]){
    const bike=menu(walk,near,state)
    assert.equal(bike.board,undefined)
    assert.equal(bike.cycle.label,'骑车')
    assert.ok(!bike.cycle.reason)
    assert.equal(shortcuts('walk',!!state.law,true).find(([key])=>key==='F')[1],'骑车')
    activate(bike.cycle,{tap})
    const car=menu(walk,{nearVehicleState:{kind:'car',condition:100}},state)
    assert.equal(car[bike.cycle.id],undefined)
    activate(car[bike.cycle.id],{tap})
    assert.equal(!!car.board.reason,!!state.law)
    assert.equal(!!bike.trial.reason,!!state.law)
    activate(menu(walk,near,state,{}, {air:true}).cycle,{tap})
  }
  assert.deepEqual(sent,['KeyF','KeyF'])
})

test('骑行保留步行镜头，使用独立快捷条和轮盘，不混入喇叭、拨片、试驾或手势',()=>{
  assert.ok(onBike(cycle))
  assert.equal(cycle.mode,'walk')
  assert.equal(streetMode(cycle),'bicycle')
  assert.equal(streetMode({...cycle,mode:'drive',vehicle:{kind:'car'}}),'car')
  assert.equal(streetMode({...cycle,mode:'drive',vehicle:{kind:'moto'}}),'moto')
  assert.equal(streetMode({...cycle,mode:'garage'}),null)
  assert.ok(available({},cycle,{}))
  assert.equal(available({}, {...cycle,photoActive:true},{}),false)
  for(const state of [{panel:'map'},{ride:{}},{portrait:true},{camMode:'overlook'}]){
    assert.equal(available(state,cycle,{}),false)
  }
  assert.deepEqual(shortcuts('bicycle',true),[['C','按住翘头'],['V','视角'],['F','下车']])
  for(const state of [{},stop]){
    const items=menu(cycle,near,state,{speed:3.2})
    assert.deepEqual(Object.keys(items),['help','lift','map','settings','exit','view'])
    const sent=[]
    for(const item of [items.lift,items.view,items.exit])activate(item,{tap:code=>sent.push(code)})
    assert.deepEqual(sent,['KeyC','KeyV','KeyF'])
    assert.equal(menu(cycle,near,state,{stopping:true}).exit.reason,'停车中')
    assert.equal(menu(cycle,near,state,{brake:true}).lift.reason,'先松刹车')
    assert.ok(menu(cycle,near,state,{speed:4},{air:true}).lift.reason)
  }
})

test('抬轮扇区和实际速度边界一致，刹车、抬轮中、停车中不再发按键',()=>{
  for(const speed of [-1.3,0,1.1,1.12,3.2,6.67,9.17]){
    const ride={...makeRide(),speed}
    const enabled=!liftReason(ride)
    stepRide(ride,{forward:1,lift:true},1/60)
    assert.equal(enabled,ride.liftTime>0)
  }
  for(const key of ['brake','stopping','liftTime','liftHeld','lift']){
    const item=menu(cycle,{},stop,{speed:3.8,[key]:true}).lift
    assert.ok(item.reason)
    activate(item,{tap:assert.fail})
  }
})

test('推车速度以绝对值显示，距离从米切换到公里，动态只写变化的读数，后台与卸载清理',()=>{
  assert.deepEqual(rideReadout({speed:-1.3,distance:75.3}),{kph:'5',trip:'75 米',state:'推车'})
  assert.deepEqual(rideReadout({speed:5,distance:1270,lift:.2}),{kph:'18',trip:'1.27 公里',state:'翘头 11°'})
  assert.deepEqual(rideReadout({speed:7,distance:1270,lift:1.2,overTime:.3}),{kph:'25',trip:'1.27 公里',state:'偏高 69°'})
  assert.deepEqual(rideReadout({speed:NaN,distance:-1}),{kph:'0',trip:'0 米',state:''})
  assert.equal(rideReadout({speed:3,stopping:true,brake:true}).state,'停车中')
  const ride={speed:5,distance:1}
  const doc=new EventTarget(),fields={},writes=[]
  const root={querySelector(key){return {set textContent(value){fields[key]=value;writes.push(key)}}}}
  let tick=null,count=0
  const clock={
    setInterval(cb,ms){assert.ok(ms>70&&ms<100);tick=cb;return ++count},
    clearInterval(){tick=null},
  }
  const off=watchRide(root,ride,doc,clock)
  assert.equal(fields['.sz-ride-kph b'],'18')
  assert.equal(writes.length,3)
  tick()
  assert.equal(writes.length,3)
  ride.distance+=1
  tick()
  assert.equal(writes.length,4)
  assert.equal(fields['.sz-ride-distance'],'2 米')
  doc.hidden=true
  doc.dispatchEvent(new Event('visibilitychange'))
  assert.equal(tick,null)
  ride.speed=0;ride.brake=true
  doc.hidden=false
  doc.dispatchEvent(new Event('visibilitychange'))
  assert.equal(fields['.sz-ride-state'],'刹车')
  assert.equal(fields['.sz-ride-kph b'],'0')
  off()
  doc.dispatchEvent(new Event('visibilitychange'))
  assert.equal(tick,null)
  assert.equal(count,2)
})

// Geometric bounds only. Text shaping with the user's actual font and
// pointer interaction still need a real browser check.
test('触控单车显示和步行骑车提示在横竖屏、独立缩放和左右手布局中避开按键与摇杆',()=>{
  const sizes=[[320,535],[360,740],[375,812],[390,844],[430,800],[600,820],
    [540,390],[568,320],[667,375],[788,335],[844,390],[1180,820]]
  const overlap=(a,b)=>Math.min(a.left+a.width,b.left+b.width)>Math.max(a.left,b.left)&&
    Math.min(a.bottom+a.height,b.bottom+b.height)>Math.max(a.bottom,b.bottom)
  for(const [w,h] of sizes)for(const mirror of [false,true])for(const stake of [.6,1,1.3]){
    for(const buttonSize of [.6,1,1.3])for(const kind of ['bicycle','walk']){
      const settings={...touchDefaults,stickSize:stake,buttonSize,mirror}
      const {buttons,handX,handBottom,zone,pad,portrait}=controlLayout(w,h,settings,kind)
      const riding=kind==='bicycle'
      for(const hands of riding?[false]:[false,true]){
        const small=!portrait&&hands&&w<=700
        const width=small?62:riding?(w<=700?146:194):Math.min(portrait?230:252,w*(portrait?.62:.26))
        const bottom=portrait?handBottom+(riding?12:75):small?94:hands?64:12
        const hud={left:handX-width/2+(small?(mirror?39:-39):0),bottom,width,height:30}
        const controls={...buttons,pad:{...pad,left:pad.left+zone.left}}
        for(const [name,b] of Object.entries(controls)){
          assert.ok(!overlap(hud,b),[name,w,h,mirror,stake,buttonSize,kind,hands].join(' '))
        }
      }
    }
  }
})
