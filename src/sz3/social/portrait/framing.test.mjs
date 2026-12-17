import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {framePairSelfie} from './framing.js'

const person=(x,z,height=.35,width=.13,y=0)=>Object.freeze({x,y,z,height,width})
const cameraAt=(aspect=1,fov=48,zoom=1)=>{
  const camera=new PerspectiveCamera(fov,aspect,.045,480)
  camera.zoom=zoom
  camera.updateProjectionMatrix()
  return camera
}
const street={
  self:person(-91.55,-195.51,.36,.14),
  partner:person(-91.67,-195.35,.33,.13),
  yaw:Math.PI/2,
}

// Independently project circular sections at the shoes, upper arms, eyes
// and crown using a real camera, including near and far clipping.
function projectPair(options,shot=framePairSelfie(options)){
  const {camera,self,partner}=options
  assert.equal(shot.status,'full',JSON.stringify(shot))
  assert.ok(shot.ok&&shot.selfVisible&&shot.partnerVisible)
  const view=camera.clone()
  view.position.copy(shot.position)
  view.lookAt(shot.target.x,shot.target.y,shot.target.z)
  view.updateProjectionMatrix()
  view.updateMatrixWorld()
  const v=new Vector3()
  let left=1,right=0,bottom=1,top=0
  for(const p of [self,partner]){
    for(const height of [0,.68,.91,1]){
      for(let i=0;i<64;i++){
        const theta=i*Math.PI/32
        v.set(p.x+Math.cos(theta)*p.width/2,p.y+p.height*height,p.z+Math.sin(theta)*p.width/2)
        v.project(view)
        assert.ok(v.z>-1&&v.z<1)
        left=Math.min(left,(1+v.x)/2)
        right=Math.max(right,(1+v.x)/2)
        bottom=Math.min(bottom,(1+v.y)/2)
        top=Math.max(top,(1+v.y)/2)
      }
    }
  }
  const note=JSON.stringify({left,right,bottom,top,shot})
  assert.ok(left>=.06&&right<=.94,note)
  assert.ok(bottom>=.04&&top<=.96,note)
  assert.ok(Math.abs(left+right-1)<.003&&Math.abs(bottom+top-1)<.003,note)
  return {width:right-left,height:top-bottom,shot}
}

test('street pair at the three capture sizes and extreme mobile aspects',()=>{
  for(const [w,h,fov] of [[944,552,48],[759,351,54],[337,730,71],[1,5,71],[5,1,54]]){
    const {width,height,shot}=projectPair({...street,camera:cameraAt(w/h,fov)})
    assert.ok(width>.878||height>.918,'fit tightly on at least one axis')
    assert.equal(shot.yaw,street.yaw)
  }
})

test('unequal bodies, steps, side by side, staggered and tandem starts',()=>{
  const self=person(.04,.02,.43,.155,.028)
  for(const [x,z] of [[.36,.02],[-.45,.02],[.31,-.36],[.04,.64],[.04,-.18]]){
    const partner=person(x,z,.26,.10,-.018)
    for(const aspect of [.31,1,2.8]){
      projectPair({self,partner,camera:cameraAt(aspect,59,1.36)})
    }
  }
})

test('manual orbit stays on the requested side and can return from an overlap',()=>{
  const pair={camera:cameraAt(1.7),self:person(-.21,0),partner:person(.21,0)}
  const {baseYaw}=framePairSelfie(pair)
  const drag=(yaw,pitch=0)=>({...pair,baseYaw,yaw:2.5,lens:{yaw,pitch}})
  for(const turn of [-.4,.43,Math.PI,2*Math.PI+.1]){
    const {shot}=projectPair(drag(turn,-.19))
    assert.equal(shot.yaw,baseYaw+turn)
    assert.equal(shot.angle,.14+.19)
    assert.ok(Math.abs(Math.atan2(shot.position.x-shot.target.x,shot.position.z-shot.target.z)-
      Math.atan2(Math.sin(turn),Math.cos(turn)))<1e-9)
  }
  const hidden=framePairSelfie(drag(Math.PI/2))
  assert.equal(hidden.status,'overlap')
  assert.equal(hidden.ok,false)
  assert.ok(hidden.suggestion)
  assert.equal(hidden.yaw,Math.PI/2)
  const {shot}=projectPair(drag(.26,.24))
  assert.equal(shot.angle,.14-.24)
})

