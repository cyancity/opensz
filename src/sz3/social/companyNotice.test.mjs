import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import {transformSync} from 'rolldown/experimental'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {createCircle} from './circle.js'

test('可呼叫的好友列表在私聊按钮之前说明实际连接策略',async()=>{
  const mock=source=>({format:'module',shortCircuit:true,source})
  const hooks=registerHooks({load(url,context,next){
    if(url.endsWith('/social/runtime.js'))return mock('export const circle={relative:()=>({m:2})}')
    if(url.endsWith('/life/navigation.js'))return mock('export const markPlace=()=>null')
    if(url.endsWith('.css'))return mock('')
    if(url.endsWith('.jsx'))return mock(transformSync(url,readFileSync(new URL(url),'utf8'),{sourceType:'module'}).code)
    return next(url,context)
  }})
  try{
    const {circle}=await import('./runtime.js')
    const {default:Company}=await import('./Company.jsx')
    const friend={name:2,id:2,online:true}
    function render(config,peer=friend){
      const {canCall,relayOnly}=createCircle(config)
      Object.assign(circle,{canCall,relayOnly})
      const m={mode:'room',stage:'live',id:1,host:2,chat:'',partner:0,
        people:[{id:1,name:1,online:true},peer]}
      return renderToStaticMarkup(createElement(Company,{m}))
    }
    const local={url:'ws://127.0.0.1:51307/room'}
    const url='wss://room.invalid/'
    for(const config of [local,{url,relayConfig:{iceTransportPolicy:'all'}}]){
      const html=render(config)
      assert.match(html,/网络地址.*aria-describedby="meet-call-notice".*>私聊<\/button>/s)
      assert.doesNotMatch(html,/仅通过中继/)
    }
    const relay=render({url,relayConfig:{iceTransportPolicy:'relay'}})
    assert.match(relay,/仅通过中继.*>私聊<\/button>/s)
    assert.doesNotMatch(relay,/网络地址/)
    for(const html of [render({url}),render(local,{...friend,hidden:true}),render(local,{...friend,online:false})]){
      assert.doesNotMatch(html,/meet-call-notice|>私聊<\/button>/)
    }
  }finally{hooks.deregister()}
})
