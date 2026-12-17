import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {compileFunction} from 'node:vm'
import {transformSync} from 'rolldown/utils'
import {drive} from '../../drive/store.js'
import {bindStreetKeys} from '../../npc-lab/friends/keys.js'
import {sz,getState,set} from '../store.js'
import {roadZ} from '../avenue/axis.js'
import {touch} from '../touch/input.js'
import {keys} from '../movement/useFootInput.js'
import {createWalker} from '../movement/walker.js'
import {bindPedestrians,getPedestrians,waveBack} from './crowdMotion.js'
import {gestureList,gesturePose as pose,startGesture,stopGesture,tickGesture,itemInMotion} from './gestures.js'

// Keep the wheel handlers, real pedestrian selection and walking controller
// together. Only JSX rendering, the DOM and hand/camera input are stand-ins.
const source=readFileSync(new URL('./GestureWheel.jsx',import.meta.url),'utf8')
const {code,errors}=transformSync('GestureWheel.jsx',source,{jsx:{runtime:'classic'}})
assert.deepEqual(errors,[])
const wheel=code.replace(/^import .*$/gm,'').replace(/^export \{.*$/gm,'').replace(/^export (default )?/gm,'')

function street(t){
  const saved={scene:{...sz},state:{...getState()},touch:{...touch},pose:{...pose}}
  const x=-91.55,z=roadZ(x,1)+2.51
  const pin={kind:'pin',pos:[x+4,z]},task={id:'transfer',index:0}
  const route={target:pin,path:[pin.pos],index:0,blocked:0}
  sz.pos=[x,z]
  Object.assign(getState(),{pin,task,route,panel:null,camMode:'first',portrait:false})
  const walker=createWalker(),yaw={current:-Math.PI/2},pitch={current:0}
  const window=new EventTarget(),effects=[]
  const document=window.document={querySelector:s=>s==='dialog[open]'&&pose.streetCardOpen}
  const photo={active:false},motion={},hands={},phoneLens={}
  const api={drive,sz,getState,set,window,document,photo,motion,hands,phoneLens,
    waveBack,gestureList,pose,startGesture,stopGesture,itemInMotion,toast:()=>{},
    React:{createElement:(type,props,...children)=>({type,props,children}),Fragment:'fragment'},
    useRef:current=>({current}),useState:v=>[v,()=>{}],useEffect:f=>effects.push(f),
    useSz:getState,onPhoto:()=>{},useSyncExternalStore:(_,read)=>read()}
  const load=compileFunction('return (()=>{'+wheel+'\n;return GestureWheel()})()',Object.keys(api))
  const tree=load(...Object.values(api))
  tree.children.find(c=>c.type==='dialog').props.ref.current={showModal(){},close(){}}
  const off=effects[0]()
  t.after(()=>{
    off()
    Object.assign(sz,saved.scene)
    Object.assign(getState(),saved.state)
    Object.assign(touch,saved.touch)
    Object.assign(pose,saved.pose)
    delete keys.KeyW
  })
  function step(n=1){
    for(let i=0;i<n;i++){
      const frame=walker.step(.05,yaw,pitch,.32)
      tickGesture(.05,{moving:!frame.still,photo:photo.active})
    }
  }
  const key=(code,repeat=false)=>window.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}),{code,key:code,repeat}))
  const greet=person=>window.dispatchEvent(new CustomEvent('sz-gesture',{detail:{id:'wave',person}}))
  step()
  assert.ok(sz.pos[0]>x)
  return {route,pin,task,window,key,step,greet,sync:effects[1],yaw,photo,motion,hands}
}

test('福田站带路中打开动作轮、挥手并回挥，暂停不算堵路，第一人称不被切走',t=>{
  const {route,pin,task,step,key,yaw}=street(t)
  const [x,z]=sz.pos
  const front={placed:true,x:x+.78,z:z+.32},behind={placed:true,x:x-.34,z}
  t.after(bindPedestrians({active:2,walkers:[front,behind]}))
  sz.yaw=-Math.PI/2 // the camera is facing east, the last step faced west
  key('KeyY')
  step(32)
  assert.ok(pose.wheelOpen)
  assert.deepEqual(sz.pos,[x,z])
  key('Digit1')
  assert.equal(pose.routeHold,route)
  assert.equal(pose.id,'wave')
  assert.ok(front.answer>0&&!behind.answer)
  assert.ok(Math.abs(pose.face-Math.atan2(.78,.32))<1e-6)
  assert.equal(getState().camMode,'first')
  yaw.current+=.7
  step(51)
  assert.equal(yaw.current,-Math.PI/2+.7)
  assert.deepEqual(sz.pos,[x,z])
  assert.equal(route.blocked,0)
  step(5)
  assert.equal(pose.id,null)
  assert.equal(pose.routeHold,null)
  assert.equal(pose.face,null)
  assert.ok(sz.pos[0]>x)
  assert.equal(getState().route,route)
  assert.equal(getState().pin,pin)
  assert.equal(getState().task,task)
})

