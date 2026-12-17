import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { crossingFaces, crossingPosts, WALK_HEAD } from './crossingHeads.js'
import { signalHeads } from './signalHeads.js'
import { batch } from './streetKit.js'
import { crossingCue } from './trafficSignals.js'
import { solidAt, sweepAt } from '../collision/world.js'
import { streetFloorAt } from '../geo/streetFloor.js'
import { turnAt, roadZ, EDGE } from './axis.js'
import { crossings, medianZ, HALF } from '../geo/CoreStreets/layout.js'
import { responsiveFov } from '../touch/fov.js'

function fixture(t){
  const group=new T.Group()
  const box=batch(group,new T.BoxGeometry(),new T.MeshBasicMaterial())
  const post=batch(group,new T.CylinderGeometry(1,1,1,8),new T.MeshBasicMaterial())
  const update=signalHeads(group,box,post,()=>{})
  const boxes=box.flush(),poles=post.flush()
  const core=group.children.find(o=>o.isGroup)
  const main=group.children.find(o=>o.geometry?.type==='CircleGeometry')
  const [supports,secondary]=core.children
  t.after(()=>group.traverse(o=>{o.geometry?.dispose();o.material?.dispose();o.dispose?.()}))
  return {group,boxes,poles,core,supports,main,secondary,update}
}

function matrix(mesh,index) {
  const m=new T.Matrix4()
  mesh.getMatrixAt(index,m)
  return m
}

test('两条干道 18 条主横道各有向对岸的双灯，补杆落在步道且不截断过街路线',()=>{
  assert.equal(crossingFaces.size,18)
  assert.equal(crossingPosts.length,22)
  const keys=new Set()
  for(const [pole,{walk,ends}] of crossingFaces){
    assert.ok(ends[0] && ends[1],pole.stop.name)
    assert.equal(ends[0].edge.d,-ends[1].edge.d)
    const core=crossings.includes(walk)
    keys.add(walk)
    for(const i of [0,1]){
      const {x,z,yaw,base,edge}=ends[i], other=ends[1-i].edge
      assert.ok(solidAt(x,z,.002),pole.stop.name)
      assert.equal(edge.x,core?walk.atOffset(HALF*edge.d)/5:walk)
      const lateral=Math.abs(x-edge.x)
      if(core){
        assert.ok(lateral>.51 && lateral<.6)
        assert.ok(Math.abs(z*5-medianZ(x*5))>HALF+.5)
      }else{
        assert.ok(lateral>.34 && lateral<.41)
        const setback=(z-roadZ(x,edge.d))*edge.d-EDGE
        assert.ok(setback>.1 && (setback<.75 || setback>1.28),'避开通行线和盲道')
        const along=u=>roadZ(u,edge.d)+edge.d*2.51
        assert.equal(sweepAt(x-.23,along(x-.23),x+.23,along(x+.23),.085),1)
        assert.ok(!turnAt(x,z,.065))
      }
      if(base!=null) assert.equal(streetFloorAt(x,z),base)
      assert.ok((WALK_HEAD.y-WALK_HEAD.height/2-streetFloorAt(x,z))*5>=2)
      const margin=Math.min(WALK_HEAD.width/2,(WALK_HEAD.height-WALK_HEAD.gap)/2)
      assert.ok(margin>WALK_HEAD.radius+.048,'灯芯边缘预留遮光板，降低细边描线吞色')
      const ox=other.x,oz=other.z+other.d*.35
      assert.equal(sweepAt(ox,oz,edge.x,edge.z,.1),1,pole.stop.name+' 步行中线')
      const dx=ox-x,dz=oz-z,dist=Math.hypot(dx,dz)
      const dot=(dx*Math.sin(yaw)+dz*Math.cos(yaw))/dist
      assert.ok(dot>.999,pole.stop.name+' 灯面朝对岸起步点')
      const front=WALK_HEAD.depth/2+.003
      const visible=sweepAt(ox,oz,x+Math.sin(yaw)*front,z+Math.cos(yaw)*front,.002,.32,
        WALK_HEAD.y-streetFloorAt(x,z))
      assert.equal(visible,1,pole.stop.name+' 视线不能被支架遮挡')
      // 取手机第一人称的默认视角，沿横道看，不强行瞄准灯面。
      for(const [w,h] of [[812,375],[375,812]]){
        const cam=new T.PerspectiveCamera(responsiveFov(72,w/h,true),w/h,.01,1200)
        const eye=streetFloorAt(ox,oz)+.32
        cam.position.set(ox,eye,oz)
        cam.lookAt(edge.x,eye,edge.z)
        cam.updateMatrixWorld()
        const points=[-1,1].map(k=>{
          const r=k*WALK_HEAD.radius
          return new T.Vector3(x+Math.sin(yaw)*front+Math.cos(yaw)*r,WALK_HEAD.y,
            z+Math.cos(yaw)*front-Math.sin(yaw)*r).project(cam)
        })
        for(const p of points) assert.ok(Math.abs(p.x)<.9 && Math.abs(p.y)<.9 && Math.abs(p.z)<1)
        assert.ok(Math.abs(points[0].x-points[1].x)*w/2>=2,pole.stop.name+' 对岸灯芯至少两个像素')
      }
    }
  }
  assert.equal(keys.size,18)
  for(const c of crossings) assert.ok(keys.has(c),String(c.way))
})

