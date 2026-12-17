import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import {transformSync} from 'rolldown/experimental'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {residentById,residents} from '../../sz3/life/residents.js'
import {createEncounters,notebook} from './book.js'

function memoryOnly(t){
  const storage=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const value={getItem:()=>null,setItem(){}}
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value})
  t.after(()=>storage?Object.defineProperty(globalThis,'localStorage',storage):delete globalThis.localStorage)
}

test('约见页按游戏钟显示地点和下次作息，只有到场才显示免费碰面',async t=>{
  memoryOnly(t)
  const network=t.mock.method(globalThis,'fetch',()=>{throw Error('offline')})
  const hooks=registerHooks({load(url,context,next){
    if(!url.endsWith('/Visit.jsx'))return next(url,context)
    const source=transformSync(url,readFileSync(new URL(url),'utf8'),{sourceType:'module'}).code
    return {format:'module',shortCircuit:true,source}
  }})
  t.after(()=>hooks.deregister())
  const {default:Visit}=await import('./Visit.jsx')
  const {getState,sz}=await import('../../sz3/store.js')
  const state=getState(),{day,minute}=state,original=sz.pos
  t.after(()=>{Object.assign(state,{day,minute});sz.pos=original})
  const cards=createEncounters(notebook)
  const render=person=>renderToStaticMarkup(createElement(Visit,{person}))
  function exchange(id){
    const p=residentById(id)
    const first=cards.identify({id:'0',generation:Number(id),residentId:id,look:p.look})
    assert.doesNotMatch(render(first),/常驻街坊作息|标记常去地点/)
    return cards.exchange(first,true).person
  }
  const volunteer=exchange('8573008')
  const p=residentById(volunteer.id)
  Object.assign(state,{day:5,minute:989.9})
  sz.pos=[p.x,p.z]
  const earlier=render(volunteer)
  assert.match(earlier,/福田站公交站.*游戏时间 周五 16:29/)
  assert.match(earlier,/下次时段 · 今天 16:30–19:30/)
  assert.match(earlier,/标记常去地点/)
  assert.doesNotMatch(earlier,/当前时段|data-npc-invite="meet"/)
  state.minute=990
  const here=render(volunteer)
  assert.match(here,/当前时段 · 今天 16:30–19:30/)
  assert.match(here,/下次时段 · 3 天后（周一） 07:00–10:00/)
  assert.match(here,/data-npc-invite="meet"/)
  assert.doesNotMatch(here,/在线|就在这片街区|data-npc-invite="confirm"/)
  sz.pos=[0,0]
  assert.doesNotMatch(render(volunteer),/data-npc-invite="meet"/)
  const night=exchange('8573019')
  state.minute=60
  assert.match(render(night),/昨天 21:00–今天 05:30.*今天 21:00–明天 05:30/)
  assert.equal(network.mock.callCount(),0)
})

test('20 处公共地点经地图落点修正后仍在对应活动范围内',async t=>{
  memoryOnly(t)
  const {markPlace,clearPin}=await import('../../sz3/life/navigation.js')
  try{
    for(const p of residents){
      const pin=markPlace([p.x,p.z],p.place)
      assert.equal(pin?.name,p.place)
      assert.ok(Math.hypot(pin.pos[0]-p.x,pin.pos[1]-p.z)<=p.radius,p.name)
    }
  }finally{clearPin()}
})
