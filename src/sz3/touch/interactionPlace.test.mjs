import test from 'node:test'
import assert from 'node:assert/strict'
import {interactionPlace,nearbyActions} from './nearby.js'
import {tap} from './input.js'
import {createWalker} from '../movement/walker.js'
import {attachFootInput} from '../movement/useFootInput.js'
import {act,atStep,getState,set,sz} from '../store.js'
import {motion} from '../contact.js'
import {SPAWN_YAW} from '../streetData.js'
import {checkout} from '../hand/checkout.js'
import {pocket} from '../hand/state.js'
import {bindPedestrians} from '../avatar/crowdMotion.js'
import {drive} from '../../drive/store.js'

test('首次步行扫描后点便民店能买水，原地接单和离开后不再指向店铺',t=>{
  const globals={window:globalThis.window,document:globalThis.document,KeyboardEvent:globalThis.KeyboardEvent}
  const start=[...sz.pos],initial=getState()
  const walker=createWalker(),yaw={current:SPAWN_YAW},pitch={current:0}
  globalThis.window=Object.assign(new EventTarget(),{location:{search:'?touch=1'}})
  globalThis.document=new EventTarget()
  globalThis.KeyboardEvent=class extends Event{
    constructor(type,options){super(type,options);this.code=options.code}
  }
  const canvas=Object.assign(new EventTarget(),{style:{}})
  const detach=attachFootInput({gl:{domElement:canvas},moves:walker.moves,spring:{reset(){}},
    camYawRef:yaw,pitchRef:pitch,onInteractRef:{current:panel=>set({panel})}})
  t.after(()=>{
    detach()
    walker.dispose()
    Object.assign(globalThis,globals)
    sz.pos=start
    set(initial)
  })
  const place=around=>interactionPlace(getState().near,around,getState().task)
  const around=nearbyActions(sz,atStep())
  assert.equal(place(around),undefined)
  walker.step(1/30,yaw,pitch,.32)
  walker.scanNearby(.2)
  assert.equal(getState().near,'shop_rail')
  assert.equal(place(around),'便民店')
  tap('KeyE')
  assert.equal(getState().panel,'shop_rail')
  assert.equal(checkout(getState().panel,'water'),true)
  assert.equal(pocket.use('sip',pocket.pose.start+pocket.pose.duration+1),true)
  assert.equal(getState().money,198)

  assert.equal(act({type:'accept',id:'welcome'}),true)
  assert.ok(atStep())
  assert.equal(place(around),undefined) // 任务已更新，下一次 HUD 轮询尚未到来
  assert.equal(place(nearbyActions(sz,atStep(),around)),undefined)
  tap('KeyE')
  assert.equal(getState().panel,'step')

  set({panel:null,task:null})
  sz.pos=[start[0]-2*Math.sin(SPAWN_YAW),start[1]-2*Math.cos(SPAWN_YAW)]
  const away=createWalker()
  away.step(1/30,yaw,pitch,.32)
  away.scanNearby(.2)
  assert.equal(getState().near,null)
  assert.equal(place(around),undefined)
  tap('KeyE')
  assert.equal(getState().panel,null)
  away.dispose()
})

test('保留原有店招、打卡和任务优先级，车辆或暂不能交互时不补店名',t=>{
  const state={pos:sz.pos}
  const around=nearbyActions(state,false)
  assert.equal(interactionPlace('shop_rest',around),'粤香楼')
  assert.equal(interactionPlace('shop_store',around),'便利店')
  assert.equal(interactionPlace('shop_wongtee',around),'花店')
  for(const id of ['home_apt','unknown','shop_mall',null])assert.equal(interactionPlace(id,around),undefined)
  const stamp={...around,stamp:true}
  assert.equal(interactionPlace(null,stamp),'打卡')
  assert.equal(interactionPlace('shop_rail',stamp),'便民店')
  for(const id of [null,'shop_rest','shop_rail'])assert.equal(interactionPlace(id,{...stamp,step:true}),undefined)
  const vehicle=nearbyActions({...state,nearVehicle:'试驾车'},false,around)
  assert.equal(interactionPlace('shop_rail',vehicle),undefined)
  const bike=nearbyActions({...state,nearVehicleState:{kind:'bicycle'}},false,vehicle)
  assert.equal(interactionPlace('shop_rail',bike),undefined)
  const {stun,respawn}=motion
  t.after(()=>Object.assign(motion,{stun,respawn}))
  for(const key of ['stun','respawn']){
    motion[key]=1
    const blocked=nearbyActions(state,false,around)
    assert.equal(interactionPlace('shop_rail',blocked),undefined)
    motion[key]=.5
    assert.equal(nearbyActions(state,false,blocked),blocked)
    motion[key]=0
    assert.equal(interactionPlace('shop_rail',nearbyActions(state,false,blocked)),'便民店')
  }
})

