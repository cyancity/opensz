import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {transformSync} from 'rolldown/experimental'
import {inboundHint} from './inbound.js'

// Static markup with no renderer, peer, media device, storage or actual room.
const stubs={
  'social/runtime.js':'export const circle={hasRooms:true},refreshSession=null',
  'sz3/store.js':'export const saveNow=null,getState=null,useSz=null,set=null,sz=null',
  'social/Sheet.jsx':'export const CrewIcon=()=>null,Sheet=null',
  'life/contracts.js':'export const TRANSIT=[]',
  'life/profiles.js':'export const gameLink=null',
  'audio/radio/index.js':'export const radio=null',
  'social/Talk.jsx':'export const HoldToTalk=()=>null,visibleMic=null',
  'pair/Ride.jsx':'export default null',
  'social/room.css':'',
}
const mock=source=>({format:'module',shortCircuit:true,source})
const hooks=registerHooks({load(url,context,next){
  for(const [name,source] of Object.entries(stubs))if(url.endsWith('/'+name))return mock(source)
  if(url.endsWith('.jsx'))return mock(transformSync(url,readFileSync(new URL(url),'utf8'),{sourceType:'module'}).code)
  return next(url,context)
}})
const {Lobby}=await import('./Invite.jsx')
const {Capsule}=await import('./Room.jsx')
const {ContinueLabel}=await import('./InviteTime.jsx')
hooks.deregister()
const render=(component,props)=>renderToStaticMarkup(createElement(component,props))
const stage={stage:'idle',pending:[],chat:''}
const props={m:stage,roof:false}
const token='A'.repeat(32)
const invitation='SZ1_'+'B'.repeat(100)
const prior=Object.getOwnPropertyDescriptors(globalThis)
for(const [key,value] of [['location',new URL('https://example.invalid/game/')],['RTCPeerConnection',class {
  constructor(){assert.fail('收到邀请不能自动启动直连')}
}]]){
  Object.defineProperty(globalThis,key,{value,configurable:true})
  test.after(()=>{if(prior[key])Object.defineProperty(globalThis,key,prior[key]);else delete globalThis[key]})
}

test('未确认时在原表单禁用接受，校验完成才出现对收件方有效的倒计时',t=>{
  t.mock.timers.enable({apis:['Date'],now:10000})
  const form={...props,incoming:invitation,until:57000}
  const pending=render(Lobby,{...form,checking:true})
  assert.match(pending,/正在本机核验邀请/)
  assert.match(pending,/disabled="">接受并生成回执/)
  assert.doesNotMatch(pending,/meet-time/)
  const received=render(Lobby,{...form,hint:inboundHint({code:invitation,checked:true,until:57000})})
  assert.match(received,/data-received="true"/)
  assert.match(received,/邀请剩余.*0:47/)
  assert.doesNotMatch(received,/disabled="">接受并生成回执| checked=""/)
  assert.doesNotMatch(received.replace(/ value="[^"]*"/g,''),/SZ1_|#meet=/)
  assert.doesNotMatch(render(Lobby,props),/data-received=|继续加入|0:47/)
})

test('收起后复用一个按钮，直连与房码都不包含原值或其它状态信息',t=>{
  t.mock.timers.enable({apis:['Date'],now:10000})
  assert.equal(render(Capsule,props),'')
  for(const code of [token,invitation]){
    const hint=inboundHint({code,checked:true,until:57000})
    const html=render(Capsule,{...props,m:{...stage,error:code,note:code},hint})
    assert.equal(html.match(/<button /g)?.length,1)
    assert.match(html,/aria-label="继续加入同行"/)
    const roof=render(ContinueLabel,{hint})
    for(const text of [html,roof]){
      assert(!text.includes(code))
      assert.match(text,code===token?/继续加入.*暂存/:/继续加入.*0:47/)
      if(code===token)assert.doesNotMatch(text,/meet-time|0:47/)
    }
  }
  const room=render(Lobby,{...props,incoming:token,hint:{kind:'room'}})
  assert.match(room,/只在本页暂存.*房间核验/)
  assert.doesNotMatch(room,/meet-time/)
})

test('原有连线中、等待回执和新消息提示不变',()=>{
  const live={...stage,stage:'live',people:[{online:true}]}
  const active=render(Capsule,{...props,m:live})
  assert.match(active,/打开同行.*同行 1/s)
  assert.doesNotMatch(active,/data-inbound|继续加入/)
  assert.match(render(Capsule,{...props,m:{...live,pending:[{}]}}),/有 1 条新消息/)
  assert.match(render(Capsule,{...props,m:{...stage,stage:'offer'}}),/等待朋友/)
})
