import test from 'node:test'
import assert from 'node:assert/strict'
import {cardKey,chapterText,readEnding} from './firstDay.js'
import {terraceAction,terraceReply,gardens,cafeTables} from '../../../cars/terrace.js'

const here={day:1}
const store=data=>()=>({
  getItem(key){assert.equal(key,cardKey);return JSON.stringify(data)},
  setItem(){assert.fail('watching the view must not write to the notebook')},
})
const kept={stage:'finish',street:1,tree:0,cut:36,balance:50,ending:'rest'}
const rest=store({v:1,kept})
const echo=store({v:1,kept:{...kept,ending:'echo'}})
function sit(x,z) {
  const seat={x,z}
  const action=terraceAction(seat,{paid:true})
  assert.equal(action.type,'sit')
  return {...action.seat,seat}
}
function bench(){
  const [x,z,w,side=-1]=gardens[0]
  return sit(x+w*.21,z+side*1.88)
}

test('first day is an optional story, not a detour from an active journey',async()=>{
  assert.match(chapterText(null,here),/福田站/)
  assert.match(chapterText(kept,here),/免费长椅/)
  assert.match(chapterText(kept,{...here,near:'cafe'}),/车辆电梯/)
  assert.doesNotMatch(chapterText(kept,here,true),/天台/)
  for(const busy of [{day:2},{job:{}},{task:{}},{route:{}},{ride:{}},{delivery:{}}]){
    const state={...here,...busy}
    assert.equal(chapterText(kept,state),null)
    assert.equal(await terraceReply(bench(),state,null,rest),null)
  }
})

test('no reply for a draft, malformed record or unavailable storage',()=>{
  for(const data of [null,{v:2,kept},{v:1,draft:kept},{v:1,kept:{...kept,cut:1}},{v:1,kept:{...kept,stage:'mix'}}]){
    assert.equal(readEnding(store(data)),null)
  }
  assert.equal(readEnding(()=>{throw Error('denied')}),null)
  assert.equal(readEnding(()=>({getItem:()=>'{'})),null)
})

test('the two audio endings are recalled from the current slot on a public bench only',async()=>{
  assert.match(await terraceReply(bench(),here,null,rest),/车一开走/)
  assert.match(await terraceReply(bench(),here,null,echo),/深南大道/)
  const [x,z]=cafeTables[0]
  assert.equal(await terraceReply(sit(x,z+1.84),here,null,rest),null)
  assert.equal(await terraceReply(bench(),here,{},rest),null)
  assert.equal(await terraceReply(bench(),{...here,panel:'phone'},null,rest),null)
  const p=bench()
  const late=terraceReply(p,here,null,rest)
  p.seat=null
  assert.equal(await late,null)
  assert.equal(await terraceReply(p,here,null,rest),null)
})
