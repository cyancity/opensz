import test from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,MeshBasicMaterial,Quaternion,Raycaster,Vector3} from 'three'
import {PAVED_WALKS,Y} from '../streetData.js'
import {buildPavingGeo,buildCurbGeo} from '../geo/sidewalkMesh.js'
import {streetFloorAt,playerFloorAt} from '../geo/streetFloor.js'
import {makeAvatar} from './character.js'
import {avatarScale} from './appearance.js'
import {createGroundFeet} from './groundFeet.js'
import {createGestureRig} from './gestureRig.js'

const x0=-111.13
const near=(a,b,eps=1e-7)=>assert.ok(Math.abs(a-b)<eps,`${a} vs ${b}`)
const dt=1/60
function fixture(t,appearance={},floor){
  const actor=makeAvatar(appearance),scale=avatarScale(appearance),feet=createGroundFeet(floor)
  const {mesh,rig}=actor,p=mesh.geometry.attributes.position,vertices=[]
  for(let i=0;i<p.count;i++)if(p.getY(i)<=4)vertices.push(i)
  assert.ok(vertices.length>300)
  const model={position:{},rotation:{}},v=new Vector3()
  t.after(()=>actor.dispose())
  function pose(x,z,yaw,speed=0,step=dt){
    Object.assign(model.position,{x,z,y:playerFloorAt(x,z,yaw)})
    model.rotation.y=yaw
    actor.pose(step,speed,false,null)
  }
  function correct(speed=0,motion={},gesture={},blocked=false){
    feet.apply(actor,model,scale,dt,speed,motion,gesture,blocked)
  }
  function clearances(read=streetFloorAt){
    const {x,y,z}=model.position,s=Math.sin(model.rotation.y),c=Math.cos(model.rotation.y)
    const lowest=[Infinity,Infinity]
    mesh.updateMatrixWorld(true)
    for(const i of vertices){
      v.fromBufferAttribute(p,i)
      mesh.applyBoneTransform(i,v)
      const at=read(x+(c*v.x+s*v.z)*scale,z+(c*v.z-s*v.x)*scale)
      const side=+(p.getX(i)>0)
      lowest[side]=Math.min(lowest[side],500*(y+v.y*scale-at))
    }
    return lowest
  }
  function toes(){
    mesh.updateMatrixWorld(true)
    return rig.legs.map(({foot})=>({
      p:foot.getWorldPosition(new Vector3()),
      q:foot.getWorldQuaternion(new Quaternion()),
    }))
  }
  return {pose,correct,clearances,actor,feet,model,rig,scale,toes}
}

test('福华路侧身复现，鞋底对实际路缘石和人行道网格分别落地，镜头基面不变',t=>{
  const walks=PAVED_WALKS.filter(w=>w.road==='福华路')
  const mat=new MeshBasicMaterial()
  const meshes=[buildPavingGeo(walks),buildCurbGeo(walks)].map(g=>new Mesh(g,mat))
  t.after(()=>{mat.dispose();for(const m of meshes)m.geometry.dispose()})
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
  function hit(x,z){
    ray.ray.origin.set(x,1,z)
    return ray.intersectObjects(meshes)[0]?.point.y??Y.ground
  }
  for(const [gender,height] of [['female',150],['female',165],['male',180],['male',200]]){
    const f=fixture(t,{gender,height}),actions=createGestureRig()
    t.after(()=>actions.dispose())
    for(const [z,yaw,base] of [[-81.34,-Math.PI/2,Y.ground],[-81.335,-Math.PI/2,Y.curb],
      [-81.333,Math.PI/2,Y.curb],[-81.03,-3.127,Y.paving]]){
      f.feet.reset()
      f.pose(x0,z,yaw)
      const before=f.clearances(hit),toe=f.toes()
      if(z===-81.34)assert.ok(Math.min(...before)<-17)
      if(z===-81.335)assert.ok(Math.max(...before)>17)
      f.correct()
      // The following hand/gesture pass must not undo a standing stance.
      actions.apply(f.actor,{id:null,time:0,weight:0,slide:0,slideJump:0},f.scale)
      const after=f.clearances(hit),placed=f.toes()
      for(let i=0;i<2;i++){
        assert.ok(Math.abs(after[i])<.55,`${height} ${z} ${after}`)
        near(toe[i].p.x,placed[i].p.x)
        near(toe[i].p.z,placed[i].p.z)
        near(toe[i].q.angleTo(placed[i].q),0)
        near(f.rig.legs[i].shin.position.length(),44)
        near(f.rig.legs[i].foot.position.length(),42)
      }
      assert.deepEqual(f.model,{position:{x:x0,y:base,z},rotation:{y:yaw}})
    }
  }
})

test('身高与方向组合，接触面在斜向站立时不会穿过一个台阶',t=>{
  let worst=0,hover=0
  for(const [gender,height] of [['female',150],['female',165],['male',180],['male',200]]){
    const f=fixture(t,{gender,height})
    for(let i=0;i<16;i++)for(let j=0;j<35;j++){
      f.feet.reset()
      f.pose(x0,-81.385+j*.004,i*Math.PI/8)
      f.correct()
      const a=f.clearances()
      worst=Math.min(worst,...a)
      hover=Math.max(hover,...a)
    }
  }
  assert.ok(worst>-.2,'鞋底穿入 '+worst+' cm')
  assert.ok(hover<.2,'鞋底脱离 '+hover+' cm')
  t.diagnostic('2,240 个站姿，最低 '+worst.toFixed(2)+' cm，最大边缘间隙 '+hover.toFixed(2)+' cm')
})

