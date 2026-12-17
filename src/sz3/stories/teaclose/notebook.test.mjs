import test from 'node:test'
import assert from 'node:assert/strict'
import {createShelf} from '../shelf.js'
import {createTea} from './notebook.js'
import {first,change,guestIndex,guests,choices,fields,caption,mismatch} from './orders.js'

const recipes = [
  {ice:'few',sugar:'half',sleeve:'bus'},
  {ice:'none',sugar:'none',sleeve:'bare'},
  {ice:'full',sugar:'usual',sleeve:'flower'},
]
function memory() {
  const data=new Map([['wallet','preserve']])
  return {data,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}
}
function setup(disk=memory(), key='one', at=()=>true, events) {
  const book=createTea({key,storage:()=>disk,here:at,events})
  const state=book.getState, draft=()=>state().draft
  const act=(k,v)=>book.act(draft(),k,v)
  function mix(i){
    for (const k of fields) assert.ok(act(k,recipes[i][k]))
  }
  return {book,state,draft,act,mix,disk}
}
function ready(i) {
  let d=first()
  for(let j=0;j<i;j++){
    d=change({...d,mix:recipes[j]},'serve')
    d=change(d,'next')
  }
  return d
}

test('三位客人共 81 种搭配逐一尝试，错一处只解释第一处，能保留其余选项改对',()=>{
  const winners=[]
  for(const [i,guest] of guests.entries()){
    const served=[]
    for(const [ice] of choices.ice)for(const [sugar] of choices.sugar)for(const [sleeve] of choices.sleeve){
      let d={...ready(i),mix:{ice,sugar,sleeve}}
      for(let round=0;round<4;round++){
        const before=d
        const a=change(d,'serve')
        if(a.reply){
          if(!round)served.push(a.served[i])
          assert.equal(a.served.length,i+1)
          assert.ok(guest.answer[a.served[i].sleeve])
          assert.equal(change(a,'serve'),null)
          assert.equal(guestIndex(a),i)
          break
        }
        assert.equal(a.served.length,i)
        assert.deepEqual(a.mix,before.mix)
        assert.equal(a.fix,mismatch(i,a.mix))
        assert.ok(guest.fixes[a.fix]?.length)
        const corrected=change(a,a.fix,recipes[i][a.fix])
        assert.equal(corrected.fix,'')
        assert.deepEqual(corrected.mix,{...before.mix,[a.fix]:recipes[i][a.fix]})
        d=corrected
        assert.ok(round<3,'不能在三处修改内交付')
      }
    }
    winners.push(served)
  }
  assert.deepEqual(winners,[[recipes[0],{...recipes[0],sleeve:'flower'}],[recipes[1]],[recipes[2]]])
  assert.equal(caption(recipes[0]),'少冰 · 半糖 · 小巴士')
})

