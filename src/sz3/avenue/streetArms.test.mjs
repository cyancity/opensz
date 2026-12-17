import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {streetArms,ARM} from './streetArms.js'
import {streetSignalBatch} from './streetSignalBatch.js'
import {streetColor} from './streetApproaches.js'
import {streetSignals} from './signalLayout.js'
import {streetFurniture} from '../collision/streetLayout.js'
import {CollisionGrid} from '../collision/grid.js'
import {addBuildings,addLandmarks,addParks} from '../collision/architecture.js'
import {driveSweep,sweepAt} from '../collision/world.js'
import {streetFloorAt} from '../geo/streetFloor.js'
import {Y} from '../geo/surfaceLevels.js'
import {createDriveFocus,stepDriveFocus} from '../driveFocus.js'
import {responsiveFov} from '../touch/fov.js'

const arms=streetArms()
const lane=(s,m,d)=>[s.x*5-s.fx*d-s.fz*m,s.z*5-s.fz*d+s.fx*m]
const cases=[
  ['金田路 · 福华路',s=>s.fz>.9,6],
  ['金田路 · 福华路',s=>s.fx>.9,4.4],
  ['福华路 · 益田路',s=>s.fz<-.9,5.1],
  ['红荔路 · 皇岗路',s=>s.fz>.9,0],
]
const close=(a,b)=>assert.ok(Math.abs(a-b)<.0001,a+' / '+b)

test('每根车灯悬臂均有实杆支撑，整箱在机动车道上方且远离建筑、树冠和其他杆件',t=>{
  const grid=new CollisionGrid(),{lamps,trees}=streetFurniture()
  for(const add of [addLandmarks,addBuildings,addParks]) add(grid)
  for(const p of streetSignals) {
    assert.ok(!grid.at(p.x,p.z,.18,1.24) && !grid.at(p.x,p.z,.04,0),p.stop.name)
  }
  assert.ok(arms.length>0 && new Set(arms.map(a=>a.stop)).size===arms.length)
  assert.ok((ARM.level-ARM.height/2)*5>5.5)
  for(const {stop:s,x,z,hx,hz,reach,side,lamp} of arms) {
    assert.ok((lamp?lamps:streetSignals).some(p=>p.x===x && p.z===z))
    assert.ok(reach<=2.3 && s.distance(hx,hz)<-4)
    assert.ok(s.contains(hx,hz))
    assert.equal(streetFloorAt(hx,hz),Y.major)
    const dx=-s.fz*side,dz=s.fx*side
    close(hx,x+dx*reach)
    close(hz,z+dz*reach)
    for(const y of [ARM.level-ARM.height/2,ARM.level,ARM.bar]) {
      const tx=hx+dx*.31,tz=hz+dz*.31
      assert.equal(grid.sweep(x,z,tx,tz,.1,y,y),1,s.name)
      assert.equal(sweepAt(x+.28*dx,z+.28*dz,tx,tz,.095,y),1,s.name)
    }
    for(const tree of trees){
      if(Math.abs(tree.x-x)>4 || Math.abs(tree.z-z)>4) continue
      const t=Math.min(reach+.31,Math.max(0,dx*(tree.x-x)+dz*(tree.z-z)))
      assert.ok(Math.hypot(tree.x-x-dx*t,tree.z-z-dz*t)>.65*tree.s+.075)
    }
  }
  t.diagnostic(arms.length+' 个补灯与原地面设施共杆')
})

