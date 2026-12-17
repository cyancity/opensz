import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import {transformSync} from 'rolldown/utils'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'

// Only the four checked-in local JSX modules need a transform. No browser,
// JavaScript supplied by players or GPU is used for this rendering test.
const folder=new URL('./',import.meta.url).href
const jsx=new Set(['TeaClose.jsx','Guidance.jsx','Cup.jsx','TeaWindow.jsx'].map(name=>folder+name))

test('手机故事各页包含匹配操作、说明、插画和可重看的收尾，折叠提示不抢原交互键',async t=>{
  const loader=registerHooks({load(url,context,next){
    if(url===folder+'teaclose.css')return {format:'module',source:'',shortCircuit:true}
    if(!jsx.has(url))return next(url,context)
    const {code,errors}=transformSync(url,readFileSync(new URL(url),'utf8'),{jsx:{runtime:'classic'}})
    assert.deepEqual(errors,[])
    return {format:'module',source:code,shortCircuit:true}
  }})
  t.after(()=>loader.deregister())
  const data=new Map(), original=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k),
  }})
  t.after(()=>{
    if(original)Object.defineProperty(globalThis,'localStorage',original)
    else delete globalThis.localStorage
  })
  const {TeaClose,TeaCloseHint,teaClose}=await import('./TeaClose.jsx')
  const {set,sz}=await import('../../store.js')
  const {counter}=await import('./route.js')
  const noop=()=>{}
  const view=()=>renderToStaticMarkup(React.createElement(TeaClose,{onClose:noop,onBack:noop}))
  const hint=()=>renderToStaticMarkup(React.createElement(TeaCloseHint,{onOpen:noop}))
  const act=(key,val)=>teaClose.act(teaClose.getState().draft,key,val)
  set({panel:'phone'})
  assert.match(view(),/data-tea-stage="cover"/)
  assert.equal(hint(),'')
  teaClose.start()
  assert.match(view(),/data-tea-stage="route"/)
  assert.doesNotMatch(view(),/data-tea-action="serve"/)
  set({panel:null})
  assert.match(hint(),/data-tea-ready="false"/)
  sz.pos[0]=counter.pos[0];sz.pos[1]=counter.pos[1]
  assert.match(hint(),/到茶档了/)
  set({panel:'phone'})
  assert.equal(hint(),'')
  for(const [i,drink] of [['few','half','flower'],['none','none','bare'],['full','usual','flower']].entries()){
    const html=view()
    assert.match(html,/data-tea-stage="mix"/)
    assert.match(html,/虚构客人/)
    assert.match(html,/data-tea-action="serve"[^>]*disabled/)
    assert.equal(html.match(/data-tea-opt=/g).length,9)
    assert.equal(html.match(/<svg /g).length,1)
    assert.ok(act('ice',drink[0]) && act('sugar',drink[1]) && act('sleeve',drink[2]))
    assert.doesNotMatch(view(),/data-tea-action="serve"[^>]*disabled/)
    assert.ok(act('serve'))
    assert.match(view(),/data-tea-stage="reply"/)
    assert.match(view(),/接过柠檬茶/)
    assert.ok(act(i===2?'close':'next'))
  }
  const kept=view()
  assert.match(kept,/data-tea-stage="kept"/)
  assert.match(kept,/tc-last-bus/)
  assert.match(kept,/tc-shut/)
  assert.match(kept,/data-tea-action="replay"/)
  assert.match(kept,/追光/)
  assert.doesNotMatch(kept,/NaN|undefined|<script|<image|<audio/)
  assert.equal(hint(),'')
  assert.match(readFileSync(new URL('./teaclose.css',import.meta.url),'utf8'),/prefers-reduced-motion:reduce/)
})
