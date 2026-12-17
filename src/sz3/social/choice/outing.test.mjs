import test from 'node:test'
import assert from 'node:assert/strict'
import {createOuting} from './outing.js'
import {cardFor} from './cards.js'
import {gestureNames} from '../pose.js'

function at(id,more={}) {
  const [x,z]=cardFor(id).pos
  return {scene:'street',pose:0,car:0,gesture:0,x,z,y:.075,...more}
}
function start() {const x=createOuting();x.reset([3,4]);return x}

test('two real approaches, reverse order, linger instead of crossing and no repeating notices',()=>{
  const x=start(),a=at(3),b=at(4)
  let event=x.sample(a,b,100)
  assert.deepEqual(event.view.items.map(i=>i.status),['self','peer'])
  assert.equal(event.view.count,0)
  assert.equal(x.sample(a,b,300),null)
  assert.equal(x.sample(b,b,600).view.items[1].status,'both')
  assert.equal(x.sample(b,b,1799),null)
  event=x.sample(b,b,1800)
  assert.equal(event.view.count,1)
  assert.match(event.line,/会展散步/)
  assert.equal(x.sample(b,b,3300),null)
  assert.equal(x.sample(a,b,3900).line,'')
  x.sample(a,a,4600)
  event=x.sample(a,a,6000)
  assert.equal(event.view.count,2)
  assert.match(event.line,/票根/)
  assert.ok(Object.isFrozen(event.view.items[0]))
  assert.equal(x.sample(a,a,7000),null)
  x.reset([3,4])
  assert.equal(x.sample(a,a,9000).view.count,0)
  x.reset(null)
  assert.equal(x.sample(a,a,18000),null)
})

test('a drive-by, jump, trip in progress, other level or different scene cannot complete a stop',()=>{
  const a=at(3)
  for (const edit of [{pose:7,car:1},{pose:8},{pose:3},{pose:1},{pose:2},{gesture:30},
    {gesture:31},{y:.66},{scene:'roof'},{scene:'away'},{x:a.x+2.85},{x:a.x+1.65}]) {
    const b=at(3,edit)
    for(const [me,peer] of [[a,b],[b,a]]) {
      const x=start()
      x.sample(a,a,1)
      assert.equal(x.sample(me,peer,801).view.count,0)
      assert.equal(x.sample(me,peer,8031),null)
      assert.equal(x.sample(a,a,8500).view.count,0)
      assert.equal(x.sample(a,a,9700).view.count,1)
    }
  }
  const y=start()
  const first=y.sample(null,null,9)
  assert.deepEqual(first.view.items.map(i=>i.status),['',''])
  assert.equal(y.sample(a,null,1400).view.items[0].status,'self')
  assert.equal(y.sample(null,a,3900).view.items[0].status,'peer')
  assert.equal(y.sample(at(3,{y:.31}),at(3,{y:-.05}),4500).view.items[0].status,'apart')
})

test('a bench counts, greetings can be asynchronous but not from a previous meeting',()=>{
  const a=at(3,{pose:6}),b=at(3)
  const wave=at(3,{gesture:gestureNames.indexOf('wave')})
  const heart=at(3,{gesture:gestureNames.indexOf('heart')})
  const x=start()
  x.sample(a,b,0)
  assert.equal(x.sample(a,b,1200).view.count,1)
  assert.equal(x.sample(a,wave,1800).view.items[0].wave,2)
  assert.equal(x.sample(a,b,5300),null)
  const hello=x.sample(heart,b,7370)
  assert.equal(hello.view.items[0].greeted,true)
  assert.equal(hello.view.items[1].greeted,false)
  assert.equal(x.sample(heart,wave,8600),null)
  for (const move of [false,true]) {
    const y=start()
    y.sample(wave,b,0)
    if (move) y.sample(a,at(4),1500)
    y.sample(a,heart,move?1800:9002)
    y.sample(a,b,10000)
    const result=y.sample(wave,b,21000)
    assert.equal(result.view.items[0].met,true)
    assert.equal(result.view.items[0].greeted,false)
  }
})

test('two clicks seen on the first frame are retained just until both have stayed',()=>{
  const x=start()
  const atGate=at(4), salute=at(4,{gesture:gestureNames.indexOf('clap')})
  assert.equal(x.sample(salute,salute,0).view.count,0)
  const result=x.sample(atGate,atGate,1200)
  assert.equal(result.view.items[1].greeted,true)
  assert.equal(result.view.count,1)
  assert.equal(x.sample(atGate,atGate,1890),null)
})
