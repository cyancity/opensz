import {test} from 'node:test'
import assert from 'node:assert/strict'
import {outfits} from '../avatar/lookbook.js'
import {gestureList} from '../avatar/gestures.js'
import {createHands} from '../hand/state.js'
import {publicPose} from '../hand/publicPose.js'
import {streetPose, roofPose, blendPose, poseNames, gestureNames, carNames, rightNames} from './pose.js'

const sz = Object.freeze({pos: Object.freeze([-91.55, -195.51]), yaw:0, running:false,
  appearance:{look:null, height:178}})
const idle = Object.freeze({scene:'street', x:-91.55, y:.075, z:-195.51, yaw:0, pitch:0,
  look:0, height:178, pose:0, car:0, gesture:0, left:0, right:0})
const roof = {x:-2.5, z:4.8, yaw:.485, pitch:.106, keys:new Set(), seat:null}
const near = (a, b) => assert.ok(Math.abs(a-b) < 1e-10, `${a} != ${b}`)

function checkFrame(p) {
  assert.deepEqual(Object.keys(p).sort(), Object.keys(idle).sort())
  assert.deepEqual(JSON.parse(JSON.stringify(p)), p)
  assert.ok(Buffer.byteLength(JSON.stringify({op:'state', state:p})) <= 768)
  for (const key of Object.keys(idle).slice(1)) assert.ok(Number.isFinite(p[key]))
  for (const key of Object.keys(idle).slice(6)) assert.ok(Number.isInteger(p[key]))
}

test('协议示例与严格投影，额外字段不读取、不转发', () => {
  const extra = {get receipt(){throw Error('private')}, name:'private', phone:'private'}
  const input = Object.assign(Object.create(extra), sz, {money:123, cloth:'#abcdef', secret:extra})
  const p = streetPose(input, null, extra)
  assert.deepEqual(p, idle)
  checkFrame(p)
  assert.deepEqual(blendPose(null, {...p, private:extra}, .6), idle)
  assert.deepEqual(blendPose(p, {...p, raw:extra}, .5), idle)
})

test('公开衣装按卡号，身高取角色厘米，未指定时读预设', () => {
  assert.equal(outfits.length, 30)
  for (const {id, card, height} of outfits) {
    const p = streetPose({...sz, appearance:{look:id}})
    assert.equal(p.look, card)
    assert.equal(p.height, height)
    assert.equal(roofPose(roof, {look:id}).look, card)
  }
  assert.equal(streetPose({...sz, appearance:{look:'cycle', height:175.7}}).height, 176)
  assert.equal(roofPose(roof, {appearance:{look:'unknown'}}).look, 0)
})

test('移动、空中、滑行、硬直和乘车隐藏，脚底高只加一次', () => {
  for (const [fields, name] of [
    [{}, 'idle'], [{moving:true}, 'walk'], [{running:true}, 'run'],
    [{running:true, slide:.5}, 'slide'], [{slide:1, motion:{air:true}}, 'jump'],
    [{motion:{air:true, stun:.2}}, 'stun'], [{motion:{respawn:1}}, 'stun'],
  ]) assert.equal(poseNames[streetPose({...sz, ...fields}).pose], name)
  const s = {...sz, surface:.125, motion:{height:.25, air:true}}
  assert.equal(streetPose(s).y, .375)
  assert.equal(streetPose({...s, y:.8}).y, .8)
  const away = streetPose({...sz, ride:{}, running:true}, null, {bags:3, right:'phone'})
  assert.deepEqual(away, {...idle, scene:'away', y:0})
})

test('轮盘全部动作与自动闲置过滤，动作结束清零', () => {
  assert.deepEqual(gestureNames.slice(1, 11), gestureList.map(g => g.id))
  for (const {id} of gestureList) {
    const p = streetPose(sz, null, publicPose(null, {id}, 10))
    assert.equal(gestureNames[p.gesture], id)
    assert.equal(poseNames[p.pose], ['sit','crouch'].includes(id) ? id : 'idle')
  }
  assert.deepEqual(streetPose(sz, null, publicPose(null, {id:'stretch', auto:true}, 10)), idle)
  assert.deepEqual(streetPose(sz, null, publicPose(null, {id:null}, 10)), idle)
})

test('真手持状态只取可见袋数、杯型和手机，受手势遮挡或收起即清零', () => {
  const h = createHands()
  for (let i=0; i<6; i++) h.receive({id:'bag', name:'private'}, {order:i}, i)
  h.receive({id:'lemon', name:'private'}, {}, 10)
  const sample = (id, t=1000) => streetPose(sz, null, publicPose(h.pose, {id}, t))
  const drink = sample(null)
  assert.deepEqual(drink, {...idle, left:5, right:3})
  assert.equal(sample('wave').right, 0)
  assert.equal(sample('wave').left, 5)
  assert.deepEqual(sample('heart'), {...idle, gesture:3})
  assert.equal(sample('crouch').left, 0)
  assert.ok(h.use('phone', 1200))
  assert.deepEqual(sample(null, 1250), {...idle, left:5, right:1, gesture:16})
  assert.ok(h.use('photo', 1800))
  assert.equal(sample(null, 1850).gesture, 17)
  assert.deepEqual(sample(null, 3000), {...idle, left:5, right:1})
  h.hide(true)
  assert.deepEqual(sample(null, 3100), idle)
})

