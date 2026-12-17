import test from 'node:test'
import assert from 'node:assert/strict'
import {streetSignals} from './signalLayout.js'
import {streetArms} from './streetArms.js'
import {pedestrianPaths,pedestrianGround} from './walkSafety.js'
import {SHELTERS,roadZ} from './axis.js'
import {docks} from '../cycling/docks.js'
import {ALL_ROADS,PAVED_WALKS,Y} from '../streetData.js'
import {streetFloorAt} from '../geo/streetFloor.js'
import {streetFurniture} from '../collision/streetLayout.js'
import {streetStops} from '../roadRules/streetLights.js'
import {walkable} from '../../maps/streetGrid.js'

function clearance(p,paths,roads=false){
  let nearest=Infinity
  for(const path of paths){
    const {pts}=path
    for(let i=1;i<pts.length;i++){
      const [x,z]=pts[i-1],[u,v]=pts[i]
      const dx=u-x,dz=v-z
      const t=Math.max(0,Math.min(1,((p.x-x)*dx+(p.z-z)*dz)/(dx*dx+dz*dz||1)))
      nearest=Math.min(nearest,Math.hypot(x+t*dx-p.x,z+t*dz-p.z)-(roads?path.w/2:0))
    }
  }
  return nearest
}

test('校正角杆复用原相位，无双重灯箱；基座在机动车、自行车、盲道、步行带和车站之外',()=>{
  const arms=streetArms(),{lamps,trees}=streetFurniture()
  const corners=streetSignals.filter(p=>p.cornerOnly)
  assert.equal(corners.length,9)
  for(const p of corners){
    const name=p.stop.name
    assert.ok(!arms.some(a=>a.stop===p.stop),name)
    assert.equal(streetSignals.filter(q=>q.stop===p.stop||q.secondary===p.stop).length,1,name)
    const y=streetFloorAt(p.x,p.z)
    assert.ok(y===Y.ground||y===Y.park,name)
    for(let i=0;i<12;i++){
      const x=p.x+.06*Math.cos(i*Math.PI/6),z=p.z+.06*Math.sin(i*Math.PI/6)
      assert.ok(walkable(x,z)&&pedestrianGround(x,z)&&streetFloorAt(x,z)===y,name)
    }
    // The paving is 8 m wide, with tactile guidance near the centre.
    assert.ok(clearance(p,PAVED_WALKS)>.89&&clearance(p,pedestrianPaths)>.89,name)
    assert.ok(clearance(p,ALL_ROADS,true)>.28,name)
    const close=(q,min)=>Math.hypot(q.x-p.x,q.z-p.z)<min
    assert.ok(!lamps.some(q=>close(q,.7))&&!trees.some(q=>close(q,.87*q.s+.11)),name)
    assert.ok(!streetSignals.some(q=>p!==q&&close(q,1))&&!docks.some(q=>close(q,2.5)),name)
    for(const [x] of SHELTERS)for(const dir of [-1,1]){
      assert.ok(Math.abs(p.x-x)>=8||Math.abs(p.z-roadZ(x,dir))>=14,name)
    }
    for(const s of streetStops){
      const lateral=(p.z-s.z)*s.fx-(p.x-s.x)*s.fz
      assert.ok(Math.abs(lateral)>=s.length/2+1||Math.abs(s.distance(p.x,p.z))>=2.4,name)
    }
  }
})
