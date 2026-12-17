import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {outfits} from '../avatar/lookbook.js'
import {gestureNames,poseNames,rightNames} from '../social/pose.js'
import {makeWalker} from '../social/visual/walker.js'
import {gaitState,makeRig,pose,proportions} from '../avatar/skeleton.js'
import {makeMotion,poseHeldArm,sampleAction} from './kinematics.js'

// Facing pair, 1.2 m apart. Use the receiving camera and the actual remote rig.
function view(width=375,height=812){
  const camera=new PerspectiveCamera(72,width/height,.12,380)
  camera.position.set(-3.7,1.672,4.8)
  camera.lookAt(-2.7,1.672+Math.tan(-.1624),4.8)
  camera.updateMatrixWorld()
  return camera
}

function frame(body,camera,gesture=null,dt=.05,changes={}){
  const s={scene:'roof',x:-2.5,y:0,z:4.8,yaw:-1.5824,pitch:0,height:180,
    pose:0,gesture:gestureNames.indexOf(gesture),left:0,right:rightNames.indexOf('tea'),...changes}
  body.frame(s,poseNames[s.pose],dt,camera)
  body.root.updateMatrixWorld(true)
  const handle=body.root.getObjectByName('右手')
  assert.ok(handle.visible&&handle.parent.visible)
  const wrist=body.root.getObjectByName('wrist-1')
  const grip=wrist.worldToLocal(handle.children[0].getWorldPosition(new Vector3()))
  assert.ok(grip.distanceTo(new Vector3(5.94,-9.08,.65))<1e-5)
  return handle.children[0]
}

function edges(cup,camera,width,height){
  const p=new Vector3(),vertices=cup.geometry.attributes.position
  let margin=Infinity
  for(let i=0;i<vertices.count;i++){
    p.fromBufferAttribute(vertices,i).applyMatrix4(cup.matrixWorld).project(camera)
    assert.ok(Math.abs(p.z)<1)
    margin=Math.min(margin,(1-Math.abs(p.x))*width/2,(1-Math.abs(p.y))*height/2)
  }
  return margin
}

test('天台对看，点击举杯与放杯均保留整杯和至少八厘米高差',()=>{
  const body=makeWalker(outfits[0],1)
  try{
    for(const [w,h] of [[375,812],[844,390],[1180,690]]){
      const camera=view(w,h)
      frame(body,camera,'sip')
      const raised=frame(body,camera,'sip',.3)
      const high=raised.getWorldPosition(new Vector3()).y
      const top=edges(raised,camera,w,h)
      const rest=frame(body,camera,null,1.5)
      const low=rest.getWorldPosition(new Vector3()).y
      const bottom=edges(rest,camera,w,h)
      assert.ok(high-low>=.08)
      assert.ok(top>=8&&bottom>=8,[w,top,bottom].join(' '))
    }
  }finally{body.dispose()}
})

test('天台竖屏只收拢近距对视的站立持杯手，切换场景和动作不残留',()=>{
  const body=makeWalker(outfits[0],1),camera=view()
  try{
    for(const right of ['tea','lemon','coffee']){
      const cup=frame(body,camera,null,.05,{right:rightNames.indexOf(right)})
      assert.ok(edges(cup,camera,375,812)>=8)
    }
    for(const [gesture,changes] of [
      [null,{scene:'street'}],[null,{x:-1.4}],[null,{yaw:0}],
      [null,{pose:poseNames.indexOf('walk')}],[null,{pose:poseNames.indexOf('sit')}],
      ['wave',{}],['receive',{}],['shake',{}],
    ]){
      const cup=frame(body,camera,gesture,.05,changes)
      assert.equal(cup.parent.position.x,-34)
    }
    const wide=frame(body,view(844,390))
    assert.equal(wide.parent.position.x,-34)
  }finally{body.dispose()}
})

test('收臂到举杯全程保持手腕握点、腕角及袖口与胸廓间距',()=>{
  const m=makeMotion(),v=new Vector3(),e=new Vector3(),w=new Vector3()
  for(const gender of ['male','female'])for(const build of ['slim','normal','athletic']){
    const size=proportions({gender,build}),rig=makeRig(size),gait=gaitState()
    const {spine}=rig.joints,{elbow,wrist}=rig.legs[0]
    for(const item of ['tea','coffee'])for(const tuck of [0,.25,.5,.75,1]){
      const hands={item,action:'sip',start:0,duration:100}
      for(let t=0;t<=100;t+=2){
        pose(rig,gait,1/60)
        sampleAction(m,hands,t,tuck)
        poseHeldArm(m,{rig,gait})
        e.copy(spine.worldToLocal(elbow.getWorldPosition(v)))
        w.copy(spine.worldToLocal(wrist.getWorldPosition(v)))
        const label=[gender,build,item,tuck,t].join(' ')
        assert.ok(v.copy(m.point).add(m.offset).distanceTo(w)<1e-5,label)
        assert.ok(Math.abs(wrist.quaternion.w)>Math.cos(78*Math.PI/360),label+' wrist')
        for(let i=0;i<=8;i++){
          v.copy(e).lerp(w,i/8)
          if(v.y>-15&&v.y<38)assert.ok(Math.hypot(v.x/(21*size.chest+6),v.z/(14.4*size.depth+6))>.985,label+' chest '+v.toArray())
        }
      }
    }
  }
})
