import test from 'node:test'
import assert from 'node:assert/strict'
import {METERS_PER_U} from '../geo/scale.js'
import {Y} from '../geo/surfaceLevels.js'
import {fleetBounds as bounds} from './travel.js'
import {heightM,makeWall,reachM,wallOpacity,writeWall} from './drivingWall.js'

const {xmin,xmax,zmin,zmax}=bounds
const midX=(xmin+xmax)/2,midZ=(zmin+zmax)/2
function driver(x=xmin+2,z=midZ){
  return {mode:'drive',vehicle:{kind:'car',driving:true,x,z,bound:bounds}}
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<.002,`${a} / ${b}`)

test('仅驾驶中的本地车辆有提示，停在界旁仍可见，离开驾驶立即隐藏',()=>{
  const {positions:p}=makeWall()
  const d=driver()
  assert.equal(writeWall(p,d),6)
  for(const change of [{mode:'walk'},{vehicle:null},{bicycle:true},{photoActive:true}]){
    assert.equal(writeWall(p,{...d,...change}),0)
  }
  for(const change of [{paused:true},{driving:false},{kind:'bicycle'},{bound:null},{z:NaN}]){
    assert.equal(writeWall(p,{...d,vehicle:{...d.vehicle,...change}}),0)
  }
})

test('四边落在米制车队接触面，朝内，近地且只取车旁一段',()=>{
  const {positions:p,indices}=makeWall()
  for(const [x,z,axis,edge] of [
    [xmin+1.2,midZ,0,xmin],[xmax-1.2,midZ,0,xmax],
    [midX,zmin+1.2,2,zmin],[midX,zmax-1.2,2,zmax],
  ]){
    assert.equal(writeWall(p,driver(x,z)),6)
    for(const k of indices.subarray(0,6))close(p[k*3+axis]*METERS_PER_U,edge)
    const dx=p[3]-p[0],dz=p[5]-p[2]
    close(Math.hypot(dx,dz)*METERS_PER_U,2*reachM)
    assert.ok(-dz*(x/METERS_PER_U-p[0])+dx*(z/METERS_PER_U-p[2])>0)
    assert.ok(p[1]<=Y.ground)
    close((p[7]-Y.ground)*METERS_PER_U,heightM)
  }
})

test('四角共用完整竖边，车辆沿一侧驶离时另一侧及时消失',()=>{
  const {positions:p}=makeWall()
  for(const x of [xmin,xmax])for(const z of [zmin,zmax]){
    const d=driver(x+Math.sign(midX-x)*.8,z+Math.sign(midZ-z)*.8)
    d.vehicle.kind='moto'
    assert.equal(writeWall(p,d),12)
    const vertices=i=>Array.from({length:4},(_,k)=>p.slice(i+k*3,i+k*3+3))
    const shared=vertices(0).filter(a=>vertices(12).some(b=>a.every((n,k)=>n===b[k])))
    assert.equal(shared.length,2)
    assert.notEqual(shared[0][1],shared[1][1])
    for(const point of shared){
      close(point[0]*METERS_PER_U,x)
      close(point[2]*METERS_PER_U,z)
    }
    d.vehicle.z=midZ
    assert.equal(writeWall(p,d),6)
    d.vehicle.x=midX
    assert.equal(writeWall(p,d),0)
  }
})

test('按实际车辆边界裁切，远处与传送到界外深处不绘制',()=>{
  const {positions:p}=makeWall()
  const d=driver(0,0)
  d.vehicle.bound={xmin:-120,xmax:200,zmin:-100,zmax:300}
  for(const x of [-120-reachM,-120+reachM,0,200-reachM]){
    d.vehicle.x=x
    assert.equal(writeWall(p,d),0)
  }
  d.vehicle.x=200-reachM+.1
  assert.equal(writeWall(p,d),6)
  close(p[0]*METERS_PER_U,200)
})

test('昼夜低透明度，汽车驾驶席与摩托第一人称进一步减淡',()=>{
  const d=driver()
  const day=wallOpacity(d,.7),night=wallOpacity(d,.01)
  assert.ok(day<.2&&day>night&&night>0)
  d.carView='seat'
  assert.ok(wallOpacity(d,.7)<day)
  d.vehicle.kind='moto'
  d.motoFirstPerson=true
  assert.ok(wallOpacity(d,.01)<night)
  d.motoFirstPerson=false
  assert.equal(wallOpacity(d,.01),night)
})
