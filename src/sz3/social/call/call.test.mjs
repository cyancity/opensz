import test from 'node:test'
import assert from 'node:assert/strict'
import {mockBrowser,desc,candidate,relay,local,flush} from './fixtures.mjs'

test('Room mode negotiates the same sendrecv audio section and a single ordered channel without capture',async t=>{
  const e=mockBrowser(t)
  const a=e.make(),b=e.make({initiator:false})
  await b.call.start()
  assert.equal(e.peers[0].transceivers.length,0)
  assert.equal(a.call.send({kind:1}),false)
  assert.equal(await a.call.startTalk(),false)
  await a.call.start()
  assert.deepEqual(a.signals.map(s=>s.type),['offer','candidate'])
  await b.call.receive(a.signals[1])
  assert.equal(e.peers[0].ice.length,0)
  await b.call.receive(a.signals[0])
  assert.equal(e.peers[0].ice.length,1)
  assert.deepEqual(b.signals.map(s=>s.type),['answer','candidate'])
  for(const signal of b.signals)await a.call.receive(signal)
  for(const pc of e.peers){
    assert.deepEqual(pc.settings.iceServers,[])
    assert.equal(pc.transceivers.length,1)
    assert.equal(pc.transceivers[0].direction,'sendrecv')
    assert.equal(pc.transceivers[0].sender.track,null)
    pc.open()
    assert.equal(pc.channel.ordered,true)
  }
  assert.equal(e.requests.length,0)
  assert.ok(a.events.some(x=>x.op==='open')&&b.events.some(x=>x.op==='open'))
  assert.ok(a.call.send({op:'preset',value:4}))
  e.peers[0].channel.receive(e.peers[1].channel.sent[0])
  assert.deepEqual(b.events.at(-1),{op:'data',value:{op:'preset',value:4}})
  assert.equal(a.signals.length,2)
})

test('Manual offer and answer wait for all ICE, do not trickle and reject an empty or cancelled gathering',async t=>{
  const e=mockBrowser(t)
  const a=e.make({manual:true}),b=e.make({manual:true,initiator:false})
  e.delayGather=true
  const pending=a.call.offer()
  await flush()
  const first=e.peers[0]
  assert.equal(first.iceGatheringState,'gathering')
  assert.equal(a.signals.length,0)
  first.complete()
  const offer=await pending
  assert.deepEqual(offer,desc('offer',local))
  e.delayGather=false
  const answer=await b.call.answer(offer)
  assert.deepEqual(answer,desc('answer',local))
  assert.ok(await a.call.accept(answer))
  assert.equal(b.signals.length,0)
  assert.equal(e.requests.length,0)
  e.line=''
  const missing=e.make({manual:true})
  await assert.rejects(missing.call.offer(),{code:'candidates'})
  assert.equal(missing.events.at(-1).op,'failed')
  e.delayGather=true
  const cancelled=e.make({manual:true})
  const waiting=cancelled.call.offer()
  await flush()
  cancelled.call.close()
  await assert.rejects(waiting,{code:'closed'})
  assert.deepEqual(cancelled.events,[{op:'closed'}])
})

test('Strict relay policy fails closed on missing TURN, direct candidates and exposed related addresses',async t=>{
  const e=mockBrowser(t)
  const config={iceTransportPolicy:'relay',iceServers:[{urls:['turn:relay.invalid:3478']}]}
  const noServer=e.make({config:{iceTransportPolicy:'relay'}})
  await assert.rejects(noServer.call.start(),{code:'turn'})
  assert.equal(e.peers.length,0)
  const localOnly=e.make({config})
  await assert.rejects(localOnly.call.start(),{code:'relay'})
  assert.equal(localOnly.signals.length,0)
  assert.deepEqual(localOnly.events,[{op:'failed',reason:'relay'}])
  e.line=relay
  const secure=e.make({config,manual:true})
  const offer=await secure.call.offer()
  assert.ok(offer.sdp.includes(' typ relay '))
  await assert.rejects(secure.call.accept(desc('answer',local)),{code:'relay'})
  for(const bad of [relay.replace('0.0.0.0','192.0.2.8'),relay.replace('rport 0','rport 99')]){
    const peer=e.make({config})
    await peer.call.start()
    await assert.rejects(peer.call.receive(candidate(bad)),{code:'relay'})
    assert.equal(peer.events.at(-1).op,'failed')
  }
})

test('Wrong media, unsolicited channels and signaling exceptions close once without exposing raw details',async t=>{
  const e=mockBrowser(t)
  const b=e.make({initiator:false})
  const video=desc()
  video.sdp=video.sdp.replace('m=audio','m=video')
  await assert.rejects(b.call.receive(video),{code:'media'})
  assert.equal(e.requests.length,0)
  const a=e.make({sendSignal(){throw Error('sensitive-fixture')}})
  await assert.rejects(a.call.start(),{message:'transport'})
  assert.deepEqual(a.events,[{op:'failed',reason:'transport'}])
  const c=await e.connect()
  c.pc.ondatachannel({channel:{label:'unexpected',close(){}}})
  assert.deepEqual(c.events.at(-1),{op:'failed',reason:'channel'})
  c.call.close()
  assert.equal(c.events.filter(x=>x.op==='failed'||x.op==='closed').length,1)
  assert.equal(await c.call.receive(candidate()),false)
})

test('Remote user hangup closes once, without hiding other SCTP or channel failures',async t=>{
  const e=mockBrowser(t)
  for(const [state,cause,expected] of [
    ['closing',12,'closed'],['closed',12,'closed'],['open',12,'failed'],
    ['closing',13,'failed'],['closed',null,'failed'],
  ]){
    const {pc,events,call}=await e.connect()
    const channel=pc.channel
    channel.readyState=state
    const lateClose=channel.onclose
    channel.onerror({error:{sctpCauseCode:cause}})
    lateClose()
    call.close()
    assert.deepEqual(events.filter(event=>['closed','failed'].includes(event.op)),
      [expected==='closed'?{op:'closed'}:{op:'failed',reason:'channel'}])
    assert.equal(pc.connectionState,'closed')
    assert.equal(call.send({test:1}),false)
  }
  const beforeOpen=e.make()
  await beforeOpen.call.start()
  const early=e.peers.at(-1).channel
  early.readyState='closing'
  early.onerror({error:{sctpCauseCode:12}})
  assert.deepEqual(beforeOpen.events,[{op:'failed',reason:'channel'}])
})

test('Only bounded JSON objects over the open data channel are accepted. No offline queue exists',async t=>{
  const e=mockBrowser(t)
  const {call,pc,events,signals}=await e.connect()
  const circular={}
  circular.self=circular
  for(const invalid of [null,true,[],'x',new Uint8Array(1),new ArrayBuffer(8),{x:'字'.repeat(3000)},circular,{x:1n}]){
    assert.equal(call.send(invalid),false)
  }
  pc.channel.bufferedAmount=65535
  assert.equal(call.send({}),false)
  pc.channel.bufferedAmount=0
  for(const invalid of ['[]','null','1','bad-json',new ArrayBuffer(8),JSON.stringify({x:'字'.repeat(3000)})]){
    pc.channel.receive(invalid)
  }
  assert.equal(events.filter(x=>x.op==='data').length,0)
  assert.equal(pc.channel.sent.length,0)
  assert.equal(signals.length,2)
  pc.channel.close()
  assert.equal(call.send({}),false)
  assert.equal(pc.connectionState,'closed')
  assert.equal(events.at(-1).op,'closed')
})