test('逐一读取 36 个实际灯面，两端与起步判断同相，街区重新进入视距也立即同步',t=>{
  const {main,secondary,core,update}=fixture(t)
  const color=new T.Color()
  const read=(mesh,i)=>{mesh.getColorAt(i,color);return color.getHexString()}
  const found=new Set()
  for(const [p,{walk,ends}] of crossingFaces) {
    const isCore=crossings.includes(walk)
    const road={id:isCore?'fuhua':'shennan'}
    const mesh=isCore?secondary:main
    for(const i of [0,1]) {
      const {x,z,yaw}=ends[i]
      const front=WALK_HEAD.depth/2+.003
      const target=new T.Vector3(x+Math.sin(yaw)*front,WALK_HEAD.y+WALK_HEAD.gap/2,z+Math.cos(yaw)*front)
      let index=-1
      for(let j=0;j<mesh.count;j++) {
        const m=matrix(mesh,j)
        if(new T.Vector3().setFromMatrixPosition(m).distanceTo(target)>.0001) continue
        assert.ok(Math.abs(m.elements[8]-Math.sin(yaw))<1e-5 && Math.abs(m.elements[10]-Math.cos(yaw))<1e-5)
        assert.ok(Math.abs(Math.hypot(m.elements[0],m.elements[2])-WALK_HEAD.radius)<1e-5)
        assert.equal(index,-1,'同一位置不能重复放灯')
        index=j
      }
      assert.ok(index>=0)
      found.add(road.id+'/'+index)
      const {edge}=ends[1-i],cam={position:{x:edge.x,z:edge.z+edge.d*.35}}
      for(const phase of [0,23.999,24,27,27.999,28,p.period-2.001,p.period-2,p.period-.001]){
        const time=p.period-p.stop.offset+phase
        if(isCore && phase===28) {
          update(time,{position:{x:260,z:30}})
          assert.equal(core.visible,false)
        }
        update(time,cam)
        if(isCore) assert.ok(core.visible)
        const cue=crossingCue(road,walk,cam.position.x,cam.position.z,time)
        assert.equal(cue.side,edge.d)
        assert.equal(cue.green,phase>=28 && phase<p.period-2)
        assert.equal(read(mesh,index),cue.green?'16232e':'ff3824')
        assert.equal(read(mesh,index+1),cue.green?'29ffd3':'16232e')
      }
    }
  }
  assert.equal(found.size,36)
})

test('双向灯沿用 5 个实例批次，灯相不变时不重传颜色',t=>{
  const {group,main,secondary,update,boxes,poles,supports}=fixture(t)
  let draws=0
  group.traverse(o=>{if(o.isMesh) draws++})
  assert.equal(draws,5)
  assert.deepEqual([main.count,secondary.count],[134,22])
  assert.equal(poles.count,56)
  assert.equal(boxes.count,14*2+12+28*2) // 大道横臂、主灯、支路灯和两端行人灯及背板
  assert.equal(supports.count,2+8*4)
  const cam={position:{x:0,z:-40}}
  update(1.25,cam)
  const versions=[main.instanceColor.version,secondary.instanceColor.version]
  update(1.3,cam)
  assert.deepEqual([main.instanceColor.version,secondary.instanceColor.version],versions)
})
