import test from 'node:test'
import assert from 'node:assert/strict'
import {inVisibleViewport,revealPanel,watchReveal} from './reveal.js'

function trace(top,height,{open=true,scale=1}={}){
  const sheet={scrollTop:200,open,offsetHeight:300,
    getBoundingClientRect:()=>({top:42,bottom:42+scale*300,height:scale*300})}
  const rect=()=>({top:42+scale*top,bottom:42+scale*(top+height),height:scale*height})
  revealPanel({getBoundingClientRect:rect,closest:s=>s==='.meet-sheet'?sheet:null})
  return sheet.scrollTop
}
test('短邀请只移到最近的可见边，不改变完全可见的内容',()=>{
  assert.equal(trace(10,280),200)
  assert.equal(trace(13,100),200)
  assert.equal(trace(310,130),350)
  assert.equal(trace(-26,144),164)
})
test('横屏大卡顶边可见，动画缩放使用布局像素，不动外层文档',()=>{
  assert.equal(trace(700,401),890)
  for(const scale of [.5,.98,1,2])assert.ok(Math.abs(trace(231,138,{scale})-279)<1e-4)
  assert.equal(trace(-40,120,{open:false}),200)
  assert.equal(trace(150,240,{scale:0}),200)
  assert.doesNotThrow(()=>revealPanel(null))
})

function dialog(){
  const events=fields=>Object.assign(new EventTarget(),fields)
  const viewport=events({width:360,height:300,offsetLeft:0,offsetTop:0})
  const frames=new Map()
  let next=0,observer=null
  const win=events({
    visualViewport:viewport,
    requestAnimationFrame(fn){frames.set(++next,fn);return next},
    cancelAnimationFrame(id){frames.delete(id)},
    MutationObserver:class{
      constructor(fn){this.trigger=fn}
      observe(el,options){
        assert.equal(el,sheet)
        assert.deepEqual(options.attributeFilter,['data-mic'])
        observer=this
      }
      disconnect(){observer=null}
    },
  })
  const doc=events({defaultView:win,hidden:false})
  const sheet=events({
    ownerDocument:doc,open:true,scrollTop:0,offsetHeight:300,mic:false,
    querySelector(q){return this.mic&&q.includes('data-mic')},
    getBoundingClientRect:()=>({top:0,height:300,bottom:300}),
  })
  const panel=(start,height=80,choice=false,actions=null)=>({
    dataset:choice?{choice:'incoming'}:{},
    closest:q=>q==='.meet-sheet'?sheet:null,
    querySelector:q=>q==='[data-reveal-actions]'?actions:null,
    getBoundingClientRect(){
      const top=start-sheet.scrollTop
      return {top,height,bottom:top+height}
    },
  })
  return {
    sheet,doc,win,viewport,panel,frames,
    observer:()=>observer,
    frame(){const work=[...frames.values()];frames.clear();work.forEach(fn=>fn())},
  }
}

test('横屏键盘压缩并偏移视窗时，先把整行接受与拒绝按钮露出，屏外不能按麦',()=>{
  const {viewport,panel,sheet,doc}=dialog()
  Object.assign(viewport,{width:310,height:160,offsetLeft:18,offsetTop:70})
  assert.ok(inVisibleViewport(doc,18,70))
  assert.ok(!inVisibleViewport(doc,17,72))
  assert.ok(!inVisibleViewport(doc,110,230))
  assert.ok(!inVisibleViewport(doc,328,210))
  revealPanel(panel(36,288,true,panel(270,44)))
  assert.equal(sheet.scrollTop,94)
  revealPanel(panel(36,288,true,panel(270,44)))
  assert.equal(sheet.scrollTop,94)
})

test('输入、麦克风授权和按住说话时暂停滚动，松手后有指针或无指针事件均能找到邀请',()=>{
  for(const wake of ['pointerup','keyup','observer']){
    const f=dialog()
    f.doc.activeElement={matches:q=>q.includes('input')}
    const stop=watchReveal(f.panel(500),'incoming')
    f.frame()
    assert.equal(f.sheet.scrollTop,0)
    f.doc.activeElement=null
    f.sheet.mic=true
    f.sheet.dispatchEvent(new Event('focusout'))
    f.frame()
    assert.equal(f.sheet.scrollTop,0)
    f.sheet.mic=false
    if(wake==='observer')f.observer().trigger()
    else if(wake==='keyup')f.win.dispatchEvent(new Event(wake))
    else f.sheet.dispatchEvent(new Event(wake))
    f.frame()
    assert.equal(f.sheet.scrollTop,290)
    stop()
    assert.equal(f.observer(),null)
  }
})

test('同时邀请先看短时翻卡，已展示的一项不会被后来邀请挤走，处理完再看下一项',()=>{
  const f=dialog()
  const listen=watchReveal(f.panel(500),'incoming')
  const card=watchReveal(f.panel(90,80,true),'incoming')
  assert.equal(f.frames.size,1)
  f.frame()
  assert.equal(f.sheet.scrollTop,0)
  card()
  f.frame()
  assert.equal(f.sheet.scrollTop,290)
  const more=watchReveal(f.panel(90,80,true),'incoming')
  f.frame()
  assert.equal(f.sheet.scrollTop,290)
  listen()
  f.frame()
  assert.equal(f.sheet.scrollTop,80)
  more()
})

test('新邀请在后台不滚动，回到前台及视口变化后重算，卸载取消待处理定位',()=>{
  const f=dialog()
  f.doc.hidden=true
  const stop=watchReveal(f.panel(500),'incoming')
  f.frame()
  assert.equal(f.sheet.scrollTop,0)
  f.doc.hidden=false
  f.doc.dispatchEvent(new Event('visibilitychange'))
  f.frame()
  assert.equal(f.sheet.scrollTop,290)
  f.viewport.height=190
  f.viewport.dispatchEvent(new Event('resize'))
  f.frame()
  assert.equal(f.sheet.scrollTop,400)
  f.viewport.dispatchEvent(new Event('scroll'))
  assert.equal(f.frames.size,1)
  stop()
  f.win.dispatchEvent(new Event('resize'))
  f.frame()
  assert.equal(f.frames.size,0)
  assert.equal(f.sheet.scrollTop,400)
})