test('steep drags and large depth difference still fit at a safe lens height',()=>{
  for(const aspect of [.22,1.81,4.5]){
    const pair={camera:cameraAt(aspect,62),self:person(.25,.58,.42,.16),
      partner:person(-.4,-.51,.27,.11),baseYaw:0}
    for(const pitch of [-.72,0,.72]){
      const {shot}=projectPair({...pair,lens:{yaw:.04,pitch}})
      assert.ok(shot.position.y>=.027)
    }
  }
})

test('camera zoom and near plane participate in the fit, far plane and distance cap can reject',()=>{
  const camera=cameraAt()
  const pair={camera,...street}
  const first=projectPair(pair).shot
  camera.zoom=2
  assert.ok(projectPair(pair).shot.distance>first.distance)
  camera.near=1.5
  const {shot}=projectPair(pair)
  assert.ok(shot.distance>1.5)
  assert.equal(framePairSelfie({...pair,maxDistance:1}).status,'limited')
  camera.far=1.51
  assert.equal(framePairSelfie(pair).status,'limited')
})

test('clipCamera convention checks the proposed ray once without mutating the real camera',()=>{
  const camera=cameraAt(.45,71)
  camera.position.set(3,4,5)
  camera.rotation.set(.5,.2,.1)
  const before=camera.clone()
  const pair={camera,...street,lens:Object.freeze({yaw:.05,pitch:.04})}
  const full=framePairSelfie(pair)
  let calls=0
  function clip(probe,x,z,eye,desired,ground){
    calls++
    assert.notEqual(probe,camera)
    assert.deepEqual({x,y:eye,z},full.target)
    assert.deepEqual(desired,full.position)
    assert.equal(ground,0)
    probe.position.set(x+(desired.x-x)*.7,eye+(desired.y-eye)*.7,z+(desired.z-z)*.7)
    return .7
  }
  const shot=framePairSelfie({...pair,clip})
  assert.equal(calls,1)
  assert.equal(shot.status,'limited')
  assert.equal(shot.available,full.distance*.7)
  assert.ok(!shot.ok&&shot.suggestion&&!shot.position)
  assert.deepEqual(camera.position,before.position)
  assert.ok(camera.quaternion.equals(before.quaternion))
  assert.deepEqual(camera.projectionMatrix,before.projectionMatrix)
  assert.deepEqual(framePairSelfie({...pair,clip:()=>1}),full)
  assert.equal(framePairSelfie({...pair,clip:()=>NaN}).status,'limited')
  projectPair(pair,full)
})

test('distinguish either obstructed sightline, overlapping feet and invalid data',()=>{
  const pair={...street,camera:cameraAt()}
  for(const blocked of [street.self,street.partner]){
    const seen=[]
    const shot=framePairSelfie({...pair,clear:(eye,body)=>{
      assert.ok(eye.y>body.y)
      seen.push(body)
      return body!==blocked
    }})
    assert.deepEqual(seen,[street.self,street.partner])
    assert.equal(shot.status,'blocked')
    assert.equal(shot.selfVisible,blocked!==street.self)
    assert.equal(shot.partnerVisible,blocked!==street.partner)
    assert.ok(!shot.ok&&shot.suggestion)
  }
  assert.equal(framePairSelfie({...pair,partner:street.self}).status,'overlap')
  for(const bad of [{camera:null},{camera:cameraAt(0)},{lens:{yaw:NaN}},{self:person(0,0,.32,0)},
    {partner:null},{partner:person(NaN,0)},{maxDistance:-1}]){
    assert.equal(framePairSelfie({...pair,...bad}).status,'invalid')
  }
})