for(const input of ['keyboard','touch']){
  test('主动移动接管带路，挥手后不重启旧路线 · '+input,t=>{
    const {pin,task,greet,step}=street(t)
    greet()
    assert.ok(pose.routeHold)
    assert.equal(pose.face,null)
    if(input==='keyboard')keys.KeyW=true
    else touch.y=1
    const x=sz.pos[0]
    step()
    assert.ok(sz.pos[0]>x)
    assert.equal(pose.routeHold,null)
    keys.KeyW=false;touch.y=0
    const still=[...sz.pos]
    step(62)
    assert.deepEqual(sz.pos,still)
    assert.equal(getState().route,null)
    assert.equal(getState().pin,pin)
    assert.equal(getState().task,task)
  })
}

test('无带路时第一人称点街坊打招呼仍回礼，不自动切换镜头',t=>{
  const {greet,step}=street(t)
  const [x,z]=sz.pos
  const n={placed:true,x:x-.4,z,generation:4}
  t.after(bindPedestrians({active:1,walkers:[n]}))
  getState().route=null
  pose.streetCardOpen=true
  greet(getPedestrians()[0])
  assert.equal(pose.id,'wave')
  assert.ok(n.answer>0)
  assert.equal(getState().camMode,'first')
  assert.equal(pose.restoreView,false)
  step(62)
  assert.equal(getState().camMode,'first')
  assert.equal(pose.id,null)
})

test('带路中扫码时 Y 和旧按键不误关，卡片可主动挥手，关闭后原路继续',t=>{
  const {window,step,route,key,greet}=street(t)
  const [x,z]=sz.pos
  const n={placed:true,x:x-.7,z,generation:4}
  t.after(bindPedestrians({active:1,walkers:[n]}))
  const person=getPedestrians()[0]
  pose.streetCardOpen=true
  const actions=[]
  const release=bindStreetKeys(window,{querySelectorAll:()=>[]},'scan',s=>actions.push(s),()=>{})
  t.after(release)
  key('KeyY')
  key('KeyW',true)
  window.dispatchEvent(new Event('sz-gestures'))
  assert.equal(pose.wheelOpen,false)
  assert.deepEqual(actions,[])
  greet(person)
  assert.ok(n.answer>0)
  n.answer=.77
  greet(person)
  assert.equal(n.answer,.77)
  n.generation++
  n.answer=0
  greet(person)
  assert.equal(pose.face,null)
  assert.equal(n.answer,0)
  step(70)
  assert.equal(pose.routeHold,null)
  assert.equal(pose.streetCardOpen,true)
  assert.deepEqual(sz.pos,[x,z])
  assert.equal(route.blocked,0)
  assert.equal(getState().route,route)
  key('KeyE')
  assert.deepEqual(actions,['close'])
  release()
  pose.streetCardOpen=false
  step()
  assert.ok(sz.pos[0]>x)
})

test('扫码中重新按下方向键能直接走开并停止带路，按住的旧键无效',t=>{
  const {window,step,key,pin,task}=street(t)
  const x=sz.pos[0]
  pose.streetCardOpen=true
  const close=action=>{
    assert.equal(action,'close')
    pose.streetCardOpen=false
  }
  t.after(bindStreetKeys(window,{},'scan',close,()=>{}))
  window.addEventListener('keydown',e=>{if(e.code==='KeyW')keys.KeyW=true})
  key('KeyW',true)
  step(5)
  assert.equal(sz.pos[0],x)
  assert.equal(pose.streetCardOpen,true)
  key('KeyW')
  step()
  assert.ok(sz.pos[0]>x)
  assert.equal(pose.streetCardOpen,false)
  assert.equal(getState().route,null)
  assert.equal(getState().pin,pin)
  assert.equal(getState().task,task)
})

test('替换路线、拍照、受伤与手上动作打断挥手，旧对象不能改写导航',t=>{
  const {key,route,step,sync,greet,photo,motion,hands}=street(t)
  key('KeyY')
  key('Escape')
  assert.equal(pose.wheelOpen,false)
  assert.equal(getState().route,route)
  greet()
  const replacement={...route}
  getState().route=replacement
  sync()
  assert.equal(pose.routeHold,null)
  const x=sz.pos[0]
  step()
  assert.ok(sz.pos[0]>x)
  assert.equal(getState().route,replacement)
  greet()
  photo.active=true
  tickGesture(.05,{photo:true})
  assert.equal(pose.routeHold,null)
  photo.active=false
  for(const [object,field,block,value] of [[motion,'stun',1,0],[motion,'air',true,false],
    [getState(),'ride',{},null],[getState(),'camMode','overlook','first']]){
    greet()
    assert.equal(pose.routeHold,replacement)
    object[field]=block
    sync()
    assert.equal(pose.routeHold,null)
    key('KeyY')
    assert.equal(pose.wheelOpen,false)
    object[field]=value
  }
  hands.item='phone'
  key('KeyY')
  assert.equal(pose.wheelOpen,false)
  assert.equal(getState().route,replacement)
})
