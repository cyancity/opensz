import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import {transformSync} from 'rolldown/experimental'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {songs} from '../../audio/radio/songs.js'

// Render the real forms with the transport and navigation disconnected.
const mock=source=>({format:'module',shortCircuit:true,source})
const hooks=registerHooks({load(url,context,next){
  if(url.endsWith('/social/runtime.js'))return mock(
    'export const circle={hasRooms:true,canCall:false,relative:()=>({m:2}),choice:{},chat:{}}')
  if(url.endsWith('/pair/street.js'))return mock('export const watchStream=()=>()=>{},isBuffering=()=>false')
  if(url.endsWith('/life/navigation.js'))return mock('export const markPlace=()=>null')
  if(url.endsWith('.css'))return mock('')
  if(url.endsWith('.jsx'))return mock(transformSync(url,readFileSync(new URL(url),'utf8'),{sourceType:'module'}).code)
  return next(url,context)
}})
const {circle}=await import('./runtime.js')
const {default:Company}=await import('./Company.jsx')
const {Lobby}=await import('./Invite.jsx')
const {default:Ride}=await import('./pair/Ride.jsx')
hooks.deregister()

const render=(component,props)=>renderToStaticMarkup(createElement(component,props))
const mine={name:1,id:1,online:true},friend={name:2,id:2,online:true}
const token='A'.repeat(32)
const initial={
  stage:'live',mode:'room',id:1,host:1,people:[mine,friend],invite:token,
  expiry:Date.now()+120000,pending:[],partner:2,chat:'',voice:{log:[],unread:0},
}
const company=patch=>render(Company,{m:{...initial,...patch}})
const previous=Object.getOwnPropertyDescriptor(globalThis,'location')
Object.defineProperty(globalThis,'location',{configurable:true,value:new URL('https://example.invalid/game/')})
test.after(()=>{
  if(previous)Object.defineProperty(globalThis,'location',previous)
  else delete globalThis.location
})

test('同车双方可以独立停歌，不替换话筒和结束同车键',()=>{
  for(const phase of ['riding','driving']){
    const m={...initial,mode:'direct',pair:{phase},duet:null}
    for(const mode of ['playing','waiting','offered','incoming',null]){
      m.duet=mode&&{mode}
      const html=render(Ride,{m})
      assert.equal(html.includes('data-ride="end-song"'),!!mode&&mode!=='incoming')
      assert.match(html,/class="meet-mic"/)
      assert.match(html,/data-ride="stop"/)
      assert.equal(html.includes('下车'),phase==='riding')
    }
  }
})

test('好友房有人加入后折叠邀请，审批仍显示，链接不入首屏文档',()=>{
  const alone=company({people:[mine]})
  assert.match(alone,/class="meet-code"/)
  assert.doesNotMatch(alone,/class="meet-next-toggle"/)
  const joined=company({pending:[{name:3,id:3}]})
  assert.match(joined,/class="meet-next-toggle" aria-expanded="false"/)
  assert.match(joined,/同意加入/)
  assert.match(joined,/婉拒/)
  assert.doesNotMatch(joined,/class="meet-code"|撤销并换新/)
  assert.ok(!alone.includes(token)&&!joined.includes(token))
})

test('按真实能力展示多人房操作，不把房内短语和双人活动混在一起',()=>{
  for(const canCall of [false,true]){
    circle.canCall=canCall
    const plain=company({})
    assert.match(plain,/发给房内所有人/)
    assert.equal(plain.includes('>私聊</button>'),canCall)
    assert.equal(plain.includes('请用双人直连'),!canCall)
    assert.doesNotMatch(plain,/meet-chat|data-choice=|data-listen=|meet-mic/)
    const invite=render(Lobby,{m:{stage:'idle'},incoming:token})
    assert.equal(invite.includes('选一位朋友申请私聊'),canCall)
    assert.match(invite,/想一起坐车，请让朋友发双人直连邀请/)
    assert.doesNotMatch(invite,/同车看景需双方确认/)
    assert.equal(invite.includes('请用双人直连'),!canCall)
    assert.doesNotMatch(invite,/Cloudflare|type="checkbox"/)
    const direct=render(Lobby,{m:{stage:'idle'},incoming:'SZ1_'+token})
    assert.match(direct,/双人直连 · 私聊、同听和翻卡/)
    assert.match(direct,/同车看景需双方确认/)
    assert.doesNotMatch(direct,/想一起坐车，请让朋友发双人直连邀请/)
    assert.match(direct,/type="checkbox"/)
    assert.doesNotMatch(direct,/ checked=""|请用双人直连/)
  }
})

test('直连在无房间通话能力时仍有私人活动，短语接收范围和对方身份明确',()=>{
  for(const mode of ['direct','room']){
    circle.canCall=mode==='room'
    const live=company({mode,chat:'live'})
    assert.match(live,/class="meet-chat"/)
    assert.match(live,/data-choice="start"/)
    assert.match(live,/data-listen="open"/)
    assert.match(live,/仅你们两人可见/)
    assert.equal(live.includes('发给房内所有人'),mode==='room')
    const both=company({mode,chat:'live',duet:{mode:'incoming',id:songs[0].id},
      choice:{mode:'incoming',ticket:34,until:Date.now()+15000}})
    assert.equal(both.match(/仅你和 白鹭 · 2/g)?.length,2)
    assert.match(both,/data-choice="accept"/)
    assert.match(both,/data-listen="join"/)
    assert.match(both,/邀请 30 秒有效/)
  }
})
