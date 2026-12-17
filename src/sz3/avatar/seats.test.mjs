import {test,afterEach} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {SHELTERS,roadZ,slopeAt} from '../avenue/axis.js'
import {seating,endSeat,urban} from '../avenue/boulevardDetails.js'
import {addShelter} from '../avenue/boulevardFurniture.js'
import {jump,motion,resetMotion} from '../contact.js'
import {advanceWalker,radius} from '../collision/move.js'
import {solidAt,supportAt,sweepAt} from '../collision/world.js'
import {playerFloorAt} from '../geo/streetFloor.js'
import {benches,endSeats,seatNear} from './seats.js'
import {gesturePose,startGesture,tickGesture,stopGesture} from './gestures.js'
import {createGestureRig} from './gestureRig.js'
import {makeAvatar} from './character.js'
import {avatarScale} from './appearance.js'

afterEach(resetMotion)
const near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,`${a} vs ${b}`)
const at=({x,z,yaw},u,v)=>[x+u*Math.cos(yaw)+v*Math.sin(yaw),z-u*Math.sin(yaw)+v*Math.cos(yaw)]
const local=(b,s)=>[(s.x-b.x)*Math.cos(b.yaw)-(s.z-b.z)*Math.sin(b.yaw),
  (s.x-b.x)*Math.sin(b.yaw)+(s.z-b.z)*Math.cos(b.yaw)]

test('The centre slat and end blocks in every rendered shelter have matching, accessible seat anchors',()=>{
  let slats=0,ends=0
  for(const [sx,name] of SHELTERS)for(const d of [-1,1]){
    const x=sx+d*2,z=roadZ(x,d)+3.08*d,yaw=-Math.atan(slopeAt(x,d))
    const noop=()=>{}
    const box=(_color,px,y,pz,w,h,b,a)=>{
      if(h!==seating.thickness||!(w===seating.width||w===endSeat.width))return
      const end=w===endSeat.width
      // Three slats form a bench. Only the middle slat contains the anchor.
      const offset=(px-x)*Math.sin(yaw)+(pz-z)*Math.cos(yaw)
      if(!end&&Math.abs(offset-seating.offset*d)>1e-7)return
      if(end)ends++;else slats++
      const board=(end?endSeats:benches).find(q=>Math.hypot(q.x-px,q.z-pz)<1e-6)
      assert.ok(board,name+' '+d+' '+px)
      near(board.floor+board.height,y+h/2)
      near(board.yaw,a+(d>0?Math.PI:0))
      near(board.width,w)
      if(end)near(board.depth,b)
      const edge=board.depth/2
      for(const u of [0,-w*.5+.08,w*.5-.08]){
        for(const v of [0,edge-.021,edge+.04,edge+.08,edge+.18]){
          const p=at(board,u,v),standing=v<=edge+radius
          const height=standing?board.height:0
          near(supportAt(...p,radius),height)
          assert.ok(!solidAt(...p,radius,height),name+' '+d+' '+p)
          const seat=seatNear(...p,solidAt)
          assert.ok(seat,name+' '+d+' '+p)
          assert.equal(seat.kind,board.kind)
          const [lateral,front]=local(board,seat)
          near(lateral,u)
          near(front,edge-seating.depth*.5)
          near(playerFloorAt(seat.x,seat.z,seat.yaw),seat.floor)
          near(supportAt(seat.x,seat.z,.001),seat.height)
          assert.ok(!solidAt(...at(seat,0,.118),radius))
        }
      }
      assert.equal(seatNear(...at(board,0,-edge-.09),solidAt),null)
    }
    addShelter({box,frame:noop,light:noop,clear:noop,sign:noop},name,x,z,yaw,d)
    const origin={x,z,yaw}
    for(const row of [-.29,-.24,-.21])
      near(sweepAt(...at(origin,-1.8,row*d),...at(origin,1.8,row*d),radius),1)
  }
  assert.equal(slats,benches.length)
  assert.equal(ends,endSeats.length)
  assert.equal(slats,SHELTERS.length*6)
  assert.equal(ends,[-1,1].reduce((n,d)=>n+2*SHELTERS.filter(([sx])=>urban(sx+d*2)).length,0))
})
test('End sits leave the lower legs outside the platform face and toes on pavement at varied heights',t=>{
  const board=endSeats.find(b=>b.name==='市民广场')
  const seat=seatNear(board.x,board.z,solidAt)
  const [,front]=local(board,seat)
  const edge=board.depth*.5-front
  const layer=createGestureRig(),v=new Vector3()
  t.after(()=>layer.dispose())
  for(const appearance of [{height:150,gender:'female'},{height:180},{height:200}]){
    const actor=makeAvatar(appearance),scale=avatarScale(appearance)
    t.after(()=>actor.dispose())
    const g={...gesturePose,id:'sit',seat,weight:1}
    actor.pose(1/60,0,false)
    layer.apply(actor,g,scale)
    const mesh=actor.mesh,pos=mesh.geometry.attributes.position
    mesh.updateMatrixWorld(true)
    let ground=Infinity,cushion=Infinity
    for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i)
      mesh.applyBoneTransform(i,v)
      v.multiplyScalar(scale)
      ground=Math.min(ground,v.y)
      if(v.z<edge&&v.z>edge-board.depth&&Math.abs(v.x)<board.width*.5)
        cushion=Math.min(cushion,v.y)
    }
    near(ground,0,.0013)
    near(cushion,board.height,.0013)
  }
})
for(const [name,kind,x,z,yaw] of [
  ['市民广场','end',43.23348,-194.55650,2.520954],
  ['福田站','bench',-96.99396,-195.91975,-.007102],
]){
  test(name+' · jump, sit on the supported surface, stand at the same point and walk down',()=>{
    for(const fps of [10,30,60,120]){
      resetMotion()
      const dt=1/fps,pos=[x,z]
      jump(2.2*Math.sin(yaw),2.2*Math.cos(yaw))
      for(let f=0;f<fps*1.4;f++)advanceWalker(pos,0,0,dt)
      assert.ok(!motion.air)
      const seat=seatNear(...pos,solidAt),g={...gesturePose},landed=[...pos]
      assert.equal(seat?.kind,kind)
      assert.equal(seat.name,name)
      near(motion.height,seat.height)
      near(playerFloorAt(...pos,yaw),seat.floor)
      assert.ok(startGesture('sit',{seat},g))
      for(let f=0;f<fps*.6;f++){
        advanceWalker(pos,0,0,dt)
        tickGesture(dt,{},g)
        assert.ok(!solidAt(...pos,radius,motion.height))
        near(motion.height,seat.height)
      }
      near(g.weight,1)
      stopGesture(g)
      advanceWalker(pos,0,0,dt)
      assert.deepEqual(pos,landed)
      assert.ok(!solidAt(...pos,radius,motion.height))
      near(supportAt(...pos,radius),seat.height)
      for(let f=0;f<fps;f++)advanceWalker(pos,dt*Math.sin(seat.yaw),dt*Math.cos(seat.yaw),dt)
      near(motion.height,0)
      assert.ok(!motion.air&&!solidAt(...pos,radius))
    }
  })
}
