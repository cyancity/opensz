import test from 'node:test'
import assert from 'node:assert/strict'
import {bindCursor} from './cursorSession.js'
import {bindQuickInput,isQuickOpen} from './input.js'

// React may only change the projecting wrapper's class, or mount and
// unmount the wheel in one turn. No DOM observation is promised here.
function setup(t,{inputFirst=false,locked=true}={}){
  const win=new EventTarget(),doc=win.document=new EventTarget()
  const frames=new Map()
  const s={panel:false,focused:true,requests:0,exits:0,open:false}
  const wheel={contains:n=>n===wheel,close(){}}
  const canvas={isConnected:true,dataset:{},requestPointerLock(){
    s.requests++
    if(s.denied)throw Error('activation required')
    doc.pointerLockElement=canvas
    change()
  }}
  let frameId=0
  win.MutationObserver=class{observe(){}disconnect(){}}
  win.requestAnimationFrame=fn=>{frames.set(++frameId,fn);return frameId}
  win.cancelAnimationFrame=id=>frames.delete(id)
  const flush=()=>{
    const pending=[...frames.values()]
    frames.clear()
    for(const fn of pending)fn()
  }
  const change=()=>doc.dispatchEvent(new Event('pointerlockchange'))
  const unlock=()=>{doc.pointerLockElement=null;change()}
  Object.assign(doc,{body:{classList:{contains:()=>false}},querySelector:()=>s.panel,
    hasFocus:()=>s.focused,pointerLockElement:locked?canvas:null,exitPointerLock(){
      s.exits++
      if(s.late)return
      doc.pointerLockElement=null
      if(!s.delayed)change()
    }})
  function fire(type,props={},target=canvas){
    const event=Object.assign(new Event(type,{cancelable:true}),{
      clientX:400,clientY:320,button:1,pointerType:'mouse',pointerId:12,...props})
    Object.defineProperty(event,'target',{value:target})
    win.dispatchEvent(event)
    return event.defaultPrevented
  }
  function middle(){fire('pointerdown');fire('pointerup')}
  function escape(){fire('keydown',{key:'Escape',code:'Escape'})}
  function input(){return bindQuickInput(win,{
    canvas:()=>canvas,mode:()=> 'walk',allowed:()=>true,release(){},wheel:()=>wheel,
    changed:open=>{s.open=open},radial:{items:()=>[],aim(){},choose:assert.fail},
  })}
  let controls
  if(inputFirst)controls=input()
  const cursor=bindCursor(win,canvas,{panel:()=>s.panel,phone:()=>false,reset(){},paused:isQuickOpen})
  if(!inputFirst)controls=input()
  t.after(()=>{cursor.dispose();controls.dispose();assert.equal(isQuickOpen(),false)})
  return Object.assign(s,{win,doc,canvas,cursor,controls,fire,middle,escape,flush,change,unlock,frames})
}

test('复焦首帧前 Esc 同步撤销恢复帧，后续复焦也不再锁鼠',t=>{
  const s=setup(t)
  s.focused=false
  s.fire('blur',{},s.win)
  s.flush()
  assert.equal(s.doc.pointerLockElement,null)
  s.focused=true
  s.fire('focus',{},s.win)
  assert.equal(s.frames.size,1)
  s.escape()
  assert.equal(s.frames.size,0)
  s.flush()
  s.fire('blur',{},s.win)
  s.fire('focus',{},s.win)
  s.flush()
  assert.equal(s.requests,0)
  assert.equal(s.canvas.dataset.resume,undefined)
})

test('复焦时面板仍打开，Esc 留给面板，关闭后正常恢复一次',t=>{
  const s=setup(t)
  s.fire('blur',{},s.win)
  s.panel=true
  s.fire('focus',{},s.win)
  assert.equal(s.fire('keydown',{key:'Escape'}),false)
  s.flush()
  assert.equal(s.requests,0)
  s.panel=false
  s.cursor.sync()
  s.flush()
  assert.equal(s.requests,1)
  assert.equal(s.doc.pointerLockElement,s.canvas)
})

