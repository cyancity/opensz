import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Group,Vector3} from 'three'
import {makeAvatar} from '../../avatar/character.js'
import {avatarScale} from '../../avatar/appearance.js'
import {makeCycle,ridePose} from './index.js'

const at=(node,x=0,y=0,z=0)=>new Vector3(x,y,z).applyMatrix4(node.matrixWorld)
const near=(a,b,what)=>assert.ok(a.distanceTo(b)<.0002,
  `${what} error ${(a.distanceTo(b)*500).toFixed(3)} cm`)
const transforms=actor=>actor.rig.bones.map(b=>[...b.position,...b.quaternion,...b.scale])

test('single parked mesh, bounded animated geometry and shared resource disposal',t=>{
  for(const stand of [true,false]){
    const {root,dispose,step}=makeCycle({stand,color:'#f7c02a'})
    step({wheel:0})
    const geometries=new Set(),materials=new Set()
    let meshes=0,triangles=0,freed=0
    root.traverse(node=>{
      if(!node.isMesh)return
      meshes++
      const g=node.geometry
      triangles+=g.index.count/3
      geometries.add(g)
      materials.add(node.material)
      assert.equal(g.groups.length,0)
      for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite))
      assert.ok(g.index.array.every(i=>i<g.attributes.position.count))
    })
    t.diagnostic(`${stand?'stand':'ride'} ${meshes} meshes, ${triangles} triangles`)
    assert.equal(materials.size,1)
    assert.equal(meshes,stand?1:7)
    assert.ok(triangles<(stand?5000:10000))
    if(stand)assert.ok(root.isMesh)
    const box=new Box3().setFromObject(root,true)
    assert.ok(Math.abs(box.min.y)<.0003)
    assert.ok(box.max.y>.21&&box.max.y<.22)
    assert.ok(box.max.z-box.min.z>.34&&box.max.z-box.min.z<.36)
    for(const resource of [...geometries,...materials])resource.addEventListener('dispose',()=>freed++)
    dispose()
    assert.equal(freed,geometries.size+materials.size)
  }
})

test('forward spin, right steering, banking and rear axle pivot',()=>{
  const {root,step,dispose}=makeCycle()
  const front=root.getObjectByName('front'),rear=root.getObjectByName('rear')
  step({pedal:Math.PI/2,wheel:Math.PI/2})
  root.updateMatrixWorld()
  near(at(rear,0,33),new Vector3(0,33,-22).multiplyScalar(.002),'spin')
  near(at(root.getObjectByName('pedal-right')),new Vector3(-13,29,9).multiplyScalar(.002),'crank')
  step({lean:.2,lift:.22,turn:.4})
  root.updateMatrixWorld()
  assert.ok(at(front).y>at(rear).y+.04)
  assert.ok(at(root.getObjectByName('steering'),0,0,10).x<0)
  assert.ok(at(rear).x<0)
  near(at(rear),new Vector3(-33*Math.sin(.2),33*Math.cos(.2),-55).multiplyScalar(.002),'rear')
  for(const deg of [60,75]){
    const lift=deg*Math.PI/180
    step({lean:0,lift,turn:.1})
    root.updateMatrixWorld()
    near(at(rear),new Vector3(0,33,-55).multiplyScalar(.002),'rear '+deg)
    assert.ok(Math.abs(at(rear).y-33*.002)<1e-6,'后轮轴高度偏移，轮胎离地或穿地')
    assert.ok(at(front).y>at(rear).y+.18,'前轮未明显离地')
  }
  dispose()
})