test('E 一次只给一个目标：只有街坊时开聊，地点更近时开地点', t => {
  const globals = { window: globalThis.window, document: globalThis.document, KeyboardEvent: globalThis.KeyboardEvent }
  const start = [...sz.pos], initial = getState()
  const walker = createWalker(), yaw = { current: SPAWN_YAW }, pitch = { current: 0 }

  // 让 E 的目标裁决能看见街坊。
  let npcTalkDispatched = false
  const win = new EventTarget()
  win.addEventListener('sz-npc-talk', () => {
    npcTalkDispatched = true
  })

  globalThis.window = win
  globalThis.document = Object.assign(new EventTarget(), {
    querySelector: () => null
  })
  globalThis.KeyboardEvent = class extends Event {
    constructor(type, options) { super(type, options); this.code = options.code }
  }

  const canvas = Object.assign(new EventTarget(), { style: {} })
  let interactions = 0
  const detach = attachFootInput({
    gl: { domElement: canvas },
    moves: walker.moves,
    spring: { reset() {} },
    camYawRef: yaw,
    pitchRef: pitch,
    onInteractRef: { current: () => { interactions++ } }
  })

  t.after(() => {
    detach()
    walker.dispose()
    Object.assign(globalThis, globals)
    sz.pos = start
    set(initial)
  })

  // 场景一：附近只有街坊，E 就是开聊。
  const releaseNear = bindPedestrians({ active: 1, walkers: [{ placed: true, x: sz.pos[0] + 0.1, z: sz.pos[1] }] })
  set({ near: null, panel: null })
  npcTalkDispatched = false
  tap('KeyE')
  assert.equal(npcTalkDispatched, true, '只有街坊时 E 应该开始交谈')
  releaseNear()

  // 场景二：地点和街坊都在，地点更近，E 给地点。
  // 站在福田站便民店门口南侧 1 个单位，店在自己身后 1 单位。
  sz.pos = [-94, -194.5]
  const releaseFar = bindPedestrians({ active: 1, walkers: [{ placed: true, x: -94, z: -193.4 }] })
  set({ near: 'shop_rail', panel: null })
  npcTalkDispatched = false
  interactions = 0
  tap('KeyE')
  assert.equal(interactions, 1, '地点更近时 E 应该开地点面板')
  assert.equal(npcTalkDispatched, false, '地点更近时 E 不能同时开聊')
  releaseFar()

  // 场景三：地点和街坊都在，街坊更近，E 给交谈。
  sz.pos = [-94, -194.5]
  const releaseClose = bindPedestrians({ active: 1, walkers: [{ placed: true, x: -94, z: -194.3 }] })
  set({ near: 'shop_rail', panel: null })
  npcTalkDispatched = false
  interactions = 0
  tap('KeyE')
  assert.equal(npcTalkDispatched, true, '街坊更近时 E 应该开始交谈')
  assert.equal(interactions, 0, '街坊更近时 E 不能同时开地点面板')
  releaseClose()

  // 场景四：驾驶中按 E 不开聊。
  const originalMode = drive.mode
  const originalVehicle = drive.vehicle
  drive.mode = 'drive'
  drive.vehicle = { kind: 'car' }

  const releaseDriving = bindPedestrians({ active: 1, walkers: [{ placed: true, x: sz.pos[0] + 0.1, z: sz.pos[1] }] })
  npcTalkDispatched = false
  interactions = 0

  tap('KeyE')
  assert.equal(npcTalkDispatched, false, '驾驶中 E 不能开聊')
  assert.equal(interactions, 0, '驾驶中 E 不能开地点面板')

  drive.mode = originalMode
  drive.vehicle = originalVehicle
  releaseDriving()

  // 场景五：骑行中按 E 只提示先靠边停车，不开聊。
  drive.bicycle = true
  const releaseBike = bindPedestrians({ active: 1, walkers: [{ placed: true, x: sz.pos[0] + 0.1, z: sz.pos[1] }] })
  npcTalkDispatched = false
  interactions = 0
  tap('KeyE')
  assert.equal(npcTalkDispatched, false, '骑行中 E 不能开聊')
  assert.equal(interactions, 0, '骑行中 E 不能开地点面板')
  drive.bicycle = false
  releaseBike()
})