for(const inputFirst of [true,false]){
  const order=inputFirst?'轮盘先监听':'场景先监听'
  test(order+' · 首次 Esc 关闭轮盘，恢复帧前第二次 Esc 才放弃锁鼠',t=>{
    const s=setup(t,{inputFirst})
    s.middle()
    s.escape()
    assert.ok(!s.open)
    assert.equal(s.frames.size,1)
    s.fire('keydown',{key:'Escape',repeat:true})
    assert.equal(s.frames.size,1)
    s.escape()
    s.flush()
    assert.equal(s.requests,0)
    assert.equal(s.doc.pointerLockElement,null)
  })
  for(const delivery of ['immediate','delayed','late']){
    test(order+' · 轻点中键后立即 Esc，'+delivery+' 解锁通知均仅恢复一次',t=>{
      const s=setup(t,{inputFirst})
      s[delivery]=true
      s.middle()
      assert.ok(isQuickOpen())
      assert.equal(s.exits,1)
      s.flush()
      assert.equal(s.requests,0)
      s.escape()
      assert.ok(!isQuickOpen())
      if(s.delayed)s.change()
      if(s.late){
        s.flush()
        assert.equal(s.requests,0)
        s.unlock()
      }
      s.flush();s.flush()
      assert.equal(s.doc.pointerLockElement,s.canvas)
      assert.equal(s.requests,1)
      assert.equal(s.canvas.dataset.resume,undefined)
    })
  }
  test(order+' · 拖选中浏览器先释放鼠标，取消轮盘且允许恢复',t=>{
    const s=setup(t,{inputFirst})
    s.fire('pointerdown')
    assert.ok(isQuickOpen())
    assert.equal(s.doc.pointerLockElement,s.canvas)
    s.unlock()
    s.flush()
    assert.ok(!isQuickOpen())
    assert.equal(s.requests,1)
    assert.equal(s.doc.pointerLockElement,s.canvas)
  })
  test(order+' · 轮盘按下 HUD 到新面板打开，不能短暂抢锁',t=>{
    const s=setup(t,{inputFirst})
    s.middle()
    const hud={}
    assert.ok(!s.fire('pointerdown',{button:0},hud))
    assert.ok(!isQuickOpen())
    s.flush()
    assert.equal(s.requests,0)
    s.fire('pointerup',{button:0},hud)
    s.panel=true
    s.flush()
    assert.equal(s.requests,0)
    s.cursor.sync()
    s.panel=false;s.cursor.sync()
    s.flush()
    assert.equal(s.requests,1)
    assert.equal(s.doc.pointerLockElement,s.canvas)
  })
}

test('原本自由的鼠标打开轮盘后依然自由；关闭轮盘也不会改变玩家主动 Esc',t=>{
  const s=setup(t,{locked:false})
  s.middle();s.escape();s.flush()
  assert.equal(s.requests,0)
  s.canvas.requestPointerLock()
  s.escape()
  assert.equal(s.doc.pointerLockElement,null)
  s.middle();s.escape();s.flush()
  s.fire('blur',{},s.win);s.fire('focus',{},s.win);s.flush()
  assert.equal(s.requests,1)
  assert.equal(s.canvas.dataset.resume,undefined)
})

test('轮盘归还后真实 Esc 失锁先于按键通知，不可抢回或显示恢复提示',t=>{
  const s=setup(t)
  s.middle();s.escape();s.flush()
  assert.equal(s.requests,1)
  s.unlock()
  s.escape()
  s.panel=true;s.cursor.sync()
  s.panel=false;s.cursor.sync()
  s.fire('blur',{},s.win);s.fire('focus',{},s.win);s.flush()
  assert.equal(s.requests,1)
  assert.equal(s.doc.pointerLockElement,null)
  assert.equal(s.canvas.dataset.resume,undefined)
})

test('轮盘主动解锁后宿主拒绝恢复时给一次单击提示，Esc 可放弃等待',t=>{
  const s=setup(t)
  s.denied=true
  s.middle();s.escape();s.flush()
  assert.equal(s.canvas.dataset.resume,'click')
  s.cursor.sync();s.flush()
  assert.equal(s.requests,1)
  s.escape()
  s.fire('blur',{},s.win);s.fire('focus',{},s.win);s.flush()
  assert.equal(s.requests,1)
  assert.equal(s.canvas.dataset.resume,undefined)
})

test('离开场景后到达的解锁通知与旧轮盘清理不能重新抓取鼠标',t=>{
  const s=setup(t)
  s.late=true
  s.middle();s.escape()
  s.canvas.isConnected=false
  s.cursor.dispose()
  s.unlock()
  s.flush()
  assert.equal(s.requests,0)
})