test('每一步冷启动恢复均需手动继续，修杯、交杯和收摊都校验本人在场与当前草稿',()=>{
  let near=true
  const disk=memory(), open=()=>setup(disk,'one',()=>near)
  let b=open()
  assert.ok(b.book.start())
  assert.equal(b.act('serve'),false)
  assert.equal(b.act('close'),false)
  assert.equal(b.act('ice','other'),false)
  assert.equal(b.act('buy','tea'),false)
  const resume=()=>{
    const saved=b.draft()
    b=open()
    assert.equal(b.state().active,false)
    assert.deepEqual(b.draft(),saved)
    assert.ok(b.book.start())
    assert.equal(b.book.act(saved,'serve'),false)
  }
  for(let i=0;i<3;i++){
    for(const key of fields){
      near=false
      assert.equal(b.act(key,recipes[i][key]),false)
      near=true
      assert.ok(b.act(key,i===0&&key==='sugar'?'usual':recipes[i][key]))
      resume()
    }
    if(i===0) {
      assert.ok(b.act('serve'))
      resume()
      assert.equal(b.draft().fix,'sugar')
      assert.ok(b.act('sugar','half'))
    }
    const old=b.draft()
    near=false
    assert.equal(b.act('serve'),false)
    near=true
    assert.ok(b.act('serve'))
    assert.equal(b.book.act(old,'serve'),false)
    assert.equal(b.act('serve'),false)
    assert.equal(b.act('ice','few'),false)
    resume()
    assert.deepEqual(b.draft().served,recipes.slice(0,i+1))
    if(i<2) {
      assert.equal(b.act('close'),false)
      assert.ok(b.act('next'))
      resume()
    }
  }
  assert.equal(b.act('next'),false)
  near=false
  assert.equal(b.act('close'),false)
  near=true
  assert.ok(b.act('close'))
  assert.equal(b.act('close'),false)
  assert.deepEqual(open().state().kept,recipes)
  assert.deepEqual(JSON.parse(disk.getItem('one')),{v:1,draft:null,kept:recipes})
  assert.equal(setup(disk,'two').state().kept,null)
  assert.ok(b.book.start())
  assert.ok(b.book.pause())
  assert.deepEqual(b.state().kept,recipes)
  const stale=b.state()
  assert.ok(b.book.start())
  assert.ok(b.book.pause())
  assert.equal(b.book.forget(stale),false)
  assert.ok(b.book.forget(b.state()))
  assert.deepEqual([...disk.data],[['wallet','preserve']])
})

test('切换到另一段漫游时暂存。旧页面点击和双击不能替新页面操作',()=>{
  const disk=memory(),events=new EventTarget(), a=setup(disk,'one',()=>true,events)
  const b=setup(disk,'two')
  const shelf=createShelf([{id:'teaclose',store:a.book},{id:'other',store:b.book}])
  try {
    a.book.start()
    a.act('ice','few')
    assert.equal(shelf.current().id,'teaclose')
    const old=a.draft()
    b.book.start()
    assert.equal(a.state().active,false)
    assert.equal(shelf.current().id,'other')
    a.book.start()
    assert.equal(b.state().active,false)
    assert.equal(a.book.act(old,'sugar','half'),false)
    const next=setup(disk)
    next.book.start()
    next.act('sugar','usual')
    assert.equal(a.act('sugar','half'),false)
    assert.equal(a.state().conflict,true)
    assert.equal(a.state().active,false)
    assert.equal(a.draft().mix.sugar,'usual')
    assert.equal(shelf.current(),null)
    next.act('sleeve','bus')
    events.dispatchEvent(Object.assign(new Event('storage'),{key:'one'}))
    assert.equal(a.draft().mix.sleeve,'bus')
  } finally { shelf.dispose() }
})

test('存储受限时可走完三杯，未知版本、异常搭配或夹带数据不会覆盖原记录',()=>{
  for(const raw of [
    'broken', JSON.stringify({v:2,draft:null,kept:null}),
    JSON.stringify({v:1,draft:{...first(),peer:'text'},kept:null}),
    JSON.stringify({v:1,draft:{...first(),reply:true},kept:null}),
    JSON.stringify({v:1,draft:{...first(),fix:'ice'},kept:null}),
    JSON.stringify({v:1,draft:null,kept:[recipes[0],recipes[0],recipes[0]]}),
  ]) {
    const disk=memory()
    disk.setItem('one',raw)
    const b=setup(disk)
    assert.ok(b.state().temporary && b.state().protected)
    assert.ok(b.book.start())
    assert.ok(b.act('ice','none'))
    assert.equal(disk.getItem('one'),raw)
  }
  const unavailable=()=>{throw Error('disabled')}
  for(const d of [{getItem:unavailable},{getItem:()=>null,setItem:unavailable}]){
    const b=setup(d)
    b.book.start()
    for(let i=0;i<3;i++) {
      b.mix(i)
      assert.ok(b.act('serve'))
      assert.ok(b.act(i===2?'close':'next'))
    }
    assert.deepEqual(b.state().kept,recipes)
    assert.ok(b.state().temporary)
  }
})
