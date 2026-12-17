import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import {transformSync} from 'rolldown/experimental'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {benches} from '../avatar/seats.js'
import {registerBox} from '../collision/world.js'
import {pose} from './circleFixture.mjs'
import {createPresence} from './presence.js'
import {sz} from '../store.js'

test('同行列表标注座前碰面，保留绕行提醒，遮挡、异层、隐藏及暂离都不能点击',async t=>{
  const mock=source=>({format:'module',shortCircuit:true,source})
  const hooks=registerHooks({load(url,ctx,next){
    if(url.endsWith('/social/runtime.js'))return mock('export const circle={}')
    if(url.endsWith('/social/Relative.jsx')){
      return mock(transformSync(url,readFileSync(new URL(url),'utf8'),{sourceType:'module'}).code)
    }
    return next(url,ctx)
  }})
  t.after(()=>hooks.deregister())
  const {circle}=await import('./runtime.js')
  const {default:Relative}=await import('./Relative.jsx')
  const seat=benches.find(s=>s.name==='福田站')
  let hidden=false
  const peers=createPresence(()=>100,()=>hidden)
  const peer={id:2,online:true,name:2}
  peers.roster([peer],1)
  const me=pose({x:sz.pos[0],z:sz.pos[1],y:seat.floor,pose:0})
  const seated=pose({x:seat.x,z:seat.z,y:seat.floor,pose:6,gesture:13})
  Object.assign(circle,{relative:(id,v)=>peers.relative(id,me,v),position:peers.point})
  function render(changes={},online=true,roof=false){
    assert.ok(peers.update(2,{...seated,...changes}))
    return renderToStaticMarkup(createElement(Relative,{peer:{...peer,online},roof}))
  }
  const first=render()
  assert.match(first,/aria-label="标记碰面点 [^"]+ 米"/)
  assert.match(first,/临时标记/)
  assert.match(first,/座前碰面 · 看地图找步道/)
  assert.doesNotMatch(first,/\d+\.\d+/)
  const x=seat.x+.217*Math.sin(seat.yaw),z=seat.z+.217*Math.cos(seat.yaw)
  const release=registerBox({x,z,w:.25,d:.25})
  try{
    assert.match(render(),/座前暂时不通/)
    assert.doesNotMatch(render(),/button/)
  }finally{release()}
  assert.deepEqual(render(),first)
  for(const changes of [{y:seat.floor+.7},{x,z},{pose:7,car:1},{scene:'away'},{scene:'roof',x:0,z:0}]){
    assert.doesNotMatch(render(changes),/button|座前碰面/)
  }
  assert.doesNotMatch(render({},false),/button|座前碰面| 米/)
  assert.doesNotMatch(render({},true,true),/button|座前碰面| 米/)
  hidden=true
  assert.doesNotMatch(render(),/button|座前碰面| 米/)
})
