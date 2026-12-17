import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {compileFunction} from 'node:vm'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {transformSync} from 'rolldown/utils'

// Render the real HUD in memory. Stub the subscription boundary only.
const source=readFileSync(new URL('./PilotStatus.jsx',import.meta.url),'utf8')
const {code,errors}=transformSync('PilotStatus.jsx',source,{jsx:{runtime:'classic'}})
assert.deepEqual(errors,[])
const body=code.replace(/^import .*$/gm,'').replace(/^export default /m,'')
const load=compileFunction(body+'\nreturn PilotStatus',['React','useSyncExternalStore','pilot'])
function render(state,touch=false,mode='active') {
  const PilotStatus=load(React,(_,read)=>read(),{snapshot:()=>state,getMode:()=>mode,takeover(){}})
  return renderToStaticMarkup(React.createElement(PilotStatus,{touch}))
}

test('桌面和触屏均显示当前驾驶风格和另一档',()=>{
  for(const touch of [false,true])for(const mode of ['active','comfort']){
    const html=render({status:'driving',remaining:500},touch,mode)
    assert.ok(html.includes(`aria-pressed="${mode==='active'}">积极</button>`))
    assert.ok(html.includes(`aria-pressed="${mode==='comfort'}">舒适</button>`))
  }
})

test('跟车、避让、等灯及紧急制动时，里程、转向与接管始终独立可见',()=>{
  assert.equal(render(null),'')
  for(const [status,cue] of [
    ['driving',''],['red','驶近路口'],['red','等信号'],['red','灯前减速'],['yield','跟车中'],
    ['yield','礼让中'],['yield','避让中'],['lost','停车中'],['hit','紧急制动'],
  ]){
    for(const [touch,turn,remaining,distance] of [[true,-1,1350,'1.4 km'],[false,1,987,'987 m']]){
      const html=render({status,cue,turn,remaining},touch)
      assert.ok(html.includes('data-state="'+status+'"'))
      assert.ok(html.includes('自动驾驶中'))
      if(cue)assert.ok(html.includes('<small>'+cue+'</small>'))
      assert.ok(html.includes('class="sz-pilot-distance">'+distance+'</span>'))
      assert.ok(html.includes(turn<0?'左转':'右转'))
      assert.match(html,/aria-label="接管"/)
    }
  }
})
