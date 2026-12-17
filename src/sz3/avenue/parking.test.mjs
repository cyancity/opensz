import test from 'node:test'
import assert from 'node:assert/strict'
import {SPAWN} from '../locations.js'
import {TRANSIT} from '../life/contracts.js'
import {sweepAt,registerBox} from '../collision/world.js'
import {medianZ,HALF} from '../geo/CoreStreets/layout.js'
import {EDGE,roadZ} from './axis.js'
import {pedestrianGround} from './walkSafety.js'
import {exitSpot} from './exitSpot.js'
import {parkingNear} from './parking.js'
import {trialBays} from './parkingBays.js'

function checkSpace(origin,p){
  assert.ok(p,'no safe space at '+origin)
  const s=Math.sin(p.yaw),c=Math.cos(p.yaw)
  assert.ok(Math.hypot(p.x-origin[0],p.z-origin[1])<4)
  assert.equal(sweepAt(...origin,p.x,p.z,.068),1)
  assert.equal(sweepAt(p.x-.485*s,p.z-.485*c,p.x+s,p.z+c,.27),1)
  for(const d of [-.46,0,.46])for(const side of [-.21,.21]){
    assert.ok(pedestrianGround(p.x+s*d+c*side,p.z+c*d-s*side))
  }
  const exit=exitSpot(p.x,p.z,p.yaw)
  assert.ok(exit&&pedestrianGround(...exit))
  assert.equal(sweepAt(p.x,p.z,...exit,.074),1)
  return exit
}

test('首车和下车后召来的模组汽车各有出路，避开绿篱和盲道',()=>{
  const p=parkingNear(SPAWN,-1.05)
  const exit=checkSpace(SPAWN,p)
  const second=parkingNear(exit,p.yaw,(u,v)=>Math.hypot(u-p.x,v-p.z)<1)
  checkSpace(exit,second)
  assert.ok(Math.hypot(second.x-p.x,second.z-p.z)>1.1)
  for(const b of [p,second]){
    const edge=b.z-roadZ(b.x,1)-EDGE
    assert.ok(edge-.22>.36 && edge+.22<1.09)
    assert.ok(Math.sin(b.yaw)>.99)
  }
})

test('朝向改变时七个地铁落点和福华三路两侧均有非车道位置',()=>{
  const blocked=(u,v)=>trialBays.some(b=>Math.hypot(u-b.x,v-b.z)<1)
  for(const {pos,yaw} of TRANSIT){
    for(let i=0;i<24;i++)checkSpace(pos,parkingNear(pos,yaw+i*Math.PI/12,blocked))
  }
  for(const dir of [-1,1]){
    const pos=[-36,medianZ(-180)/5+dir*(HALF/5+.83)]
    const p=parkingNear(pos,dir*1.57,blocked)
    checkSpace(pos,p)
    assert.ok(dir*(p.z*5-medianZ(p.x*5))>HALF+1.1)
  }
})

test('连续检查车身侧边与车前，遇细柱换位，全部被占时不退回空车道',()=>{
  const p=parkingNear(SPAWN,-1.05)
  for(const [along,across] of [[.245,.19],[.96,0]]){
    const remove=registerBox({x:p.x+along,z:p.z+across,w:.02,d:.02,height:.4})
    try{
      const other=parkingNear(SPAWN,-1.05)
      assert.notDeepEqual(other,p)
      checkSpace(SPAWN,other)
    }finally{remove()}
  }
  assert.equal(parkingNear(SPAWN,-1.05,()=>true),null)
})