test('60° 与 75° 高角翘头时后轮贴地、上身后仰、双手贴把且双脚踩稳踏板',()=>{
  for(const [height,gender,build] of [[150,'female','slim'],[172,'male','slim'],[200,'male','athletic']]){
    const appearance={height,gender,build,bag:false}
    const actor=makeAvatar(appearance),scale=avatarScale(appearance)
    const model=new Group(),size=new Group(),bike=makeCycle()
    size.scale.setScalar(scale)
    model.add(size)
    size.add(actor.mesh)
    const bars=bike.root.getObjectByName('steering')
    for(const deg of [60,75]){
      const f={speed:6,pedal:1.1,turn:.3,lean:.04,lift:deg*Math.PI/180,wheel:3,dt:1/60,active:true}
      actor.pose(f.dt,0,false,null)
      ridePose(actor,model,scale,f)
      bike.step(f)
      model.updateMatrixWorld(true)
      bike.root.updateMatrixWorld(true)
      const rear=at(bike.root.getObjectByName('rear'))
      const front=at(bike.root.getObjectByName('front'))
      assert.ok(Math.abs(rear.y-33*Math.cos(.04)*.002)<1e-5)
      assert.ok(front.y-rear.y>.18)
      const facing=actor.rig.joints.head.getWorldDirection(new Vector3())
      assert.ok(facing.dot(model.getWorldDirection(new Vector3()))>.94)
      for(const {side,wrist,foot} of actor.rig.legs){
        near(at(wrist,-side*2.7,-6.8,.7),at(bars,side*24,103,-14),`hand ${height} ${deg}`)
        const deck=bike.root.getObjectByName(side===1?'pedal-left':'pedal-right')
        near(at(foot,0,-10,8.4*actor.rig.shoeScale),at(deck,0,1.4),`foot ${height} ${deg}`)
      }
    }
    bike.dispose()
    actor.dispose()
  }
})

test('real skeleton tracks the grips and decks throughout the stroke, then resumes walking',()=>{
  for(const [height,gender,build] of [[150,'female','slim'],[163,'female','normal'],
    [172,'male','slim'],[180,'male','normal'],[200,'male','athletic']]){
    const appearance={height,gender,build,bag:false}
    const actor=makeAvatar(appearance),scale=avatarScale(appearance)
    const model=new Group(),size=new Group(),bike=makeCycle()
    model.position.set(12,.6,-4)
    model.rotation.y=1.34
    size.scale.setScalar(scale)
    model.add(size)
    size.add(actor.mesh)
    bike.root.position.copy(model.position)
    bike.root.rotation.copy(model.rotation)
    const bars=bike.root.getObjectByName('steering')
    for(const speed of [0,.25,.45,.65,.85,1,5,-2])for(let i=0;i<16;i++){
      const f={speed,pedal:i*Math.PI/8,turn:i%2?.57:-.57,brake:i%3===0,
        lean:(speed?.26:.035)*(i%2?1:-1),lift:speed===5?.22:0,wheel:i*.7,dt:1/60,active:true}
      actor.pose(f.dt,0,false,null)
      const reset=ridePose(actor,model,scale,f)
      bike.step(f)
      model.updateMatrixWorld()
      bike.root.updateMatrixWorld()
      const facing=actor.rig.joints.head.getWorldDirection(new Vector3())
      assert.ok(facing.dot(model.getWorldDirection(new Vector3()))>.94)
      for(const {side,wrist,foot} of actor.rig.legs){
        const info=`${height} cm at ${speed} m/s phase ${i} side ${side}`
        near(at(wrist,-side*2.7,-6.8,.7),at(bars,side*24,103,-14),'hand '+info)
        const deck=bike.root.getObjectByName(side===1?'pedal-left':'pedal-right')
        if(side===-1||Math.abs(speed)>=.85){
          near(at(foot,0,-10,8.4*actor.rig.shoeScale),at(deck,0,1.4),'foot '+info)
        }else if(!speed)assert.ok(Math.abs(at(foot,0,-10).y-model.position.y)<1e-6)
      }
      if(!i)reset()
    }
    actor.pose(0,2,false)
    const walk=transforms(actor)
    ridePose(actor,model,scale,{speed:4,turn:-.3,lean:.21,lift:.13})()
    assert.deepEqual(transforms(actor),walk)
    ridePose(actor,model,scale,{speed:2})
    actor.pose(0,2,false)
    ridePose(actor,model,scale,{active:false})
    assert.deepEqual(transforms(actor),walk)
    assert.equal(size.scale.x,scale)
    assert.equal(model.rotation.y,1.34)
    bike.dispose()
    actor.dispose()
  }
})
