import test from 'node:test'
import assert from 'node:assert/strict'
import { Y, SPAWN_POINT } from '../../streetData.js'
import { EDGE, SHELTERS, WALK_Y, roadZ } from '../../avenue/axis.js'
import { BRIDGES, avenueTrees } from '../../collision/avenueLayout.js'
import { streetFurniture } from '../../collision/streetLayout.js'
import { streetFloorAt } from '../streetFloor.js'
import { treeSites } from './sites.js'
import { CAPACITY, makeField, tickField, syncBatch } from './field.js'

const site={x:0,y:Y.paving,z:0,height:.85,radius:.2,angle:1,seed:.3,period:3}
const camera={x:0,y:.6,z:0}
const options=()=>({quality:{effects:3},intensity:.7,night:{value:.8}})

test('真实街树和深南大道两侧都有落点，湿边仍在铺装内',t=>{
  const sites=treeSites()
  const trees=streetFurniture().trees
  const avenues=[avenueTrees(-1),avenueTrees(1)]
  const count=[0,0,0]
  for (const p of sites) {
    const {x,y,z,height,radius:r}=p
    assert.ok(height>.5 && height<2.3 && r<.25)
    assert.ok(Math.sqrt(height/.981)+.8<p.period)
    const d=y===WALK_Y ? (z<roadZ(x,-1) ? -1 : 1) : 0
    count[d+1]++
    const row=d ? avenues[d<0 ? 0 : 1] : trees
    assert.ok(row.some(t=>(x-t.x)**2+(z-t.z)**2<.55**2))
    if (d) {
      assert.ok(!BRIDGES.some(b=>Math.abs(x-b)<1.8))
      assert.ok(!SHELTERS.some(([s])=>Math.abs(x-s-2*d)<2.2))
      const offset=(z-roadZ(x,d))*d-EDGE
      assert.ok(offset-r>=.39 && offset+r<=1.96)
      assert.ok(offset+r<1.09 || offset-r>1.16)
    } else assert.equal(y,Y.paving)
    for (let i=0;i<16;i++) {
      const a=i*Math.PI/8
      assert.equal(streetFloorAt(x+r*Math.cos(a),z+r*Math.sin(a)),y,JSON.stringify(p))
    }
  }
  assert.ok(count.every(n=>n>10),String(count))
  const field=makeField(sites)
  const nearby=tickField(field,options(),{...SPAWN_POINT,y:.6},.016)
  assert.ok(nearby>0 && nearby<CAPACITY)
  t.diagnostic(`深南大道北侧 ${count[0]}，普通街道 ${count[1]}，南侧 ${count[2]}，出生点周边入批 ${nearby}`)
})

test('淡入、日夜、暂停和切后台时钟不跳变',()=>{
  const f=makeField([site]), p=options()
  assert.equal(tickField(f,p,camera,.016),1)
  assert.ok(f.gain>0 && f.gain<p.intensity)
  assert.equal(f.night,.8)
  const time=f.time, gain=f.gain
  p.night.value=0
  p.paused=true
  assert.equal(tickField(f,p,camera,9),1)
  assert.equal(f.time,time)
  assert.equal(f.gain,gain)
  assert.equal(f.night,.8)
  p.paused=false
  assert.equal(tickField(f,p,camera,9,false,true),0)
  assert.equal(f.time,time)
  tickField(f,p,camera,9)
  assert.equal(f.time,time+.08)
  assert.equal(f.night,0)
  assert.ok(f.gain>gain)
})

test('强度、质量、减弱动态、车内和高空视角',()=>{
  const f=makeField([site]), p=options()
  for (const intensity of [0,-1,NaN,Infinity,undefined]) {
    p.intensity=intensity
    assert.equal(tickField(f,p,camera,.1),0)
    assert.equal(f.gain,0)
  }
  p.intensity=2
  p.night=2
  p.quality.effects=0
  assert.equal(tickField(f,p,camera,.1),0)
  for (const level of [1,2,3]) {
    p.quality.effects=level
    assert.equal(tickField(f,p,camera,.1),1)
    assert.equal(f.air,level>1)
    assert.equal(f.motion,level>1)
    assert.equal(f.range,[0,6,10,14][level])
  }
  assert.equal(f.night,1)
  const t=f.time
  for (const reduced of [false,true]) {
    p.reducedMotion=reduced
    assert.equal(tickField(f,p,camera,.04,!reduced),1)
    assert.ok(!f.motion && !f.air)
    assert.equal(f.time,t)
  }
  p.reducedMotion=false
  p.inVehicle=true
  p.maxDistance=4
  for (let i=0;i<120;i++) tickField(f,p,camera,.08)
  assert.ok(f.gain<=1 && f.gain>.99)
  assert.equal(f.range,4)
  assert.ok(f.motion && !f.air)
  assert.equal(tickField(f,p,{...camera,y:12},.04),0)
})

test('移位只换近区，原始数组复用，实例数有上限',()=>{
  const p=options()
  const f=makeField([site,{...site,x:-105,z:-51}])
  const {origin,shape}=f
  assert.equal(tickField(f,p,camera,.02),1)
  assert.ok(f.dirty)
  tickField(f,p,{...camera,x:1.99},.02)
  assert.equal(f.dirty,false)
  assert.equal(tickField(f,p,{...camera,x:-105,z:-51},.02),1)
  assert.ok(f.dirty)
  assert.equal(origin[0],-105)
  assert.equal(origin[2],-51)
  assert.equal(f.origin,origin)
  assert.equal(f.shape,shape)
  assert.equal(tickField(f,p,{...camera,x:104},.02),0)
  const full=makeField(Array(CAPACITY+1).fill(site))
  assert.equal(tickField(full,p,camera,.02),CAPACITY)
})

test('地面与雨滴共用时钟，切档只调整第二批的索引范围和可见性',()=>{
  function mesh() {
    return {
      geometry:{
        attributes:{aOrigin:{},aShape:{},aFlow:{}},
        setDrawRange(start,count){ this.indices=count },
      },
      material:{uniforms:{uTime:{},uRange:{},uNight:{},uGain:{},uMotion:{},uHeight:{}}},
    }
  }
  const pools=mesh(),air=mesh(),f=makeField([site]),p=options()
  for (const effects of [1,2,3,0]) {
    p.quality.effects=effects
    const count=tickField(f,p,camera,.02)
    syncBatch(pools,f,count,false)
    syncBatch(air,f,count,true,812)
    assert.equal(pools.visible,effects>0)
    assert.equal(air.visible,effects>1)
    if (effects===1) {
      assert.equal(air.geometry.attributes.aOrigin.needsUpdate,true)
      assert.equal(air.geometry.attributes.aFlow.needsUpdate,true)
      assert.equal(pools.material.uniforms.uMotion.value,0)
    }
    if (air.visible) {
      assert.equal(air.geometry.indices,effects===3 ? 12 : 6)
      assert.equal(air.geometry.instanceCount,1)
      assert.equal(air.material.uniforms.uHeight.value,812)
      assert.equal(air.material.uniforms.uTime.value,pools.material.uniforms.uTime.value)
    }
  }
})
