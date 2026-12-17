import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import {transformSync} from 'rolldown/experimental'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {contacts} from './contacts.js'
import {createLibrary} from './library.js'

// In-memory JSX transform only. No browser, development server or game loop.
const hooks = registerHooks({load(url,context,next) {
  if (url.endsWith('.mp3?inline')) {
    const audio = 'data:audio/mpeg;base64,' + readFileSync(new URL(url)).toString('base64')
    return {format:'module',shortCircuit:true,source:'export default '+JSON.stringify(audio)}
  }
  if (url.endsWith('.css')) return {format:'module',shortCircuit:true,source:''}
  if (url.endsWith('.jsx')) {
    const source = transformSync(url,readFileSync(new URL(url),'utf8'),{sourceType:'module'}).code
    return {format:'module',shortCircuit:true,source}
  }
  return next(url,context)
}})
const originalFetch = globalThis.fetch
const storage = Object.getOwnPropertyDescriptor(globalThis,'localStorage')
Object.defineProperty(globalThis,'localStorage',{value:{length:0,getItem:()=>null},configurable:true})
let requests = 0
globalThis.fetch = () => {requests++; throw new Error('network is disabled')}
test.after(() => {
  hooks.deregister()
  globalThis.fetch = originalFetch
  if (storage) Object.defineProperty(globalThis,'localStorage',storage)
  else delete globalThis.localStorage
})

test('sandbox is opt-in and all three dialogs render offline, keys and private replies stay out of public UI', async () => {
  const components={
    Lab:()=>import('./Lab.jsx'),
    NpcDialog:()=>import('./NpcDialog.jsx'),
    NpcProvider:()=>import('./NpcProvider.jsx'),
    NpcLibrary:()=>import('./NpcLibrary.jsx'),
  }
  const render = async (name,props) => renderToStaticMarkup(createElement((await components[name]()).default,props))
  assert.equal(await render('Lab'),'')
  const text = '<i>private</i>'
  const html = await render('NpcDialog',{selected:'0',people:contacts([{id:'0',distance:2.4}]),messages:[{role:'assistant',content:text}]})
  assert.ok(html.includes('2.4'))
  assert.ok(html.includes('&lt;i&gt;private&lt;/i&gt;'))
  assert.doesNotMatch(html,/公共库/)
  const enabled = await render('NpcDialog',{selected:'0',people:contacts([]),onShare:()=>{}})
  assert.match(enabled,/公共库/)
  const config = {key:'secret',endpoint:'https://example.invalid',model:'test'}
  const settings = await render('NpcProvider',{config})
  const library = await render('NpcLibrary',{selected:'0',library:createLibrary('sandbox-test'),config,text})
  assert.ok(library.includes('共享 1 条'))
  assert.doesNotMatch(library + settings,/secret|private|example.invalid/)
  assert.equal(requests,0)
})

test('Friend exchange, address book and invitation render without a camera, credentials or a request',async()=>{
  const {default:StreetCard}=await import('./friends/StreetCard.jsx')
  const {default:Visit}=await import('./friends/Visit.jsx')
  const {default:NpcDialog}=await import('./NpcDialog.jsx')
  const render=(component,props)=>renderToStaticMarkup(createElement(component,props))
  const person={...contacts([])[0],friend:true}
  const talk=render(StreetCard,{person:{...person,friend:false},card:{text:'测试'}})
  for(const action of ['hello','route','chat','friend'])assert.ok(talk.includes('data-nearby="'+action+'"'))
  assert.match(talk,/交朋友/)
  assert.match(talk,/方向键选择/)
  assert.match(talk,/Enter/)
  assert.match(talk,/Esc/)
  const scan=render(StreetCard,{person,card:{stage:'scan'}})
  assert.match(scan,/模拟扫码/)
  assert.doesNotMatch(scan,/<video|<iframe|<img|<input|https?:|getUserMedia/)
  const follow=render(StreetCard,{person,card:{stage:'saved'}})
  assert.match(follow,/打开聊天/)
  const chat=render(NpcDialog,{selected:person.id,people:[person],onInvite(){},onShare(){}})
  assert.match(chat,/data-npc-friend="yes"/)
  assert.match(chat,/data-npc-invite="open"/)
  assert.doesNotMatch(chat,/公共库/)
  const offline=render(Visit,{person})
  assert.match(offline,/设置 API Key/)
  assert.doesNotMatch(offline,/data-npc-invite="confirm"/)
  const bound=render(Visit,{person,host:'example.invalid'})
  assert.match(bound,/example\.invalid/)
  assert.match(bound,/data-npc-invite="confirm"/)
  assert.match(bound,/不发送聊天记录/)
  assert.equal(requests,0)
})