test('实际灯箱连接横梁，驾驶人从左到右看到红黄绿，按原相位与原灯同步',t=>{
  const {signalIM,lensIM,updateStreetSignals}=streetSignalBatch(new T.BoxGeometry(),Y.paving)
  const [box,lenses]=[signalIM.children[1],lensIM.children[1]]
  t.after(()=>{for(const m of [signalIM,lensIM]){m.dispose();m.geometry.dispose();m.material.dispose()}})
  const camera={position:{x:0,z:0},far:1500}
  const color=new T.Color(), a=new T.Matrix4(), b=new T.Matrix4()
  const expected={red:'ff3824',yellow:'ffc14e',green:'29ffd3'}
  for(const arm of arms) {
    const {stop:s,x,z,hx,hz}=arm
    camera.position={x,z}
    for(const phase of [1,24,27,28,39,41]) {
      const time=42-s.offset+phase
      updateStreetSignals(time,camera)
      const visible=arms.filter(h=>!h.lamp || Math.hypot(h.x-x,h.z-z)<=23.5)
      const i=visible.indexOf(arm)*4
      assert.equal(lenses.count,box.count)
      assert.equal(lenses.count,visible.length*4)
      box.getMatrixAt(i,a)
      close(a.elements[12],x)
      close(a.elements[14],z)
      box.getMatrixAt(i+1,a)
      box.getMatrixAt(i+2,b)
      close(b.elements[12],hx)
      close(b.elements[14],hz)
      assert.ok(a.elements[13]-a.elements[5]/2<b.elements[13]+b.elements[5]/2)
      const cue=streetColor(s,time)
      lenses.getColorAt(i+3,color)
      assert.equal(color.getHexString(),expected[cue])
      lenses.getMatrixAt(i+3,a)
      close(a.elements[8],-s.fx)
      close(a.elements[10],-s.fz)
      const lateral=(a.elements[14]-hz)*s.fx-(a.elements[12]-hx)*s.fz
      close(lateral,(cue==='red'?-1:cue==='yellow'?0:1)*ARM.pitch)
    }
  }
  updateStreetSignals(99,{position:{x:0,z:1600},far:2})
  assert.equal(box.count+lenses.count,0)
})

test('金田、益田与皇岗实车道，距停止线 31 米到停稳，横竖屏均看得到远端三色灯且不穿路牌',()=>{
  for(const [name,direction,m] of cases){
    const a=arms.find(a=>a.stop.name===name && direction(a.stop))
    assert.ok(a,name)
    const {stop:s,hx,hz}=a
    const [x,z]=lane(s,m,31),[u,v]=lane(s,m,-12)
    assert.equal(driveSweep(x/5,z/5,u/5,v/5,.22),1,name)
    for(let d=31;d>=-12;d-=.5) {
      for(const off of [-1,0,1]){
        const [px,pz]=lane(s,m+off,d)
        assert.equal(streetFloorAt(px/5,pz/5),Y.major,name+' '+d)
      }
    }
    for(const d of [31,20,12,5,2.4]) {
      const [x,z]=lane(s,m,d)
      const car={kind:'car',groundY:Y.major,x,z,yaw:Math.atan2(s.fx,s.fz),speed:0}
      const f=stepDriveFocus(createDriveFocus(),car,1/60,false,true,()=>false,()=>1)
      if(a.lamp) assert.ok(Math.hypot(a.x-f.x,a.z-f.z)<23.5)
      for(const [w,h] of [[375,812],[844,390]]) {
        const cam=new T.PerspectiveCamera(responsiveFov(55,w/h,true),w/h,.01,1000)
        cam.position.set(f.x,f.y,f.z)
        cam.lookAt(f.lookX,f.lookY,f.lookZ)
        cam.updateMatrixWorld()
        for(const lamp of [-1,0,1]){
          const front=ARM.depth/2+.006, y=Y.paving+ARM.level
          const px=hx-s.fx*front-lamp*s.fz*ARM.pitch,pz=hz-s.fz*front+lamp*s.fx*ARM.pitch
          const center=new T.Vector3(px,y,pz).project(cam)
          const top=new T.Vector3(px,y+ARM.radius,pz).project(cam)
          assert.ok(Math.abs(center.x)<.2 && Math.abs(center.y)<.75 && Math.abs(center.z)<1)
          assert.ok((top.y-center.y)*h>=2)
          assert.equal(sweepAt(f.x,f.z,px,pz,.03,f.y-Y.major,ARM.level),1,name)
        }
      }
    }
  }
})
