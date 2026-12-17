import test from 'node:test'
import assert from 'node:assert/strict'
import {streetHost} from './host.js'

function setup(driver=true){
  const person={scene:'street',pose:0,gesture:0,car:0,x:0,z:0,y:.075}
  const car={scene:'street',pose:7,gesture:0,car:1,x:1,z:0,y:.07}
  const street={panel:null,hp:90}
  const vehicle={id:'city-hatch',kind:'car',vx:0,vz:0,yawRate:0,speed:0,condition:99}
  const d=driver?{vehicle,mode:'drive',carView:'near'}:{vehicle:null,mode:'walk'}
  let events=[]
  const host=streetHost({read:()=>street,drive:d,
    walking:()=>({...driver?car:person}),
    safe:()=>!street.road,blocked:()=>street.unsafe,choosing:()=>!!street.wheel,
    pausedByMenu:v=>street.paused===v,
    enter(){events.push('start');street.panel='scenic'},
    leave(){events.push('end');street.panel=null},stalled:yes=>events.push(yes?'stall':'back'),
  })
  const check=(time,phase='invite')=>host.eligible(driver?'driver':'guest',phase,driver?person:car,time)
  return {host,check,d,car,person,street,events,vehicle}
}

test('乘客选择快捷操作时不接入镜头，司机打开轮盘不打断同行',()=>{
  const guest=setup(false),driver=setup()
  assert.ok(guest.check(0))
  assert.equal(driver.check(0),null)
  assert.ok(driver.check(500))
  guest.street.wheel=driver.street.wheel=true
  assert.equal(guest.check(600),null)
  driver.vehicle.paused=true
  assert.equal(driver.check(600,'ride'),null,'unrelated pauses stop the shared ride')
  driver.vehicle.paused=false
  assert.equal(driver.check(650),null)
  assert.ok(driver.check(1150))
  driver.street.paused=driver.vehicle
  driver.vehicle.paused=true
  assert.ok(driver.check(1170))
  assert.ok(driver.check(1190,'ride'))
  driver.street.panel='settings'
  assert.equal(driver.check(1210,'ride'),null)
})

test('司机要停稳半秒，在近处步行的朋友才可收到邀请',()=>{
  const {check,vehicle,person}=setup()
  assert.equal(check(0),null)
  assert.equal(check(499),null)
  assert.equal(check(500).vehicle,vehicle)
  vehicle.vx=.51
  assert.equal(check(550),null)
  vehicle.vx=0
  assert.equal(check(600),null)
  assert.equal(check(1100).car,1)
  person.x=-.61
  assert.equal(check(1300),null)
  person.x=-.55
  person.y=.45
  assert.equal(check(1400),null)
  person.y=.075
  person.gesture=30
  assert.equal(check(1500),null)
  person.gesture=0
  person.pose=2
  assert.equal(check(2100),null)
})

test('行驶中的副驾退出街道可见性，司机仍可行驶但不能共享座舱或损坏车辆',()=>{
  const {check,vehicle,d,person}=setup()
  vehicle.vx=12
  person.scene='away'
  assert.equal(check(0),null)
  assert.equal(check(0,'ride').vehicle,vehicle)
  for(const mode of ['seat','anything',null]){
    d.carView=mode
    assert.equal(check(250,'ride'),null)
  }
  d.carView='far'
  assert.equal(check(500,'ride').car,1)
  vehicle.condition=0
  assert.equal(check(750,'ride'),null)
  vehicle.condition=22
  vehicle.paused=true
  assert.equal(check(900,'ride'),null)
  vehicle.paused=false
  vehicle.kind='moto'
  assert.equal(check(1100,'ride'),null)
})

test('副驾须在安全人行空间且无任务占用，失效时只结束本次共享',()=>{
  const {host,check,person,street,events}=setup(false)
  for(const [key,value] of Object.entries({panel:'settings',route:{},ride:{},delivery:{},
    job:{},task:{until:1},portrait:true,hp:0,road:true,unsafe:true})){
    const before=street[key]
    street[key]=value
    assert.equal(check(0),null,key)
    street[key]=before
  }
  assert.equal(check(0).car,1)
  assert.equal(check(0,'ride'),null)
  host.transition({phase:'offered'})
  host.transition({phase:'waiting'})
  assert.deepEqual(events,[])
  host.transition({phase:'riding'})
  host.transition({phase:'riding'})
  assert.equal(check(100,'ride').car,1)
  host.lag(true)
  host.lag(true)
  person.z=.05
  assert.equal(check(200,'ride'),null)
  host.reset()
  host.transition(null)
  host.lag(true)
  assert.deepEqual(events,['start','stall','back','end'])
  assert.equal(street.panel,null)
  assert.equal(person.z,.05)
})
