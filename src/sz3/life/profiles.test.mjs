import test from 'node:test'
import assert from 'node:assert/strict'
import {tabProfiles,gameLink} from './profiles.js'

function store(){
  const entries=new Map()
  return {get length(){return entries.size},key:i=>[...entries.keys()][i],
    getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v)}
}

test('同名角色跨场景沿用同一临时编号，不共享本机名，不覆盖旧槽位',()=>{
  const tab=store(),first=tabProfiles(()=>tab)
  const a=first.register('木棉'),b=first.register('荔枝')
  assert.match(a,/^[a-f0-9]{32}$/)
  assert.notEqual(a,b)
  assert.equal(first.register(' 木棉 '),a)
  assert.equal(tab.length,2)
  assert.equal(tabProfiles(()=>tab).resolve(a),'木棉')
  assert.equal(tabProfiles(()=>tab).register('木棉'),a)
  assert.equal(tabProfiles(()=>store()).resolve(a),'')
  assert.equal(tabProfiles(()=>tab,()=>a).register('白鹭'),'')
  assert.equal(first.resolve(a),'木棉')
})

test('存储禁用和非法引用不泄露角色名，不尝试读取其它本机键',t=>{
  let reads=0
  const guarded=tabProfiles(()=>{reads++;throw Error('blocked')})
  for(const bad of ['__proto__','default','bob','/','oops','a'.repeat(33),null])assert.equal(guarded.resolve(bad),'')
  assert.equal(reads,0)
  assert.equal(guarded.register('昵称'),'')
  const storage=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage')
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,get(){throw Error('blocked')}})
  t.after(()=>{
    if(storage)Object.defineProperty(globalThis,'sessionStorage',storage)
    else delete globalThis.sessionStorage
  })
  const link=gameLink('garage',{profile:'木棉',name:'荔枝',slot:'无效',view:'walk'},'葵花')
  assert.equal(link,'?map=garage&view=walk')
})

test('旧角色链接清理名字后仍读取原进度，场景跳转不带姓名，保留邀请片段交给连接页消费',async t=>{
  const previous=new Map()
  const mock=(key,value)=>{
    previous.set(key,Object.getOwnPropertyDescriptor(globalThis,key))
    Object.defineProperty(globalThis,key,{value,writable:true,configurable:true})
  }
  t.after(()=>{
    for(const [key,desc] of previous){
      if(desc)Object.defineProperty(globalThis,key,desc)
      else delete globalThis[key]
    }
  })
  const tab=store()
  mock('sessionStorage',tab)
  const url=new URL('https://example.invalid/demo/?map=sz&name=木棉&perf=1#meet=safe-test')
  mock('location',url)
  const changes=[]
  mock('history',{state:42,replaceState:(state,_,next)=>changes.push({state,next})})
  const one=await import('./profiles.js?legacy-test')
  assert.equal(one.slot,'木棉')
  assert.equal(one.saveKey,'opensz-save-v1:'+encodeURIComponent('木棉'))
  assert.equal(changes[0].state,42)
  const updated=new URL(changes[0].next,url)
  assert.equal(updated.hash,'#meet=safe-test')
  assert.equal(updated.searchParams.get('perf'),'1')
  const link=new URL(one.gameLink('garage',{view:'walk'}),url)
  assert.equal(link.searchParams.get('slot'),updated.searchParams.get('slot'))
  for(const u of [link,updated])assert.doesNotMatch(decodeURIComponent(u.href),/name=|profile=|木棉/)
  globalThis.location=link
  const two=await import('./profiles.js?legacy-reload-test')
  assert.equal(two.saveKey,one.saveKey)
  assert.equal(changes.length,1)
})
