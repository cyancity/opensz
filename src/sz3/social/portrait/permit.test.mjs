import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createPortrait} from './permit.js'

function pair(){
  const local={time:3000,tick:0,here:true},messages=[]
  let n=1
  function side(){
    const x={view:null,notes:[],sent:[]}
    const control=createPortrait({now:()=>local.time,clock:()=>local.tick,near:()=>local.here,
      next:()=>n++,notify:(v,note)=>{x.view=v;if(note)x.notes.push(note)},
      send:packet=>{
        if(x.fail)return false
        assert.deepEqual(Object.keys(packet),['op','value'])
        assert.equal(packet.op,'portrait')
        assert.equal(packet.value.length,4)
        assert.ok(packet.value.every(Number.isSafeInteger))
        messages.push([x,packet.value])
        x.sent.push(packet.value)
        return true
      }})
    return Object.assign(x,control)
  }
  const a=side(),b=side()
  function deliver(){
    let i=0
    while(messages.length){
      if(++i>20)throw Error('loop')
      const [from,p]=messages.shift()
      ;(from===a?b:a).receive(p)
    }
  }
  function allow(){
    assert.equal(a.ask(),true)
    deliver()
    assert.equal(b.view.mode,'incoming')
    assert.equal(b.accept(b.view),true)
    deliver()
    assert.equal(a.view.mode,'ready')
    return a.view
  }
  return {a,b,deliver,local,allow}
}

test('双方提示区分合影相机和等待快门，同意本身不会拍照',()=>{
  const {a,b,allow}=pair()
  allow()
  assert.match(b.notes[0],/同行图标.*回应/)
  assert.match(a.notes.at(-1),/朋友同意.*同行图标.*打开合影相机/)
  assert.doesNotMatch(a.notes.at(-1),/打开手机/)
  assert.match(b.notes.at(-1),/一张.*等朋友按快门.*同行撤回.*断网.*延迟/)
  assert.deepEqual(a.sent.map(p=>p[0]),[1])
  assert.deepEqual(b.sent.map(p=>p[0]),[2])
})

test('持续确认下仍在同意后第 24 秒到期，下一张须重新同意',()=>{
  const {a,b,deliver,local,allow}=pair()
  const shot=allow()
  assert.equal(shot.until,local.time+24000)
  assert.equal(b.view.until,shot.until)
  function advance(ms){
    local.tick+=ms
    local.time+=ms
  }
  for(let i=0;i<29;i++){
    advance(800)
    b.expire()
    deliver()
  }
  advance(799)
  assert.ok(a.allowed(shot))
  advance(1)
  assert.equal(a.expose(shot),false)
  deliver()
  assert.equal(b.view,null)
  assert.ok(a.ask())
  deliver()
  assert.equal(a.expose(a.view),false)
  assert.ok(b.accept(b.view))
  deliver()
  assert.equal(a.expose(shot),false)
  assert.ok(a.expose(a.view))
})

test('街拍只允许申请方按下一次快门，响应方只看见邀请和结束',()=>{
  const {a,b,deliver,allow}=pair()
  const shot=allow()
  assert.equal(b.view.mode,'joined')
  assert.equal(b.expose(b.view),false)
  assert.equal(a.expose({...shot}),false)
  assert.equal(a.expose(shot),true)
  assert.equal(a.expose(shot),false)
  deliver()
  assert.equal(a.view,null)
  assert.equal(b.view,null)
  assert.deepEqual(a.sent.map(p=>p[0]),[1,4])
  assert.deepEqual(b.sent.map(p=>p[0]),[2])
})

test('沉默、过期、伪造编号、过期按钮及被重放的邀请均不允许拍摄',()=>{
  const {a,b,deliver,local}=pair()
  assert.ok(a.ask());deliver()
  const waiting=b.view
  assert.equal(b.accept({...waiting}),false)
  assert.equal(a.allowed(a.view),false)
  for(const p of [[],null,[2,1,3000,0],[2,1,3000,Infinity],[2,1,3000,90000],
    [2,2,3000,20000],[2,1,3001,20000],[2,1,3000,20000,'more']])a.receive(p)
  assert.equal(a.view.mode,'asking')
  local.tick+=15001
  assert.equal(b.accept(waiting),false)
  deliver()
  assert.equal(a.view,null)
  b.receive(a.sent[0])
  assert.equal(b.view,null)
})

test('同意后对方撤回、断连或离开附近，连已打开的镜头都不可用',()=>{
  for(const mode of ['distance','clock','wall','cancel','leave']){
    const {a,b,deliver,local,allow}=pair()
    const shot=allow()
    if(mode==='clock')local.tick+=24001
    if(mode==='wall')local.time+=24001
    if(mode==='distance')local.here=false
    if(mode==='cancel')b.cancel()
    if(mode==='leave')a.close()
    deliver()
    assert.equal(a.expose(shot),false)
    assert.equal(a.view,null)
  }
})

test('取消、两人同时发邀请、通话拥堵均不会暗中同意',()=>{
  const {a,b,deliver,local}=pair()
  assert.ok(a.ask());assert.ok(b.ask())
  deliver()
  assert.equal(a.view.mode,'asking')
  assert.equal(b.view.mode,'asking')
  assert.equal(a.accept(a.view),false)
  a.cancel();b.cancel();deliver()
  a.fail=true
  local.tick+=4000
  assert.equal(a.ask(),false)
  a.fail=false
  assert.ok(a.ask());deliver()
  b.fail=true
  assert.equal(b.accept(b.view),false)
  assert.equal(b.view,null)
  assert.equal(a.expose(a.view),false)
})