test('公开手持动作和右手物品编号固定，未知值不当作物品或袋数', () => {
  for (const [i, action] of ['receive','lift','sip','shake','eat','phone','photo'].entries()) {
    const right = ['phone','photo'].includes(action) ? 'phone' : 'coffee'
    const p = streetPose(sz, null, {action, bags:2, right})
    assert.equal(p.gesture, 11+i)
    assert.equal(p.left, action==='eat' ? 0 : 2)
  }
  for (const right of ['tea','lemon','coffee','phone']) {
    assert.equal(rightNames[streetPose(sz, null, {right}).right], right)
  }
  assert.deepEqual(streetPose(sz, null, {bags:6, right:'unknown', gesture:'browse', action:'other'}), idle)
})

test('车辆与摩托用公开编号，试驾副本按 spec，驾驶时不带手持或表情', () => {
  const v = {x:15, z:-20, y:1, groundY:.125, yaw:Math.PI*4, kind:'car',
    model:{id:'gpt-992-gt3', url:'private'}, id:'private'}
  const p = streetPose(sz, v, {gesture:'wave', bags:3})
  assert.deepEqual(p, {...idle, x:3, z:-4, y:.325, pose:7, car:5})
  assert.equal(streetPose(sz, {...v, spec:{id:'city-crossover'}}).car, 2)
  for (const id of carNames.slice(1, 13)) assert.equal(carNames[streetPose(sz, {id}).car], id)
  assert.equal(streetPose(sz, {kind:'car', id:'private'}).car, 1)
  assert.equal(streetPose(sz, {kind:'moto'}).car, 10)
  assert.deepEqual(streetPose(sz, null), idle)
})

test('天台米制坐标、镜头方向、按键抵消、面板和座位返回点', () => {
  const keys = new Set(['KeyW'])
  const style = {appearance:{look:'cycle', height:185}}
  const p = roofPose({...roof, keys}, style)
  assert.deepEqual(p, {...idle, scene:'roof', x:-2.5, y:0, z:4.8, yaw:Math.PI-.485,
    pitch:.106, look:29, height:185, pose:1})
  assert.equal(roofPose({...roof, keys}, {...style, panel:'display'}).pose, 0)
  keys.add('KeyS')
  assert.equal(roofPose({...roof, keys}, style).pose, 0)
  keys.add('KeyD')
  const seated = {...roof, keys, yaw:Math.PI/2, seat:{x:12, z:10, yaw:0}}
  const sit = roofPose(seated, style, {bags:3, right:'phone'})
  assert.deepEqual(sit, {...p, yaw:Math.PI/2, pose:6, gesture:10, right:1})
  assert.equal(roofPose(seated, style, {bags:2, action:'lift'}).left, 2)
  checkFrame(sit)
})

test('异常与越界数值不会变成 JSON null、自由文本或非法枚举', () => {
  const p = streetPose({...sz, pos:[-4000, 4000], y:500, yaw:Infinity, pitch:-3,
    appearance:{height:250, look:'private'}})
  assert.deepEqual(p, {...idle, x:-3000, y:300, z:3000, pitch:-1.6, height:205})
  const r = roofPose({...roof, x:30, z:-21, y:-2, pitch:3}, {height:0})
  assert.deepEqual([r.x,r.y,r.z,r.pitch,r.height], [22,-1,-16,1.6,140])
  const bad = blendPose(null, {...idle, scene:'unknown', x:NaN, y:'1', z:null, yaw:Infinity,
    pitch:[], look:30, pose:9, height:-Infinity, gesture:32, right:13, car:33, left:1.5}, 1)
  assert.deepEqual(bad, {...idle, scene:'away', x:0, y:0, z:0, height:180})
  for (const frame of [p, r, bad]) checkFrame(frame)
  for (const [i, list] of [poseNames, gestureNames, carNames, rightNames].entries()) {
    assert.ok(Object.isFrozen(list))
    assert.equal(list.length, [9,32,33,13][i])
  }
})

test('插值双向跨过 ±π，位置俯仰连续，离散字段立即更新，不修改源对象', () => {
  const a = Object.freeze({...idle, yaw:Math.PI-.1, pitch:-.3})
  const b = Object.freeze({...idle, yaw:-Math.PI+.1, pitch:.5,
    x:a.x+1, y:a.y+.2, z:a.z-1, pose:2, look:29, left:3, height:190})
  const mid = blendPose(a, b, .5)
  near(Math.abs(mid.yaw), Math.PI)
  near(mid.x, a.x+.5)
  near(mid.y, a.y+.1)
  near(mid.z, a.z-.5)
  near(mid.pitch, .1)
  assert.deepEqual([mid.pose,mid.look,mid.left,mid.height], [2,29,3,190])
  near(blendPose(b,a,.25).yaw, -Math.PI+.05)
  assert.equal(blendPose(a,b,-1).x, a.x)
  assert.deepEqual(blendPose(a,b,2), b)
  checkFrame(mid)
})

test('初帧、跨场景、上下车、隐藏和三维大跳都直接采用新帧', () => {
  const r = roofPose(roof)
  for (const [from,to] of [
    [null,idle], [idle,{...idle,x:idle.x+2.01}], [idle,{...idle,y:3}],
    [r,{...r,z:r.z-4.01}], [{...r,scene:'street',x:0},r],
    [{...idle,car:1,pose:7,x:idle.x+1},idle],
    [idle,{...idle,scene:'away',z:0}],
  ]) {
    const target = Object.freeze({...to, private:true})
    const result = blendPose(from, target, .1)
    assert.deepEqual(result, to)
    assert.notEqual(result, target)
  }
})