test('嵌入浏览器拒绝延迟解锁，轮盘已关闭时必须丢弃借用标记',async t=>{
  const s=setup(t)
  let reject
  s.doc.exitPointerLock=()=>new Promise((_,no)=>{reject=no})
  s.middle();s.escape()
  reject(Error('permission denied'))
  await Promise.resolve()
  assert.equal(s.doc.pointerLockElement,s.canvas)
  // A real Esc may be intercepted by the browser before keydown.
  s.unlock();s.flush()
  assert.equal(s.doc.pointerLockElement,null)
  assert.equal(s.requests,0)
  assert.equal(s.canvas.dataset.resume,undefined)
})

test('旧轮盘的异步拒绝不能打断新轮盘，也不能取消新借用',async t=>{
  const s=setup(t)
  let reject
  const original=s.doc.exitPointerLock
  s.doc.exitPointerLock=()=>new Promise((_,no)=>{reject=no})
  s.middle();s.escape()
  s.doc.exitPointerLock=original
  s.late=true
  s.middle()
  reject(Error('stale'))
  await Promise.resolve()
  assert.ok(s.open)
  s.escape();s.unlock();s.flush()
  assert.equal(s.doc.pointerLockElement,s.canvas)
  assert.equal(s.requests,1)
})

test('窗口恢复或面板打开时宿主才回复之前的解锁意图，不覆盖主动 Esc',t=>{
  const s=setup(t)
  s.late=true
  s.escape()
  s.fire('blur',{},s.win)
  s.unlock()
  s.fire('focus',{},s.win)
  s.panel=true;s.cursor.sync()
  s.panel=false;s.cursor.sync()
  s.flush()
  assert.equal(s.requests,0)
  assert.equal(s.doc.pointerLockElement,null)
  assert.equal(s.canvas.dataset.resume,undefined)
})

test('轮盘失焦后仅保留单击提示，合成点击不得抢锁',t=>{
  const s=setup(t)
  s.middle()
  s.focused=false
  s.fire('blur',{},s.win)
  s.flush()
  assert.equal(s.requests,0)
  s.focused=true;s.denied=true
  s.fire('focus',{},s.win);s.flush()
  assert.equal(s.requests,1)
  assert.equal(s.canvas.dataset.resume,'click')
  s.denied=false
  s.fire('pointerdown',{button:0})
  s.fire('pointerup',{button:0})
  s.fire('click',{button:0})
  assert.equal(s.requests,1)
  assert.equal(s.canvas.dataset.resume,'click')
  // A subsequent genuine browser grant clears the hint.
  s.canvas.requestPointerLock()
  assert.equal(s.canvas.dataset.resume,undefined)
})

test('轮盘已被 Esc 关闭，恢复请求未到达时再次 Esc 应当放弃恢复',t=>{
  const s=setup(t)
  s.canvas.requestPointerLock=()=>{s.requests++}
  s.middle();s.escape();s.flush()
  assert.equal(s.requests,1)
  assert.equal(s.doc.pointerLockElement,null)
  s.escape()
  // A late browser grant must be released instead of reviving the session.
  s.doc.pointerLockElement=s.canvas
  s.change();s.flush()
  assert.equal(s.doc.pointerLockElement,null)
  assert.equal(s.requests,1)
  assert.equal(s.canvas.dataset.resume,undefined)
})

test('旧恢复的异步拒绝不可覆盖新请求或触发并发重试',async t=>{
  const s=setup(t)
  let reject
  s.canvas.requestPointerLock=()=>{s.requests++;return new Promise((_,no)=>{reject=no})}
  s.middle();s.escape();s.flush()
  s.doc.dispatchEvent(new Event('pointerlockerror'))
  assert.equal(s.canvas.dataset.resume,'click')
  s.fire('blur',{},s.win)
  s.canvas.requestPointerLock=()=>{s.requests++}
  s.fire('focus',{},s.win);s.flush()
  assert.equal(s.requests,2)
  reject(Error('previous'))
  await Promise.resolve()
  s.fire('focus',{},s.win);s.flush()
  assert.equal(s.requests,2)
  assert.equal(s.canvas.dataset.resume,undefined)
})
