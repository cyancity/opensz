import test from 'node:test'
import assert from 'node:assert/strict'
import {createShelf,example} from '../shelf/shelf.js'
import {startGesture,stopGesture,tickGesture} from '../../../sz3/avatar/gestures.js'
import {streetFloorAt} from '../../../sz3/geo/streetFloor.js'
import {routeIssue,target,locate,placeAt} from './route.js'
import {createWalk} from './session.js'
import {title} from './guide.js'
import {field,attachWalk} from './field.js'

const jpeg='data:image/jpeg;base64,'+Buffer.from([255,216,255,...Array(128).fill(0),255,217]).toString('base64')
const testWork={...example,id:'local-walk'}
const custom=(binding,steps=[example.missions[0].steps[0]])=>({...testWork,
  missions:[{title:'漫游',steps}],activities:[{mission:0,step:0,...binding}]})

function setup(work=example) {
  const data=new Map(), events=new EventTarget()
  const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}
  const shelf=createShelf(storage,events)
  if (work!==example) shelf.install(work,{consent:true})
  const installed=shelf.get(work.id)
  const pose={}, actor={pos:[0,0],yaw:Math.PI/2}
  stopGesture(pose)
  const scene={blocked:false,walkFree:true,free:()=>true,peers:[],camera:false}
  function read(run,camera,scan,getPeers) {
    const site=locate(run.point,actor,scene.free)
    return {...scene,...site,...scan(getPeers,actor,scene.free),
      blocked:scene.blocked || camera!==scene.camera,
      near:scene.near || !!placeAt(...actor.pos)}
  }
  let ms=0
  const options={shelf,events,key:'progress',storage:()=>storage,read,pose,now:()=>ms+=250}
  const walk=createWalk(options)
  const start=()=>walk.start(installed,0,()=>scene.peers)
  const step=()=>walk.getState().draft?.completed.length
  function go(i) {
    const {x,z}=target(work.missions[0].steps[i])
    actor.pos=[x,z]
    actor.stepFloor=streetFloorAt(x,z)
    walk.frame()
  }
  function gesture(id,flags={},ctx={}) {
    startGesture(id,flags,pose)
    events.dispatchEvent(new Event('sz-gesture-selected'))
    tickGesture(.04,ctx,pose)
    walk.frame()
  }
  return {walk,scene,actor,shelf,data,options,events,start,step,go,gesture,installed}
}

test('福田四站可单人走完，真实动作首帧、快门取帧与编码成功缺一不可',()=>{
  const {walk,start,go,step,scene,gesture,events,data,options}=setup()
  assert.equal(routeIssue(example,0),'')
  assert.ok(start())
  go(0)
  assert.equal(step(),0)
  assert.ok(walk.canInteract())
  assert.equal(walk.interact(true),false)
  for (const k of ['atStep','near','blocked']) {
    scene[k]=true
    assert.equal(walk.interact(),false)
    scene[k]=false
  }
  assert.ok(walk.interact())
  assert.equal(walk.interact(),false)
  gesture('wave')
  go(1)
  assert.equal(step(),1)
  gesture('wave',{auto:true})
  gesture('wave',{photo:true},{photo:true})
  gesture('wave',{}, {moving:true})
  gesture('like')
  events.dispatchEvent(new Event('sz-gesture-selected'))
  walk.frame()
  assert.equal(step(),1)
  gesture('wave')
  go(2)
  assert.match(walk.getState().hint.label,/无同伴.*比心/)
  assert.equal(walk.interact(),false)
  gesture('heart')
  go(3)
  assert.equal(step(),3)
  assert.equal(walk.shutter(),null)
  scene.camera=true
  assert.equal(walk.shutter().finish(jpeg),false)
  const failed=walk.shutter()
  failed.expose()
  assert.equal(failed.finish(''),false)
  assert.equal(failed.finish(jpeg),false)
  const left=walk.shutter()
  left.expose()
  go(1)
  assert.equal(left.finish(jpeg),false)
  go(3)
  const stale=walk.shutter()
  stale.expose()
  walk.pause()
  assert.equal(step(),3)
  assert.ok(start())
  assert.equal(stale.finish(jpeg),false)
  const photo=walk.shutter()
  photo.expose()
  assert.ok(photo.finish(jpeg))
  assert.equal(photo.finish(jpeg),false)
  assert.equal(walk.getState().active,false)
  assert.equal(walk.getState().draft,null)
  assert.deepEqual(walk.getState().kept.completed,[0,1,2,3])
  assert.ok(!data.get('progress').includes('jpeg'))
  const restored=createWalk(options)
  assert.deepEqual(restored.getState().kept,walk.getState().kept)
  restored.dispose()
  walk.dispose()
})

