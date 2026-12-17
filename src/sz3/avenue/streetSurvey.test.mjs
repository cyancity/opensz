import test from 'node:test'
import assert from 'node:assert/strict'
import {INTERSECTIONS} from '../streetData.js'
import {driveSweep} from '../collision/world.js'
import {streetFloorAt} from '../geo/streetFloor.js'
import {Y} from '../geo/surfaceLevels.js'
import {indexWays,groundJunction,measuredArms} from './streetApproaches.js'
import {streetCrossings,joinCrossings} from './signalLayout.js'
import {streetStops} from '../roadRules/streetLights.js'
import {makeRoadJudge} from '../roadRules/sensor.js'

const fuhua=streetStops.filter(s=>s.name.includes('福华路'))
const east=fuhua.find(s=>s.name.includes('彩田路') && s.fx>.95)
const original=joinCrossings(INTERSECTIONS)

test('要有足够的同层交点证据才补全双幅路，保留已测路口编号、朝向和周期',()=>{
  const ways=indexWays()
  const site=original[east.index]
  const junction=groundJunction(ways,site)
  const measured=measuredArms(site,junction)
  assert.ok(measured && measured.wA*5>34 && measured.wB*5>42)
  assert.equal(measuredArms(site,{...junction,shared:false}),null)
  assert.equal(measuredArms(site,{...junction,A:[]}),null)
  assert.equal(measuredArms(site,{...junction,B:junction.B.map(q=>({...q,r:{...q.r,bridge:true}}))}),null)
  assert.equal(measuredArms({...site,nameA:''},junction),null)
  assert.equal(fuhua.length,12)
  for(const s of fuhua){
    const before=original[s.index],after=streetCrossings[s.index]
    for(const k of ['nameA','nameB','yawA','yawB'])assert.equal(after[k],before[k])
    assert.equal(s.offset,s.index*7%42)
  }
})

test('福华路三处交叉口实测十二向，停止线在沥青上，前后 90 米有连续车身净空',()=>{
  for(const s of fuhua){
    assert.ok(s.length*5>16)
    for(let k=-8;k<=8;k++){
      const d=k/16*(s.length-.44)
      const x=s.x-s.fz*d,z=s.z+s.fx*d
      assert.equal(streetFloorAt(x,z),Y.major,s.name)
      assert.equal(driveSweep(x-s.fx*7,z-s.fz*7,x+s.fx*11,z+s.fz*11,.22),1,s.name)
    }
  }
})

test('彩田路口东行线在南半幅，旧误投影到北半幅的车辆不会触发相反方向红灯',()=>{
  assert.ok(east.z*5> -447 && east.z*5< -441)
  const judge=makeRoadJudge()
  function cross(x,z) {
    const d=east.distance(x,z),u=x+east.fx*d,v=z+east.fz*d
    return judge.step({
      x:u+east.fx*.04,z:v+east.fz*.04,prevX:u-east.fx*.04,prevZ:v-east.fz*.04,
      speed:8,dt:.05,yaw:Math.atan2(east.fx,east.fz),now:(42-east.offset+30)*1000,
    })
  }
  assert.ok(!east.contains(804.418/5,-455.5/5))
  assert.ok(!cross(804.418/5,-455.5/5).events.includes('red'))
  assert.deepEqual(cross(east.x,east.z).events,['red'])
})
