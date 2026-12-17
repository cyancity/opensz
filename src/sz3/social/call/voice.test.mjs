import test from 'node:test'
import assert from 'node:assert/strict'
import {mockBrowser,flush,deferred,Stream} from './fixtures.mjs'

test('Only an explicit hold requests one audio stream. Release stops capture synchronously',async t=>{
  const e=mockBrowser(t)
  const {call,events,pc,signals}=await e.connect()
  assert.equal(e.requests.length,0)
  const pending=call.startTalk()
  assert.equal(await call.startTalk(),false)
  assert.equal(await pending,true)
  assert.deepEqual(e.requests,[{audio:true,video:false}])
  const sender=pc.transceivers[0].sender,track=sender.track
  assert.equal(pc.placements[0].enabled,false,'hold until replacement is confirmed')
  assert.ok(track.enabled)
  assert.deepEqual(events.at(-1),{op:'microphone',active:true,pending:false,reason:'talking'})
  call.stopTalk()
  assert.equal(track.stopped,1)
  assert.equal(track.enabled,false)
  assert.deepEqual(events.at(-1),{op:'microphone',active:false,pending:false,reason:'released'})
  await flush()
  assert.equal(sender.track,null)
  assert.equal(signals.length,2,'adding a track needs no second negotiation')
  assert.equal(call.send({test:1}),true)
})

test('A delayed browser permission cannot reopen capture after release, hidden tab, focus loss or close',async t=>{
  const e=mockBrowser(t)
  const {call,pc,events}=await e.connect()
  for(const cancel of [call.stopTalk,()=>window.dispatchEvent(new Event('blur')),
    ()=>{document.hidden=true;document.dispatchEvent(new Event('visibilitychange'))},call.close]){
    const permission=deferred()
    e.capture=()=>permission.promise
    const hold=call.startTalk()
    assert.equal(events.at(-1).reason,'requesting')
    cancel()
    assert.equal(await hold,false)
    const stream=new Stream()
    permission.resolve(stream)
    await flush()
    assert.equal(stream.tracks[0].stopped,1)
    assert.equal(stream.tracks[0].enabled,false)
    assert.equal(pc.placements.length,0)
    document.hidden=false
  }
  assert.equal(events.filter(x=>x.active).length,0)
  assert.equal(e.requests.length,4)
  assert.equal(events.at(-1).op,'closed')
})

test('Releasing while replaceTrack is pending cannot attach an old microphone over the next press',async t=>{
  const e=mockBrowser(t)
  const {call,pc,events}=await e.connect()
  const gate=deferred()
  e.replace=track=>track&&gate.promise
  const first=call.startTalk()
  await flush()
  const stale=pc.placements[0].track
  assert.equal(stale.enabled,false)
  call.stopTalk()
  assert.equal(stale.stopped,1)
  const next=call.startTalk()
  gate.resolve()
  assert.equal(await first,false)
  assert.equal(await next,true)
  const current=pc.transceivers[0].sender.track
  assert.ok(current&&current!==stale&&current.enabled)
  assert.equal(events.filter(x=>x.active).length,1)
  current.unplug()
  assert.equal(events.at(-1).reason,'ended')
  assert.equal(current.enabled,false)
  await flush()
  assert.equal(pc.transceivers[0].sender.track,null)
})

test('Permission refusal, absent devices and sender failure never expose diagnostics or disable text',async t=>{
  const e=mockBrowser(t)
  const {call,events,pc}=await e.connect()
  e.capture=async()=>{throw new DOMException('private-device-label','NotAllowedError')}
  assert.equal(await call.startTalk(),false)
  assert.equal(events.at(-1).reason,'denied')
  e.capture=async()=>new Stream([])
  assert.equal(await call.startTalk(),false)
  assert.equal(events.at(-1).reason,'unavailable')
  const stream=new Stream()
  e.capture=async()=>stream
  e.replace=async()=>{throw Error('private-device-label')}
  assert.equal(await call.startTalk(),false)
  assert.equal(events.at(-1).reason,'failed')
  assert.equal(stream.tracks[0].stopped,1)
  assert.ok(!JSON.stringify(events).includes('private-device-label'))
  assert.ok(call.send({ok:true}))
  assert.equal(pc.channel.sent.length,1)
})

test('Autoplay recovery and local speaker mute do not acquire or toggle outgoing audio',async t=>{
  const e=mockBrowser(t)
  let attempts=0
  e.play=async()=>{attempts++;throw Error('blocked')}
  const {call,events,pc}=await e.connect()
  await flush()
  const player=e.players[0]
  assert.deepEqual(events.findLast(e=>e.op==='speaker'),{op:'speaker',blocked:true,muted:false})
  call.setMuted(true)
  assert.equal(player.muted,true)
  assert.equal(await call.resumeAudio(),false)
  assert.equal(attempts,1)
  assert.equal(e.requests.length,0)
  e.play=async()=>{attempts++}
  call.setMuted(false)
  assert.ok(await call.resumeAudio())
  assert.equal(player.muted,false)
  assert.equal(events.at(-1).blocked,false)
  assert.ok(await call.startTalk())
  const mic=pc.transceivers[0].sender.track
  call.setMuted(true)
  assert.ok(mic.enabled)
  call.close();call.close()
  assert.ok(player.paused&&player.removed)
  assert.equal(player.srcObject,null)
  assert.equal(mic.stopped,1)
  assert.equal(pc.transceivers[0].receiver.track.stopped,1)
  assert.equal(events.filter(x=>x.op==='closed').length,1)
})

test('Temporary network interruption, pagehide and hidden tabs never resume speech without a new press',async t=>{
  const e=mockBrowser(t)
  const {call,pc,events}=await e.connect()
  assert.ok(await call.startTalk())
  const first=pc.transceivers[0].sender.track
  pc.connectionState='disconnected'
  pc.onconnectionstatechange()
  assert.equal(first.stopped,1)
  assert.equal(await call.startTalk(),false)
  pc.connectionState='connected'
  pc.onconnectionstatechange()
  assert.equal(e.requests.length,1)
  assert.ok(await call.startTalk())
  const second=pc.transceivers[0].sender.track
  document.hidden=true
  document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(second.stopped,1)
  assert.equal(await call.startTalk(),false)
  document.hidden=false
  document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(e.requests.length,2)
  assert.ok(await call.startTalk())
  const third=pc.transceivers[0].sender.track
  window.dispatchEvent(new Event('pagehide'))
  assert.equal(third.stopped,1)
  assert.equal(events.at(-1).op,'closed')
  assert.equal(await call.startTalk(),false)
})
