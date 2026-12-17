import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import {transformSync} from 'rolldown/experimental'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'

// Record the shared reveal queue's inputs without mounting a browser dialog.
const mock=source=>({format:'module',shortCircuit:true,source})
const hooks=registerHooks({load(url,context,next){
  if(url.endsWith('/social/reveal.js'))return mock(
    'export let last; export function useReveal(mode,id){last=[mode,id]}')
  if(url.endsWith('/sz3/store.js'))return mock('export function set(){throw Error("unexpected navigation")}')
  if(url.endsWith('.css'))return mock('')
  if(url.endsWith('/portrait/StreetPhoto.jsx'))return mock(
    transformSync(url,readFileSync(new URL(url),'utf8'),{sourceType:'module'}).code)
  return next(url,context)
}})
const reveal=await import('../reveal.js')
const {default:StreetPhoto}=await import('./StreetPhoto.jsx')
hooks.deregister()

function render(mode){
  const value={mode,id:19,until:25000}
  const camera={nearby:()=>true,cancel:()=>{}}
  const html=renderToStaticMarkup(createElement(StreetPhoto,{value,camera,id:2,partner:'朋友'}))
  assert.deepEqual(reveal.last,[mode==='asking'?'':mode,19])
  return html
}

test('重开同行即定位获准合影，短屏优先显示原倒计时和两个操作',t=>{
  const now=t.mock.method(Date,'now',()=>1000)
  const ready=render('ready')
  assert.match(ready,/data-reveal-actions=""><h3>朋友同意了<time>24 秒<\/time>.*打开合影相机<\/button>.*取消合影<\/button>/)
  assert.match(ready,/拖动取景再按快门/)
  now.mock.mockImplementation(()=>18100)
  assert.match(render('ready'),/<time>7 秒<\/time>/)
  const joined=render('joined')
  assert.match(joined,/data-reveal-actions=""><h3>已同意入镜<time>7 秒<\/time>.*撤回同意<\/button>/)
  assert.match(joined,/等朋友按快门/)
  assert.doesNotMatch(joined,/打开合影相机|同意拍一张/)
})

test('来邀仍定位同意和拒绝两键，发出邀请后等待期间不抢滚动',t=>{
  t.mock.method(Date,'now',()=>10000)
  const incoming=render('incoming')
  assert.match(incoming,/<time>15 秒<\/time>/)
  assert.match(incoming,/保存在自己的设备上.*data-reveal-actions="".*同意拍一张.*暂不入镜/)
  assert.doesNotMatch(incoming,/打开合影相机/)
  assert.doesNotMatch(render('asking'),/data-reveal-actions|同意拍一张|打开合影相机/)
})
