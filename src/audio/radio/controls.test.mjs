import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFileSync,statSync} from 'node:fs'
import {transformSync} from 'rolldown/experimental'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {radio} from './index.js'
import {songs} from './songs.js'

// Render the actual controls in memory. No browser, build, audio device or
// network requests. Test metadata never becomes a playable asset.
const hooks=registerHooks({load(url,context,next){
  if(url.endsWith('/radio/radio.css'))return {format:'module',shortCircuit:true,source:''}
  if(url.endsWith('/radio/Radio.jsx')){
    const source=transformSync(url,readFileSync(new URL(url),'utf8'),{sourceType:'module'}).code
    return {format:'module',shortCircuit:true,source}
  }
  return next(url,context)
}})
test.after(()=>hooks.deregister())
const {RadioControls,RadioHint}=await import('./Radio.jsx')
const render=(component,props={})=>renderToStaticMarkup(createElement(component,props))

test('曲库只列本地、存在且唯一的音轨，空库不显示失效入口',()=>{
  assert.equal(radio.read().count,songs.length)
  assert.equal(new Set(songs.map(s=>s.src)).size,songs.length)
  for(const song of songs){
    const file=statSync(new URL('../../../public/'+song.src,import.meta.url))
    assert.ok(file.isFile()&&file.size>0)
  }
  if(!songs.length){
    assert.equal(render(RadioControls),'')
    assert.equal(render(RadioControls,{compact:true}),'')
  }
  assert.equal(render(RadioHint),'')
})

test('普通和紧凑控件有中文操作名，失败可重试也能关闭，标题按纯文本渲染',t=>{
  const state={enabled:false,status:'off',count:3,index:1,song:{title:'<i>测试</i>',artist:'演奏者'}}
  t.mock.method(radio,'read',()=>state)
  for(const compact of [true,false]){
    state.enabled=false
    state.status='off'
    const html=render(RadioControls,{compact})
    assert.match(html,/aria-label="收音机"/)
    assert.match(html,/aria-label="开启收音机"/)
    assert.match(html,/aria-label="上一首"/)
    assert.match(html,/aria-label="下一首"/)
    assert.match(html,/&lt;i&gt;测试&lt;\/i&gt;/)
    assert.ok(!html.includes('<i>测试'))
    assert.equal(html.includes('data-compact='),compact)
    state.enabled=true
    state.status='playing'
    assert.match(render(RadioControls,{compact}),/aria-label="关闭收音机"/)
    state.status='error'
    const retry=render(RadioControls,{compact})
    assert.match(retry,/aria-label="重试播放"/)
    assert.match(retry,/aria-label="关闭收音机"/)
    assert.match(retry,/role="status"/)
  }
})

test('单曲无多余切换项，录制和音乐静音各有具体提示',t=>{
  const state={enabled:true,status:'paused',reason:'recording',count:1,index:0,song:{title:'测试'}}
  t.mock.method(radio,'read',()=>state)
  const html=render(RadioControls)
  assert.doesNotMatch(html,/上一首|下一首/)
  assert.match(html,/录制时已暂停/)
  state.status='muted'
  assert.match(render(RadioControls),/总音量和音乐音量/)
})
