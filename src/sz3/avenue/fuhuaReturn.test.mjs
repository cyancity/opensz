import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Frustum,Matrix4,Sphere,Vector3} from 'three'
import {createFuhuaFlow} from './fuhuaQueue.js'
import {advanceTraffic,createContacts} from './mobileCollision.js'
import {QUEUE_GAP,trafficPose} from './trafficFlow.js'
import {quality} from '../../perf/settings.js'
import {stopLine} from './signalTiming.js'

function setTier(t,traffic=3,distance=traffic){
  const before={traffic:quality.traffic,distance:quality.distance}
  t.after(()=>Object.assign(quality,before))
  Object.assign(quality,{traffic,distance})
}

function scene(x,d) {
  const f=createFuhuaFlow(),contact=createContacts()
  const camera=new PerspectiveCamera(86,844/390,.01,1000)
  const z=(f.road.laneAt(x*.2,1,0).z+f.road.laneAt(x*.2,-1,0).z)/2
  camera.position.set(x*.2,1,z)
  const look=dir=>camera.lookAt(camera.position.x+dir,1,z)
  look(d)
  const last=f.lanes.map(r=>r.cars.map(c=>trafficPose(c,r.dir,0,{})))
  const frustum=new Frustum(),m=new Matrix4()
  const sphere=new Sphere(new Vector3(),1)
  let time=0
  const normal=[0,0],remote=[0,0],passed=[0,0],lastReturn=[-10,-10]
  function tick(dt=.1,parked=[]){
    time+=dt
    f.observe(camera,time)
    advanceTraffic(f,contact,time,dt,null,null,parked,()=>assert.fail())
    frustum.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    const range=Math.min([27,39,58,80][quality.traffic],[32,46,65,80][quality.distance])
    for(const [j,row] of f.lanes.entries()){
      const {cars,dir}=row
      for(let k=0;k<cars.length;k++){
        const c=cars[k],lead=cars[(k+1)%cars.length]
        const prev=last[j][k]
        const gap=((lead.x-c.x)*dir+f.span)%f.span-c.half-lead.half
        assert.ok(gap>=QUEUE_GAP-1e-6)
        assert.ok(c.x>=f.road.west && c.x<=f.road.east)
        if(Math.abs(c.x-prev.x)>1) {
          const p=trafficPose(c,dir,0,{})
          for(const a of [prev,p]){
            const distance=Math.hypot(a.x-camera.position.x,a.z-camera.position.z)
            sphere.center.set(a.x,.3,a.z)
            assert.ok(distance>25 && (distance>range || !frustum.intersectsSphere(sphere)))
          }
          if(Math.abs(c.x-c.frameX)>1)normal[j]++
          else{
            assert.ok(Math.abs(row.gate.exit.x-prev.x)<2.4)
            assert.ok(time-lastReturn[j]>=2.799)
            for(const b of parked)assert.ok(Math.abs(p.x-b.x/5)>14)
            for(const s of f.road.stops)assert.ok(Math.abs(c.x-s.x)>s.half+15)
            remote[j]++
            lastReturn[j]=time
          }
        }else{
          assert.ok((c.x-prev.x)*dir>=-1e-6)
          for(const s of f.road.stops) {
            const before=(stopLine(s,dir)-prev.x)*dir-c.half
            const after=(stopLine(s,dir)-c.x)*dir-c.half
            if(before>=0 && after<0){
              assert.equal(f.signalAt(s,time+dt*after/(before-after)),'green')
              passed[j]++
            }
          }
        }
        trafficPose(c,dir,0,prev)
      }
    }
  }
  return {f,camera,look,tick,normal,remote,passed}
}

test('福华路固定五分钟，单向后备入流不挤占路口，另一方向不从镜头中消失',t=>{
  setTier(t)
  for(const [x,dir,k] of [[341,1,0],[-695,-1,1]]){
    const {tick,normal,remote,passed}=scene(x,dir)
    for(let n=0;n<2500;n++)tick(n%5===0?.32:.07)
    assert.deepEqual(normal,[0,0])
    assert.equal(remote[1-k],0)
    assert.ok(remote[k]>25 && passed[k]>25)
  }
})

test('一端从远处可见，另端插入受阻时逐个跳过，清场后继续放行',t=>{
  setTier(t)
  const {f,tick,remote}=scene(341,1)
  const row=f.lanes[0]
  const cars=row.gate.sites.map(p=>({kind:'car',x:p.x*5,z:p.z*5,yaw:p.yaw,vx:0,vz:0}))
  for(let n=0;n<1400;n++)tick(.1,cars)
  assert.equal(remote[0],0)
  for(let n=0;n<1400;n++)tick(.1,cars.slice(-1))
  assert.ok(remote[0]>5)
})

test('实际画质取交通和视距较小项，超出渲染半径时两向均可正常回卷',t=>{
  setTier(t)
  for(const [traffic,distance,x] of [[3,3,276],[1,3,420],[3,1,420],[0,3,525],[3,2,347]]){
    Object.assign(quality,{traffic,distance})
    const {tick,normal,remote}=scene(x,1)
    for(let n=0;n<900;n++)tick(.2)
    assert.ok(normal.every(n=>n>8),[traffic,distance,x,normal].join(' '))
    assert.deepEqual(remote,[0,0])
  }
})

test('靠近接缝背对车道，反复立即回头与切换画质，近处不发生首尾跳变',t=>{
  setTier(t)
  const {tick,normal,remote,look}=scene(614,-1)
  for(let n=1;n<=1500;n++){
    if(n%7===0)look(n%2?1:-1)
    if(n%53===0)quality.traffic=n%4
    tick(.2)
  }
  assert.deepEqual(normal,[0,0])
  assert.ok(remote[0]>15 && remote[1]===0)
})
