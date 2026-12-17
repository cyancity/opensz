import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {compileFunction} from 'node:vm'
import {actions,activate} from './actions.js'

// Node 不加载 JSX，只执行组件的选择回调，使用真实菜单和动作派发。
const source=readFileSync(new URL('./QuickControls.jsx',import.meta.url),'utf8')
const body=source.match(/^  function choose\(id\)\s*\{[\s\S]*?^  \}/m)[0]
const bind=compileFunction('return '+body,['input','menu','document','canvas','perform','syncMenu'])

function select(id,lock,drive={mode:'drive',vehicle:{kind:'car'}}){
  const log=[],canvas={requestPointerLock:()=>log.push('lock')}
  const document={pointerLockElement:lock==='own'?canvas:lock,exitPointerLock:()=>log.push('unlock')}
  const input={current:{ready:()=>true,close:()=>log.push('close')}}
  const menu=()=>actions({},drive,{},{},{},{})
  const send=value=>log.push(value)
  const perform=item=>activate(item,{emit:send,tap:send,panel:send})
  bind(input,menu,document,()=>canvas,perform,assert.fail)(id)
  return log
}

test('驾驶音频动作只关轮盘并派发一次，不释放或申请锁定',()=>{
  for(const lock of ['own',null]){
    assert.deepEqual(select('song',lock),['close','sz-radio-next'])
    assert.deepEqual(select('radio',lock),['close','sz-radio-toggle'])
  }
})

test('打开面板或交互界面时只释放当前画布持有的锁',()=>{
  for(const [id,action] of [['map','map'],['help','sz-help'],['talk','sz-npc-talk'],['gesture','sz-gestures']]){
    const walk={mode:'walk'}
    assert.deepEqual(select(id,'own',walk),['close','unlock',action])
    for(const lock of [null,{}])assert.deepEqual(select(id,lock,walk),['close',action])
  }
})
