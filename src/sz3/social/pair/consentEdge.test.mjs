import test from 'node:test'
import assert from 'node:assert/strict'
import {bindDriveInput, keys, wasPressed} from '../../../drive/input.js'
import {createCircle} from '../circle.js'
import {streetHost} from './host.js'
import {ASK, YES, FRAME, END} from './wire.js'

const parked = {scene:'street', x:0, y:0, z:0, yaw:0, pitch:0, look:1, height:170,
  pose:7, car:1, gesture:0, left:0, right:0}
const pedestrian = {...parked, x:1, pose:0, car:0}
const pitch = -Math.atan2(.83 - .235, 1.5 * 1.68)
const camera = {position:{x:0, y:.83, z:1.68}, fov:55,
  quaternion:{x:Math.sin(pitch/2), y:0, z:0, w:Math.cos(pitch/2)}}

// Both ends use the real circle, presence, host, lobby and session. Only the
// invitation codec, transport and local street callbacks are in memory.
async function link(t) {
  let ms = 0
  const now = () => 100000 + ms
  const vehicle = {kind:'car', id:'city-hatch', x:0, y:0, z:0, groundY:0, yaw:0,
    condition:100, speed:0, vx:0, vz:0, yawRate:0}
  function side(driver) {
    const local = {hp:100, panel:null}
    const events = [], sent = []
    const ride = streetHost({
      read:() => local, safe:() => true, blocked:() => false,
      choosing:() => !!local.wheel, pausedByMenu:v => local.wheel && v===vehicle,
      drive:driver ? {mode:'drive', vehicle, carView:'near'} : {mode:'walk'},
      walking:() => ({...driver ? parked : pedestrian}),
      enter(){ local.panel = 'scenic'; events.push('enter') },
      leave(){ local.panel = null; events.push('leave') },
      stalled:value => events.push(value),
    })
    const end = {local, events, sent, ride}
    function call({onEvent}) {
      end.emit = onEvent
      return {
        offer:async () => ({type:'offer'}), answer:async () => ({type:'answer'}),
        accept:async () => true, close(){}, stopTalk(){}, setMuted(){},
        send(packet){ sent.push(structuredClone(packet)); return true },
      }
    }
    const exchange = {generate:() => 'invite', encode:async data => data,
      decode:async data => data}
    end.c = createCircle({call, ride, now, monotonic:() => ms, exchange})
    t.after(() => end.c.leave())
    return end
  }
  const d = side(true), g = side(false)
  await d.c.make(1, false)
  await g.c.make(2, false, d.c.read().invite)
  await d.c.complete(g.c.read().invite)
  for (const end of [d,g]) end.emit({op:'open'})
  function deliver(from, to) {
    for (const value of from.sent.splice(0)) to.emit({op:'data', value})
  }
  function publish(guest = pedestrian) {
    d.c.publish(parked)
    g.c.publish(guest)
    deliver(d,g)
    deliver(g,d)
  }
  const advance = n => { ms += n; d.c.expire(); g.c.expire() }
  publish()
  assert.equal(d.c.pair.canInvite(), false)
  advance(600)
  assert.equal(d.c.pair.canInvite(), true)
  function offer() {
    assert.ok(d.c.pair.ask())
    assert.equal(d.sent[0].value[1], ASK)
    deliver(d,g)
    const card = g.c.read().pair
    assert.equal(card.phase, 'offered')
    return card
  }
  function board() {
    const card = offer()
    assert.equal(g.c.pair.accept({...card}), false)
    assert.ok(g.c.pair.accept(card))
    assert.equal(g.sent[0].value[1], YES)
    assert.equal(g.local.panel, null)
    deliver(g,d)
    assert.ok(d.c.pair.capture(camera, vehicle, 'near'))
    assert.equal(d.sent[0].value[1], FRAME)
    deliver(d,g)
    deliver(g,d)
    assert.equal(d.c.read().pair.phase, 'driving')
    assert.equal(g.c.pair.sample().seq, 1)
    assert.equal(g.local.panel, 'scenic')
  }
  return {d,g,advance,publish,offer,board,deliver,vehicle}
}

