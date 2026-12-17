import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,PerspectiveCamera} from 'three'
import {createConvoy} from './convoy.js'
import {REACH} from './convoyWire.js'
import {createFlow,trafficPose} from '../../avenue/trafficFlow.js'
import {signalAt,STOPS} from '../../avenue/axis.js'
import {roadView} from '../../avenue/trafficView.js'
import {createFleetRenderer} from '../../avenue/fleetRenderer.js'

// Exercise the actual CPU instance matrices. Only atlas painting needs a stub.
function deck(flow){
  const saved=globalThis.document
  const ctx=new Proxy({},{
    get(_,key){return key==='createLinearGradient'?()=>({addColorStop(){}}):()=>{}},
  })
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  try{return createFleetRenderer(flow,{value:0})}
  finally{if(saved)globalThis.document=saved;else delete globalThis.document}
}
function positions(deck,camera){
  deck.draw(camera)
  const m=new Matrix4(),list=[]
  for(const mesh of deck.group.children){
    if(!mesh.name.includes(' · '))continue
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,m)
      list.push({x:m.elements[12],z:m.elements[14]})
    }
  }
  return list
}

function fixture(dir) {
  const lanes=createFlow(STOPS,signalAt).lanes.filter(l=>l.dir===dir)
  const outer=lanes[3],adjacent=lanes[2]
  const x=-165
  const bus={...outer.cars.find(c=>c.kind==='bus'),x,v:0}
  const near={...outer.cars.find(c=>c.kind!=='bus'),x:x+dir*1.25}
  const far={...near,x:x+dir*4.5}
  const side={...near}
  const guest=[
    {...outer,cars:[{...bus,x:x-dir*35},near,far]},
    {...adjacent,cars:[side]},
  ]
  const tx=createConvoy(()=>[{...outer,cars:[bus]}]),rx=createConvoy(()=>guest,roadView)
  const point=trafficPose(bus,dir,3,{})
  const frame={id:2,born:1797500000000,nonce:3,seq:2,ms:167,x:x-dir*17.8,z:point.z}
  const packet=()=>tx.capture([1,3,frame.id,frame.born,frame.nonce,frame.seq,frame.ms,1,frame.x,.1,frame.z],31)
  const camera=new PerspectiveCamera(65,16/9,.01,500)
  camera.position.set(frame.x,1,frame.z)
  camera.lookAt(point.x,.3,point.z)
  return {guest,rx,packet,frame,camera,near,far,side,point,bus}
}

test('passenger traffic seam hides the crossing body, keeps the bus and the adjacent and distant cars',()=>{
  for(const d of [-1,1]){
    const {guest,rx,packet,frame,camera,near,far,side,point}=fixture(d)
    const render=deck({lanes:guest})
    const overlap=trafficPose(near,d,3,{}),adjacent=trafficPose(side,d,2,{}),distant=trafficPose(far,d,3,{})
    assert.ok(Math.hypot(overlap.x-frame.x,overlap.z-frame.z)>REACH)
    const saved=roadView.current
    try{
      for(const row of guest)row.cars.forEach(Object.freeze)
      const has=(list,p)=>list.some(a=>Math.hypot(a.x-p.x,a.z-p.z)<.003)
      const before=positions(render,camera)
      assert.equal(before.length,3)
      assert.ok(has(before,overlap))
      assert.ok(rx.receive(packet(),frame))
      rx.advance(frame)
      const shared=positions(render,camera)
      assert.equal(shared.length,3)
      assert.ok(has(shared,point)&&has(shared,adjacent)&&has(shared,distant))
      assert.ok(!has(shared,overlap))
      rx.advance({...frame,ms:frame.ms+351})
      assert.deepEqual(positions(render,camera),before)
      rx.clear()
      assert.deepEqual(positions(render,camera),before)
    }finally{
      rx.clear();roadView.current=saved;render.dispose()
    }
  }
})

test('edge coverage uses displayed positions and steering, not the original lane or an old packet',()=>{
  const {rx,packet,frame,bus,near}=fixture(1)
  const saved=roadView.current
  try{
    const a=trafficPose(near,1,3,{}),b=trafficPose(near,1,2,{})
    assert.ok(rx.receive(packet(),frame))
    rx.advance(frame)
    const check=rx.read().occupied
    const hits=p=>check(near,p.x,p.z,p.yaw)
    assert.ok(hits(a)&&!hits(b))
    bus.shift=-.72;bus.turn=.06
    frame.seq+=2;frame.ms+=167
    assert.ok(rx.receive(packet(),frame))
    rx.advance(frame)
    assert.ok(!hits(a)&&hits(b))
    bus.x=frame.x
    frame.seq+=2;frame.ms+=167
    assert.ok(rx.receive(packet(),frame))
    rx.advance(frame)
    assert.equal(rx.read().edge2,0)
    assert.ok(!hits(a)&&!hits(b))
    rx.clear()
    assert.ok(!hits(b))
  }finally{rx.clear();roadView.current=saved}
})
