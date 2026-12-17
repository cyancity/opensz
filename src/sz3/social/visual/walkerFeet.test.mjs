import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {playerFloorAt,streetFloorAt} from '../../geo/streetFloor.js'
import {outfits} from '../../avatar/lookbook.js'
import {blendPose,poseNames,streetPose} from '../pose.js'
import {makeWalker} from './walker.js'

const x=-111.13
function frame(z,yaw,height,walking=false,hands){
  const look=height>180?outfits[17].id:'library'
  return Object.freeze(streetPose({
    pos:[x,z],y:playerFloorAt(x,z,yaw),yaw,appearance:{look,height},moving:walking,
  },null,hands))
}
function inspect(t,distance,height){
  const v=new Vector3(),camera=new PerspectiveCamera(72,375/812,.014,380)
  const s=frame(-81.34,-Math.PI/2,height)
  const body=makeWalker(outfits[s.look],.2)
  const group=body.root.children[0],mesh=group.children[0],p=mesh.geometry.attributes.position
  const indices=[]
  for(let i=0;i<p.count;i++)if(p.getY(i)<=4)indices.push(i)
  assert.ok(indices.length>300)
  t.after(()=>body.dispose())
  function draw(packet,dt=1/60){
    camera.position.set(packet.x,packet.y+.2,packet.z+distance/5)
    body.frame(packet,poseNames[packet.pose],dt,camera,distance)
    assert.deepEqual(group.position.toArray(),[packet.x,packet.y,packet.z])
    body.root.updateMatrixWorld(true)
  }
  function clearance(){
    const a=[Infinity,Infinity]
    for(const i of indices){
      mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld)
      const side=+(p.getX(i)>0)
      a[side]=Math.min(a[side],(v.y-streetFloorAt(v.x,v.z))*500)
    }
    return a
  }
  return {draw,clearance,group,root:body.root}
}

test('同行 6/24/54 米，路缘高低两侧、转向、插值帧和身高变化保持双脚着地',t=>{
  for(const distance of [6,24,54])for(const height of [150,180,200]){
    const {draw,clearance}=inspect(t,distance,height)
    const a=frame(-81.34,-Math.PI/2,height),b=frame(-81.335,-Math.PI/2,height)
    for(const s of [a,b,frame(-81.333,Math.PI/2,height),Object.freeze(blendPose(a,b,.5)),
      Object.freeze({...a,height:height-8}),frame(-81.03,-Math.PI/2,height)]){
      for(let i=0;i<14;i++)draw(s)
      const gap=clearance()
      assert.ok(gap.every(v=>Math.abs(v)<.2),[distance,height,s.z,gap].join(' '))
    }
  }
})

test('远端 12 Hz 快照穿过路缘，近景及降频取样下鞋底不贯入立面',t=>{
  for(const distance of [6,24,54])for(const fps of [30,60]){
    const {draw,clearance}=inspect(t,distance,200)
    let low=0
    const packet=k=>frame(-81.47+k*.015,0,200,true)
    for(let i=0;i<fps*1.5;i++){
      const phase=i*12/fps,k=Math.floor(phase)
      const s=Object.freeze(blendPose(packet(k),packet(k+1),phase-k))
      draw(s,1/fps)
      low=Math.min(low,...clearance())
    }
    assert.ok(low>-.25,[distance,fps,low].join(' '))
  }
})

test('路缘举杯沿用原手势和骨架，逐脚求解不改共享帧',t=>{
  const {root,draw,group,clearance}=inspect(t,6,180)
  const base=frame(-81.335,-Math.PI/2,180,false,{right:'tea'})
  draw(base)
  const hand=root.getObjectByName('右手'),spine=group.getObjectByName('spine')
  const kit=root.getObjectByName('随身物品')
  const start=hand.position.y
  const sip=frame(-81.335,-Math.PI/2,180,false,{right:'tea',action:'sip'})
  const original=JSON.stringify(sip)
  for(let i=0;i<17;i++)draw(sip,1/24)
  assert.ok(kit.visible&&hand.visible)
  assert.ok(hand.position.y>start+20)
  assert.ok(kit.matrixWorld.equals(spine.matrixWorld))
  assert.ok(clearance().every(v=>Math.abs(v)<.2))
  assert.equal(JSON.stringify(sip),original)
})