for(const onboard of [false,true]){
  test('司机开轮盘冻结踏板，已有同车与邀请不丢失，真实暂停仍撤回 · '+onboard,async t=>{
    const {d,g,advance,offer,board,deliver,vehicle}=await link(t)
    if(onboard)board()
    else offer()
    const before=d.c.read().pair
    vehicle.paused=true
    d.local.wheel=true
    advance(110)
    assert.deepEqual(d.c.read().pair,before)
    if(onboard){
      assert.ok(d.c.pair.capture(camera,vehicle,'near'))
      assert.equal(d.sent.at(-1).value[1],FRAME)
      assert.equal(d.sent.at(-1).value.length,21)
      deliver(d,g)
      assert.equal(g.c.read().pair.phase,'riding')
    }
    d.local.wheel=false
    advance(20)
    assert.equal(d.c.read().pair,null)
    assert.equal(d.sent.at(-1).value[1],END)
    deliver(d,g)
    assert.equal(g.c.read().pair,null)
  })
}

test('上车前婉拒，旧卡不能重开或发送同意', async t => {
  const {d,g,offer,deliver} = await link(t)
  const card = offer()
  assert.ok(g.c.pair.stop(card))
  assert.equal(g.c.pair.accept(card), false)
  assert.deepEqual(g.sent.map(p => p.value[1]), [END])
  deliver(g,d)
  assert.equal(d.c.read().pair, null)
  assert.deepEqual(g.events, [])
})

for (const reason of ['away','interrupted','failed','timeout']) {
  test('副驾仅发布离场，清除卡顿并交还控制一次 · ' + reason, async t => {
    const {g,board,advance} = await link(t)
    board()
    const card = g.c.read().pair
    g.c.publish(pedestrian)
    assert.equal(g.sent[0].op, 'state')
    const {scene,x,y,z,look} = g.sent[0].value
    assert.deepEqual([scene,x,y,z,look], ['away',0,0,0,0])
    g.ride.lag(true)
    if (reason === 'timeout') advance(2000)
    else if (reason === 'away') { g.c.away(); g.c.foreground() }
    else g.emit({op:reason})
    assert.equal(g.c.read().pair, null)
    assert.equal(g.c.pair.stop(card), false)
    assert.equal(g.c.pair.sample(), null)
    assert.equal(g.local.panel, null)
    assert.deepEqual(g.events, ['enter',true,false,'leave'])
  })
}

test('单边恢复后静止同伴重新可见，同车中断后旧授权失效，必须重新邀请', async t => {
  const {d,g,advance,publish,board,offer} = await link(t)
  d.emit({op:'interrupted'})
  assert.equal(d.c.position(2), null)
  d.emit({op:'resumed'})
  assert.equal(d.c.read().chat, 'live')
  assert.equal(g.c.read().chat, 'live')
  assert.equal(d.c.pair.canInvite(), false)
  for (let i = 0; i < 30; i++) { advance(100); publish() }
  assert.deepEqual(d.c.position(2), [1,0])
  assert.deepEqual(g.c.position(1), [0,0])
  assert.ok(d.c.pair.canInvite())
  board()
  const old = d.c.read().pair
  g.emit({op:'interrupted'})
  g.emit({op:'resumed'})
  publish()
  assert.equal(d.c.read().pair, null)
  assert.equal(g.c.read().pair, null)
  assert.equal(d.c.pair.stop(old), false)
  assert.equal(g.c.pair.sample(), null)
  advance(3000)
  publish()
  assert.equal(d.c.pair.canInvite(), false)
  advance(600)
  assert.ok(d.c.pair.canInvite())
  assert.notEqual(offer().id, old.id)
  d.emit({op:'data', value:{op:'pair', value:[1, YES, old.id, old.born, 42]}})
  assert.equal(d.c.read().pair.phase, 'asking')
})

// Observe the capture boundary only. Node has no JSX, focus or native clicks.
test('驾驶捕获先于副驾快捷键，F 已被消费，话筒空格同时置手刹', () => {
  const host = new EventTarget()
  const unbind = bindDriveInput(host)
  const observed = []
  host.addEventListener('keydown', e => observed.push([e.code,e.defaultPrevented]), true)
  try {
    for (const code of ['KeyF','Escape','Space']) {
      host.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}), {code}))
    }
    assert.deepEqual(observed, [['KeyF',true],['Escape',false],['Space',true]])
    assert.equal(wasPressed('KeyF'), true)
    assert.equal(keys.handbrake, true)
  } finally {
    host.dispatchEvent(new Event('sz-controls-release'))
    unbind()
  }
})
