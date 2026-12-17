import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {applyProps} from '@react-three/fiber'
import {bodyWear} from '../drive/bodyDamage.js'
import {mergeStatic} from '../perf/merge.js'
import {specFor} from '../drive/powertrain.js'
import {impactVehicle,serviceVehicle,vehicleWarning,repairSeconds,repairProgress} from './carCondition.js'
import {makePuffs,fillPuffs,smokeCount,PARTICLES_PER_CAR,syncPuffs} from './vehicleSmokeData.js'

function car(condition){
  return {condition,spec:specFor({id:'gpt-992-gt3'}),kind:'car',
    speed:0,vx:0,vz:0,x:0,z:0,yaw:0,groundY:.06}
}

test('竖屏与旋转后都写入 R3F 挂载的材质，缓冲范围和更新次数随真实冒烟车辆变化',()=>{
  const data=makePuffs(1),v=car(50)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(data.positions,3))
  geometry.setAttribute('parameters',new T.BufferAttribute(data.params,2))
  const material=new T.ShaderMaterial()
  const points=new T.Points(geometry,material)
  applyProps(material,{uniforms:{screen:{value:0}}})
  for(const [condition,height,n,version] of [[50,812,10,1],[30,375,20,2],[0,1624,30,3]]){
    v.condition=condition
    const count=fillPuffs(data,[v],0,.6,1000)
    syncPuffs(points,count,height)
    assert.equal(points.visible,true)
    assert.equal(material.uniforms.screen.value,height)
    assert.deepEqual(geometry.drawRange,{start:0,count:n})
    assert.equal(geometry.attributes.position.version,version)
    assert.equal(geometry.attributes.parameters.version,version)
  }
  v.condition=100
  syncPuffs(points,fillPuffs(data,[v],0,.6,1000),812)
  assert.equal(points.visible,false)
  assert.equal(geometry.drawRange.count,0)
  assert.equal(geometry.attributes.position.version,3)
  geometry.dispose()
  material.dispose()
})

test('各画质档都保留灰烟、双倍黑烟、浓烟、短时火星和停车检修环',()=>{
  for(const quality of [undefined,0,1,2,3]){
    const n=smokeCount(50,quality)
    assert.ok(n>=10)
    assert.equal(smokeCount(51,quality),0)
    assert.equal(smokeCount(30,quality),n*2)
    assert.equal(smokeCount(0,quality),n*3)
    const v=car(0)
    const d=makePuffs(1)
    assert.equal(fillPuffs(d,[v],quality,0,1000),n*3+4)
    assert.equal(d.params[1],3)
    assert.equal(d.params[n*6+1],-1)
    serviceVehicle(v,1000,false)
    const parked=fillPuffs(d,[v],quality,.6,6000)
    assert.equal(parked,n*3+1)
    assert.equal(d.params[parked*2-1],-2)
    assert.ok(Math.abs(d.params[parked*2-2]-1/6)<1e-5)
    assert.equal(repairSeconds(v,6000),25)
    assert.equal(repairSeconds(v,30999),1)
    assert.equal(repairProgress(v,16000),.5)
    serviceVehicle(v,31000,false)
    assert.equal(repairSeconds(v,31000),0)
    assert.equal(fillPuffs(d,[v],quality,0,31000),0)
  }
})

test('不依赖当前驾驶对象，多车可同时冒烟，发动机前后位置有区分',()=>{
  const rear=car(39),front=car(17)
  front.spec=specFor({id:'gpt-m4-f82'})
  const data=makePuffs(2)
  const count=fillPuffs(data,[rear,front],0,0,0)
  assert.ok(count>=30&&count<2*PARTICLES_PER_CAR)
  assert.ok(data.positions[2]<0&&data.positions[10*3+2]>0)
  assert.equal(data.params[1],1)
  assert.equal(data.params[21],2)
  assert.ok(data.positions.every(Number.isFinite))
  assert.ok(data.params.every(Number.isFinite))
  assert.doesNotMatch(vehicleWarning(0,true),/F/)
  assert.match(vehicleWarning(0,false),/F/)
  assert.match(vehicleWarning(30,true),/40/)
})

test('超出场景上限的故障车辆不会导致烟雾绘制越界',()=>{
  const data=makePuffs(1)
  const count=fillPuffs(data,[car(0),car(0)],3,0,0)
  assert.ok(count>0&&count<=PARTICLES_PER_CAR)
})

test('只挤压受损车独立合批的外壳，维修后逐顶点还原，无共享模型污染',()=>{
  const v=car(100),group=new T.Group()
  const source=new T.Mesh(new T.BoxGeometry(1.8,1.1,4.5),new T.MeshBasicMaterial())
  source.position.y=.7
  group.add(source)
  const shell=mergeStatic(group).group
  group.add(shell)
  group.userData.cityMerged=true
  const old=source.geometry.attributes.position.array.slice()
  const pos=shell.children[0].geometry.attributes.position.array
  const original=pos.slice()
  for(let i=0;i<4;i++){
    impactVehicle(v,60,2000*i)
    bodyWear(group,v)
    if(i>0)assert.notDeepEqual(pos,original)
    assert.deepEqual(source.geometry.attributes.position.array,old)
  }
  serviceVehicle(v,6100,false)
  serviceVehicle(v,36100,false)
  bodyWear(group,v)
  assert.deepEqual(pos,original)
})