test('同伴须在同层、可见、站立且位于面前，按下时重验同一个人',()=>{
  const {walk,scene,actor,start,go,data}=setup(custom({template:'companion',solo:'heart'}))
  assert.ok(start())
  go(0)
  const [x,z]=actor.pos
  const peer={scene:'street',x:x+.27,z,pose:0,gesture:0}
  const show=(patch,id='peer-a')=>{scene.peers=[{id,state:{...peer,...patch}}]}
  for (const invalid of [{x:x-.24},{x:x+.41},{x:x+.1},{scene:'roof'},{y:2},
    {pose:'stun'},{pose:6},{gesture:9},{car:1},{x:NaN}]) {
    show(invalid)
    walk.frame()
    assert.equal(walk.canInteract(),false)
  }
  show({})
  scene.free=a=>a<x+.1
  walk.frame()
  assert.equal(walk.canInteract(),false)
  scene.free=()=>true
  walk.frame()
  assert.ok(walk.canInteract())
  show({},'peer-b')
  assert.equal(walk.interact(),false)
  walk.frame()
  assert.ok(walk.interact())
  assert.ok(!data.get('progress').includes('peer-b'))
  walk.dispose()
})

test('卸载中断，重装同编号也不能消费旧快门',()=>{
  const {walk,shelf,scene,go,start,installed,step}=setup(custom({template:'photo'}))
  assert.ok(start())
  go(0)
  scene.camera=true
  const shot=walk.shutter()
  shot.expose()
  shelf.remove(installed,{consent:true})
  assert.equal(walk.getState().active,false)
  assert.equal(walk.getState().draft,null)
  assert.equal(walk.getState().hint,null)
  assert.equal(start(),false)
  shelf.install(installed,{consent:true})
  assert.ok(start())
  assert.equal(shot.finish(jpeg),false)
  assert.equal(step(),0)
  walk.dispose()
})

test('动态障碍、离地、远处不通过，无绑定步每次最多一步，暂存重载须重新确认',()=>{
  const point=example.missions[0].steps[0]
  const {walk,start,actor,scene,go,step,options,installed}=setup(custom({template:'checkIn',step:2},[point,point,point]))
  assert.ok(start())
  scene.free=()=>false
  go(0)
  actor.stepFloor+=1
  scene.free=()=>true
  walk.frame()
  assert.equal(step(),0)
  go(0)
  assert.equal(step(),1)
  walk.pause()
  const restored=createWalk(options)
  restored.frame()
  assert.equal(restored.getState().active,false)
  assert.equal(restored.getState().draft.completed.length,1)
  assert.ok(restored.start(installed,0))
  restored.frame()
  assert.equal(restored.getState().draft.completed.length,2)
  restored.frame()
  assert.ok(restored.interact())
  restored.dispose()
  walk.dispose()
})

test('缺少互挥能力时拒绝无替代的路线，声明替代时只能靠实际动作',()=>{
  const required=setup(custom({template:'wavePair'}))
  assert.match(routeIssue(required.installed,0),/互挥/)
  assert.equal(required.start(),false)
  required.walk.dispose()
  const {walk,start,go,gesture,step}=setup(custom({template:'wavePair',solo:'like'}))
  assert.ok(start())
  go(0)
  gesture('wave')
  assert.equal(step(),0)
  gesture('like')
  assert.ok(walk.getState().kept)
  walk.dispose()
  assert.equal(title('一！！二？？三。'),'一！！二？三')
})

test('另一窗口卸载时，即使订阅通知尚未到达也不能自动过站',()=>{
  const point=example.missions[0].steps[0]
  const {walk,start,go,options,installed}=setup(custom({template:'checkIn',step:1},[point,point]))
  assert.ok(start())
  const other=createShelf(options.storage())
  other.remove(other.get(installed.id),{consent:true})
  go(0)
  assert.equal(walk.getState().active,false)
  assert.equal(walk.getState().draft,null)
  assert.equal(walk.getState().kept,null)
  walk.dispose()
})

test('连续相同的动作必须重新发起，卸载时中断待播放的动作',()=>{
  const point=example.missions[0].steps[0]
  const b={mission:0,step:0,template:'gesture',gesture:'sit'}
  const work={...custom(b,[point,point]),activities:[b,{...b,step:1}]}
  const {walk,options,shelf,installed,start,go,gesture,step}=setup(work)
  const off=attachWalk(walk)
  assert.ok(start())
  go(0)
  gesture('sit')
  field.frame()
  assert.equal(step(),1)
  startGesture('sit',{},options.pose)
  options.events.dispatchEvent(new Event('sz-gesture-selected'))
  shelf.remove(installed,{consent:true})
  tickGesture(.04,{},options.pose)
  field.frame()
  assert.equal(walk.getState().kept,null)
  assert.equal(walk.getState().draft,null)
  off()
  assert.equal(field.interact(),false)
  assert.equal(field.shutter(),null)
  walk.dispose()
})
