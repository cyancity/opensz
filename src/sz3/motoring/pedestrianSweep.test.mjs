import test from 'node:test'
import assert from 'node:assert/strict'
import {CARS} from '../../cars/registry.js'
import dimensions from '../../cars/studio/dimensions.json' with {type:'json'}
import {createVehicleState} from '../../drive/physics.js'
import {roadZ} from '../avenue/axis.js'
import {bindPedestrians,hitPedestrians,personRadius,wouldHitPedestrian} from '../avatar/crowdMotion.js'
import {roadSession} from './roadSession.js'

const x=-91.55*5,z=roadZ(x/5,1)*5,state={day:1,minute:600}
const walker=()=>({placed:true,down:0,touching:false,chat:.3,wave:.6,answer:1})

test('各车型车头、侧面和斜掠圆角相差 1 cm，手动只结算一次，自动在同一边界停车',t=>{
  const walkers=[]
  t.after(bindPedestrians({active:1,walkers}))
  const impacts=[],offenses=[]
  const session=roadSession(e=>impacts.push(e.kind),kind=>offenses.push(kind))
  for(const model of CARS)for(const gap of [-.01,.01]){
    // Expected edges come from the model declaration in mm, independently
    // of the driving footprint conversion.
    const [length,width]=dimensions[model.id],w=width/2000,l=length/2000
    const r=personRadius*5+gap,d=r*Math.SQRT1_2
    for(const [face,u,v,a,b,c,e] of [
      ['front',0,l+r,0,-.4,0,0],
      ['reverse',0,-l-r,0,.4,0,0],
      ['side',w+r,0,-.4,0,0,0],
      ['corner',w+d,l+d,-.35,.35,.35,-.35],
    ])for(const autoDriving of [false,true]){
      const label=[model.id,face,gap,autoDriving].join(' ')
      const yaw=1.13,sn=Math.sin(yaw),cs=Math.cos(yaw)
      const X=(i,j)=>x+i*cs+j*sn,Z=(i,j)=>z-i*sn+j*cs
      const n=walkers[0]={...walker(),x:X(u,v)/5,z:Z(u,v)/5}
      const before={...n},car=createVehicleState(model,'car',X(a,b),Z(a,b),yaw)
      let brakes=0
      const start=[car.x,car.z,yaw]
      Object.assign(car,{_px:car.x,_pz:car.z,_pyaw:yaw,autoDriving,autoBrake(){brakes++}})
      session.switchTo(car)
      Object.assign(car,{x:X(c,e),z:Z(c,e),speed:face==='reverse'?-6:6})
      impacts.length=offenses.length=0
      session.advance(car,.04,state,1000)
      const struck=gap<0&&!autoDriving
      if(struck){
        assert.ok(n.down>0&&n.touching&&car.incident,label)
        session.advance(car,.04,state,1040)
      }else assert.deepEqual(n,before,label)
      assert.deepEqual(impacts,struck?['pedestrian']:[],label)
      assert.deepEqual(offenses,struck?['pedestrian']:[],label)
      assert.equal(brakes,Number(autoDriving&&gap<0),label)
      if(brakes)assert.deepEqual([car.x,car.z,car.yaw],start,label)
      else assert.ok(Math.hypot(car.x-X(c,e),car.z-Z(c,e))<1e-8,label)
    }
  }
})

test('只读查询保护恢复中和低速横穿的行人，不释放其他接触锁',t=>{
  const n={...walker(),x:0,z:.58},away={...walker(),x:3,z:3,touching:true}
  t.after(bindPedestrians({active:2,walkers:[away,n]}))
  const body={x:0,z:.1,fromX:0,fromZ:0,halfWidth:.2,halfLength:.45,yaw:0,speed:.03}
  for(const down of [0,2]){
    n.down=down
    const before=[{...away},{...n}]
    assert.equal(wouldHitPedestrian(body),true)
    assert.deepEqual([away,n],before)
  }
})

test('转弯中段车角扫过，首尾均不重叠，跨 ±π 取短弧',t=>{
  const w=.2,l=.46,n={...walker(),x:0,z:0}
  t.after(bindPedestrians({active:1,walkers:[n]}))
  const body={x:0,z:0,fromX:0,fromZ:0,halfWidth:w,halfLength:l,
    fromYaw:Math.PI-.25,yaw:-Math.PI+.25,speed:5}
  for(const gap of [.002,-.002]){
    const factor=1+(personRadius+gap)/Math.hypot(w,l)
    n.x=-w*factor;n.z=-l*factor
    for(const yaw of [body.fromYaw,body.yaw]){
      assert.equal(wouldHitPedestrian({...body,fromX:undefined,fromZ:undefined,fromYaw:yaw,yaw}),false)
    }
    assert.equal(wouldHitPedestrian(body),gap<0)
    const hits=hitPedestrians(body)
    assert.equal(hits.length,Number(gap<0))
    if(hits.length)assert.ok(hits[0].t>0&&hits[0].t<1)
  }
})
