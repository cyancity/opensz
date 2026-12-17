import assert from 'node:assert/strict'
import test from 'node:test'
import {streetTerrain} from '../../maps/streetGrid.js'
import {carriageways} from '../streetData.js'
import {solidAt,driveSweep} from '../collision/world.js'
import {trialBays,ownedBay,onMallCourt} from './parkingBays.js'
import {parkingNear} from './parking.js'

test('皇庭下沉庭院和人行桥不可召车，检验原悬空坐标',()=>{
  for(const [x,z] of [[-21,-71],[-21,-67],[-21,-75],[-21,-63],[17,-68]]){
    assert.ok(onMallCourt(x,z))
    const p=parkingNear([x,z],0)
    assert.ok(!p||!onMallCourt(p.x,p.z))
  }
  assert.ok(!onMallCourt(-26.2,-71))
  assert.ok(carriageways.blocks(-40,-41,.2))
})

test('全部预置车位及自有车的完整车身避让下沉层、车行道、建筑和其他车辆',()=>{
  const bays=[...trialBays,ownedBay]
  for(const [i,bay] of bays.entries()){
    const {x,z,yaw}=bay, r=.22
    const dx=Math.sin(yaw),dz=Math.cos(yaw),name=bay.id||'owned'
    assert.equal(driveSweep(x-dx*.35,z-dz*.35,x+dx*.35,z+dz*.35,r),1,name)
    for(const d of [-.52,-.3,0,.3,.52]){
      const u=x+dx*d,v=z+dz*d
      assert.ok(streetTerrain(u,v)&&!solidAt(u,v,r),name)
      assert.ok(!carriageways.blocks(u,v,r),name)
      for(const k of [-r,0,r])assert.ok(!onMallCourt(u+dz*k,v-dx*k),name)
    }
    for(const other of bays.slice(0,i))assert.ok(Math.hypot(other.x-x,other.z-z)>1.1,name)
  }
})
