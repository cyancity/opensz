import {test} from 'node:test'
import assert from 'node:assert/strict'
import {nextMoment} from './nextMoment.js'
import {cards} from './cards.js'

function session(stops=[3,4],met=[true,false]){
  const m={id:3,partner:7,people:[{id:7,online:true}],stage:'live',chat:'live',
    stops,outing:{count:met.filter(Boolean).length,items:met.map(ok=>({met:ok,status:ok?'both':'apart'}))}}
  return {m,state:{panel:'together'},scene:'street',peerScene:'street',foreground:true,
    isCurrent:current=>current===stops}
}

test('A joint visit can suggest a local cover without sending or starting anything',()=>{
  const entries=new Map([[2,'soundwalk'],[3,'flower'],[4,'cardstage']])
  for(const [id,title] of entries){
    assert.ok(cards.some(c=>c.id===id))
    for(const first of [true,false]){
      const input=first?session([id,1]):session([1,id],[false,true])
      const record=JSON.stringify(input)
      const hint=nextMoment(input)
      assert.equal(hint.id,title)
      assert.ok(Object.isFrozen(hint))
      assert.equal(record,JSON.stringify(input))
      assert.deepEqual(Object.keys(hint).sort(),['id','line','name','solo'])
      assert.equal(nextMoment({...input,state:{panel:'phone'}}),hint)
    }
  }
  for(const order of [[3,4],[4,3]])assert.equal(nextMoment(session(order,[true,true])).id,'narrative')
  const s=session([1,2])
  assert.equal(nextMoment(s).id,'lift')
  s.scene=s.peerScene='roof'
  assert.equal(nextMoment(s).id,'deck')
  s.state.panel='phone'
  assert.equal(nextMoment(s),null)
})
test('Do not distract a player or reveal a stale meeting when context changes',()=>{
  const s=session()
  for(const change of [{busy:true},{active:{id:'flower'}},{active:{id:'teaclose'}},
    {foreground:false},{scene:'roof'},{peerScene:'away'},{scene:'away',peerScene:'away'}]){
    assert.equal(nextMoment({...s,...change}),null)
  }
  for(const field of ['task','delivery','job','portrait','ride','route','panel']){
    assert.equal(nextMoment({...s,state:{...s.state,[field]:true}}),null)
  }
  for(const obj of [{stops:s.m.stops.slice()},{choice:{}},{partner:5},{chat:'incoming'},{talkGate:true},
    {stage:'ended'},{people:[{id:7,online:true,hidden:true}]},{people:[{id:7,online:false}]},
    {voice:{unread:1}},{voice:{active:true}},{voice:{receiving:true}},{voice:{pending:true}},
    {portrait:{}},{duet:{}},{pair:{}},{outing:null},{outing:{...s.m.outing,count:2}}]){
    assert.equal(nextMoment({...s,m:{...s.m,...obj}}),null)
  }
  for(const stops of [[1,1],[2,5],[],[3],[4,3,2]])assert.equal(nextMoment(session(stops)),null)
  assert.equal(nextMoment(session([3,4],[false,false])),null)
  const both=session([3,2],[true,true])
  both.m.outing.items[0].status='apart'
  assert.equal(nextMoment(both).id,'soundwalk')
})