test('慢行沿缘、上下和斜过路缘时双脚轮换，不将单帧路缘跳变加给髋部',t=>{
  let worst=0,change=0,ankleChange=0
  for(const [gender,height] of [['female',150],['female',165],['male',180],['male',200]]){
    const f=fixture(t,{gender,height})
    for(const [z0,yaw,speed] of [[-81.34,-Math.PI/2,.69],[-81.335,-Math.PI/2,.69],
      [-81.35,Math.PI/2,.89],[-81.47,0,.83],[-81.19,Math.PI,.83],[-81.42,.2*Math.PI,.8]]){
      f.feet.reset()
      let prev=null,feet=null
      for(let i=0;i<120;i++){
        const x=x0+Math.sin(yaw)*(i-60)*speed/300,z=z0+Math.cos(yaw)*i*speed/300
        f.pose(x,z,yaw,speed)
        f.correct(speed)
        const hip=f.model.position.y+f.rig.joints.hips.position.y*f.scale
        const ankles=f.toes().map(t=>f.model.position.y+t.p.y*f.scale)
        if(prev!==null){
          change=Math.max(change,Math.abs(hip-prev)*500)
          for(let j=0;j<2;j++)ankleChange=Math.max(ankleChange,Math.abs(feet[j]-ankles[j])*500)
        }
        worst=Math.min(worst,...f.clearances())
        prev=hip;feet=ankles
      }
    }
  }
  t.diagnostic('最低 '+worst.toFixed(2)+' cm，髋与踝单帧最大高差 '+change.toFixed(2)+' / '+ankleChange.toFixed(2)+' cm')
  assert.ok(worst>-.2)
  assert.ok(change<5)
  assert.ok(ankleChange<14)
})

test('30 / 60 / 120 帧键盘步行斜上路缘，支撑脚不会与另一脚同时预抬整级',t=>{
  let worst=0,flight=0
  const speed=5 // WALK_SPEED = 1u/s
  for(const fps of [30,60,120]){
    const f=fixture(t,{height:180}),step=1/fps,yaw=.2*Math.PI
    for(let i=0;i<fps*.56;i++){
      const x=x0+Math.sin(yaw)*(i*step-.28),z=-81.56+Math.cos(yaw)*i*step
      f.pose(x,z,yaw,speed,step)
      f.feet.apply(f.actor,f.model,f.scale,step,speed,{},{})
      const lowest=Math.min(...f.clearances())
      worst=Math.min(worst,lowest)
      flight=Math.max(flight,lowest)
    }
  }
  assert.ok(worst>-.2,'鞋底穿入 '+worst+' cm')
  assert.ok(flight<10,'双脚同时提前抬高 '+flight+' cm')
})

test('在路缘站稳不重复查询，转身后交换落脚高低，停住不受呼吸晃动',t=>{
  let queries=0
  const f=fixture(t,{height:180},(x,z)=>{queries++;return streetFloorAt(x,z)})
  let last
  for(const yaw of [-Math.PI/2,Math.PI/2]){
    const count=queries
    for(let i=0;i<90;i++){
      f.pose(x0,-81.34,yaw)
      f.correct()
      if(i===0){
        assert.ok(queries>count)
        last=queries
      }else assert.equal(queries,last)
      if(i>=6){
        const [a,b]=f.toes()
        assert.ok((a.p.y-b.p.y)*Math.sign(yaw)>14)
      }
    }
    assert.ok(f.clearances().every(cm=>Math.abs(cm)<.2))
  }
})

test('同行只降低更远处的行走取样开销，站稳后免去重复查询，侧向登坎当帧重查',t=>{
  function sample(distance){
    let queries=0
    const f=fixture(t,{height:180},(x,z)=>{queries++;return streetFloorAt(x,z)})
    const step=speed=>f.feet.apply(f.actor,f.model,f.scale,dt,speed,{},{},false,distance)
    f.pose(x0,-81.34,-Math.PI/2)
    step(0)
    queries=0
    for(let i=0;i<60;i++){
      f.pose(x0,-81.34,-Math.PI/2)
      step(0)
    }
    assert.equal(queries,0)
    for(let i=0;i<150;i++){
      f.pose(x0-i/300,-81.34,-Math.PI/2,1.52)
      step(1.52)
    }
    const count=queries
    f.pose(x0-.5,-81.28,-Math.PI/2,1.52)
    step(1.52)
    assert.ok(queries>count+15)
    assert.ok(Math.min(...f.clearances())>-.25)
    return count
  }
  const a=sample(6),b=sample(24),c=sample(54)
  t.diagnostic('150 帧步行额外地形查询，6/24/54 米 '+[a,b,c].join(' / '))
  assert.ok(b<a*.85&&c<b*.9)
})

test('平地无持续查询，悬空、车顶、特殊姿势和其它结构保持原姿态',t=>{
  let queries=0
  const f=fixture(t,{},()=>{queries++;return Y.paving})
  for(let i=0;i<50;i++){
    f.pose(x0,-81.03,0)
    const before=f.toes()
    f.correct()
    assert.deepEqual(f.toes(),before)
  }
  assert.equal(queries,8)
  for(const [speed,motion,gesture,blocked,ground] of [
    [6], [0,{air:true}], [0,{height:.2}], [0,{stun:.2}], [0,{land:.1}],
    [0,{},{seat:{}}], [0,{},{id:'sit'}], [0,{},{id:'dance'}], [0,{},{id:'crouch'}],
    [0,{},{slide:.3}], [0,{},{slideJump:.2}], [0,{},{},true], [0,{},{},false,1],
  ]){
    f.pose(x0,-81.34,-Math.PI/2)
    if(ground)f.model.position.y=ground
    const before=f.toes()
    f.correct(speed,motion,gesture,blocked)
    assert.deepEqual(f.toes(),before)
  }
  assert.equal(queries,8)
})
