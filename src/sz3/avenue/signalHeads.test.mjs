import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { signalHeads } from './signalHeads.js'
import { batch } from './streetKit.js'
import { avenuePoles, corePoles } from './trafficSignals.js'
import { avenueHeight, roadZ, EDGE } from './axis.js'
import { signalPoles, medianZ, HALF } from '../geo/CoreStreets/layout.js'
import { solidAt } from '../collision/world.js'
import { streetCrossings, streetSignals } from './signalLayout.js'
import { streetSignalBatch } from './streetSignalBatch.js'

test('专用信号灯与原碰撞柱逐一重合，通用静态灯不重复覆盖专用节点',()=>{
  assert.equal(avenuePoles.length,14)
  assert.equal(corePoles.length,4)
  for(const {x,z,stop,period} of [...avenuePoles,...corePoles]) {
    assert.ok(solidAt(x,z,.01),stop.name)
    for(const p of streetSignals) {
      const s=streetCrossings[p.index]
      const inside=({x,z})=>Math.abs(x-stop.x)<stop.half && (period===42
        ? z>roadZ(x,-1)-EDGE-2 && z<roadZ(x,1)+EDGE+2
        : Math.abs(z*5-medianZ(x*5))<=HALF)
      assert.ok(!inside(s) && !inside(p),stop.name+' '+s.nameA+'/'+s.nameB)
    }
  }
  for(const {x,z} of corePoles) assert.ok(signalPoles.some(p=>p.x/5===x && p.z/5===z))
})

test('金田路及深南大道各方向的横梁同时咬合立杆和灯箱顶沿，伸过远端',()=>{
  const group=new T.Group(),frames=[],posts=[]
  signalHeads(group,(...p)=>frames.push(p),(...p)=>posts.push(p),()=>{})
  for(const {x,z,dir,stop} of avenuePoles){
    const center=z-dir*1.77
    const [,,py,,,ph]=posts.find(p=>p[1]===x&&p[3]===z&&p[5]>1)
    const [,,hy,,,hh]=frames.find(p=>p[1]===x&&p[3]===center)
    const [,,y,m,,h,d]=frames.find(p=>p[1]===x&&p[6]>2)
    assert.ok(y-h/2<hy+hh/2 && y>hy+hh/2,stop.name)
    assert.ok(py+ph/2>y && Math.abs(m-z)<d/2,stop.name)
    assert.ok(Math.abs(m-center)+.59/2<d/2,stop.name)
  }
  group.traverse(o=>{o.geometry?.dispose();o.material?.dispose();o.dispose?.()})
})

test('实例化灯片均紧贴灯箱且单面可见，支架接地，黄红切换和远近切换同步',()=>{
  const group=new T.Group(), camera={position:{x:0,z:-40}}
  const frame=batch(group,new T.BoxGeometry(),new T.MeshBasicMaterial())
  const post=batch(group,new T.CylinderGeometry(),new T.MeshBasicMaterial())
  const update=signalHeads(group,frame,post,()=>{})
  const boxes=frame.flush(), poles=post.flush()
  const main=group.children.find(o=>o.geometry?.type==='CircleGeometry')
  const core=group.children.find(o=>o.isGroup)
  const [coreBoxes,secondary]=core.children
  const a=new T.Matrix4(), b=new T.Matrix4(), pos=new T.Vector3()
  for(const [i,p] of avenuePoles.entries()) {
    poles.getMatrixAt(i*2,a)
    pos.setFromMatrixPosition(a)
    assert.ok(Math.hypot(pos.x-p.x,pos.z-p.z)<.0001)
    assert.ok(pos.y-a.elements[5]/2<=avenueHeight(p.x,p.z))
  }
  for(const [lights,support] of [[main,boxes],[secondary,coreBoxes]]) {
    assert.equal(lights.material.side,T.FrontSide)
    for(let i=0;i<lights.count;i++) {
      lights.getMatrixAt(i,a)
      let attached=false
      for(let j=0;j<support.count;j++) {
        support.getMatrixAt(j,b)
        pos.setFromMatrixPosition(a).applyMatrix4(b.invert())
        if(Math.abs(pos.x)<.5 && Math.abs(pos.y)<.5 && pos.z>.5 && pos.z<.54) attached=true
      }
      assert.ok(attached,'lens '+i)
    }
  }
  const color=new T.Color()
  const lit=(mesh,index)=>{mesh.getColorAt(index,color);return color.getHexString()}
  for(const [i,p] of avenuePoles.entries()) {
    const base=avenuePoles.slice(0,i).reduce((n,p)=>n+(p.arm?8:5),0)
    for(const [phase,k,value] of [[23.999,2,'29ffd3'],[24,1,'ffc14e'],[27,0,'ff3824']]) {
      update(42-p.stop.offset+phase,camera)
      assert.equal(lit(main,base+k),value)
    }
  }
  camera.position.x=230
  update(24,camera)
  assert.equal(core.visible,false)
  camera.position.x=0
  update(24,camera)
  assert.equal(core.visible,true)
  assert.equal(lit(secondary,4),'29ffd3')
  group.traverse(o=>{o.geometry?.dispose();o.material?.dispose();o.dispose?.()})
})

test('通用灯批次中每根杆都有独立相位，行人与机动车互斥，视距切换不留下光片',()=>{
  const {signalIM,lensIM,updateStreetSignals}=streetSignalBatch(new T.BoxGeometry(),.06)
  const camera={position:{x:0,z:0},far:2000},c=new T.Color(),a=new T.Matrix4(),b=new T.Matrix4()
  const all=streetSignals.map(()=>new Set())
  for(let t=0;t<42;t++) {
    updateStreetSignals(t,camera)
    assert.equal(signalIM.count,all.length)
    assert.equal(lensIM.count,2*signalIM.count)
    for(let i=0;i<signalIM.count;i++) {
      lensIM.getColorAt(i*2,c)
      const cue=c.getHexString()
      all[i].add(cue)
      lensIM.getColorAt(i*2+1,c)
      if(cue!=='ff3824') assert.equal(c.getHexString(),'ff3824')
    }
  }
  for(const set of all) assert.equal(set.size,3)
  for(const p of streetSignals) {
    camera.position=p
    camera.far=5
    updateStreetSignals(42,camera)
    assert.ok(signalIM.count>0)
    assert.equal(lensIM.count,2*signalIM.count)
    for(let i=0;i<signalIM.count;i++) {
      signalIM.getMatrixAt(i,a)
      for(let k=0;k<2;k++) {
        lensIM.getMatrixAt(2*i+k,b)
        assert.ok(Math.hypot(a.elements[12]-b.elements[12],a.elements[14]-b.elements[14])<.12)
      }
    }
  }
  for(const m of [signalIM,lensIM]) {m.dispose();m.material.dispose();m.geometry.dispose()}
})
