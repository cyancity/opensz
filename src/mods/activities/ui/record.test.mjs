import test from 'node:test'
import assert from 'node:assert/strict'
import card from '../../../../docs/workshop/west-beat.json' with {type:'json'}
import {ACTIVITY_LIMIT,normalizeActivity,upgradeActivitySave} from '../schema.js'
import {createShelf} from '../shelf/shelf.js'
import {records} from './record.js'
import {createWalk} from './session.js'

const work=normalizeActivity(card)
const legacy={version:1,work,mission:0,steps:[true,false,false]}
const complete={version:2,work,mission:0,completed:[0,1,2]}
const reverseKeys=obj=>Object.fromEntries(Object.entries(obj).reverse())

function setup(data) {
  const key='progress', store=new Map([[key,JSON.stringify(data)]])
  const storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}
  const shelf=createShelf(storage)
  shelf.install(work,{consent:true})
  const options={key,shelf,storage:()=>storage,events:new EventTarget()}
  return {options,file:records(key,shelf,options.storage),raw:()=>store.get(key),
    replace:value=>store.set(key,JSON.stringify(value))}
}

test('旧进度仅重排键，读档与转换器一致，确认后从第二站继续',()=>{
  const draft={...legacy,work:reverseKeys(work)}
  const copy=structuredClone(work)
  copy.missions[0].steps=copy.missions[0].steps.map(reverseKeys)
  copy.activities=copy.activities.map(reverseKeys).reverse()
  copy.permissions.reverse()
  const {options,file,raw}=setup({v:1,draft,kept:{...complete,work:copy}})
  const original=raw()
  const saved=file.load()
  assert.deepEqual(saved.draft,upgradeActivitySave(draft,work,0))
  assert.deepEqual(saved.kept,complete)
  let current
  const walk=createWalk({...options,read:run=>{
    current=run
    return {hidden:true}
  }})
  walk.frame()
  assert.equal(current,undefined)
  assert.equal(walk.getState().active,false)
  assert.equal(raw(),original)
  assert.ok(walk.start(options.shelf.get(work.id),0))
  walk.frame()
  assert.equal(current.cursor,1)
  assert.equal(current.binding.gesture,'clap')
  assert.deepEqual(walk.getState().draft.completed,[0])
  walk.dispose()
  assert.deepEqual(JSON.parse(raw()),{v:1,draft:saved.draft,kept:complete})
  assert.deepEqual(file.load(),saved)
})

test('同编号改动作、站序、坐标或文案均不能继承，独立完成记录仍可读',()=>{
  for (const change of [
    w=>{w.activities[1].gesture='heart'},
    w=>w.missions[0].steps.reverse(),
    w=>{w.missions[0].steps[0].x++},
    w=>{w.title='另一张卡'},
  ]) {
    const other=structuredClone(work)
    change(other)
    const draft={...legacy,work:other}
    assert.throws(()=>upgradeActivitySave(draft,work),TypeError)
    const {file}=setup({v:1,draft,kept:complete})
    const state=file.load()
    assert.equal(state.draft,null)
    assert.deepEqual(state.kept,complete)
  }
})

test('外层、条目或卡片错版及非法内容受保护，开始和退出不覆盖',()=>{
  for (const data of [
    {v:2,draft:legacy},{v:1,extra:true,draft:legacy},
    {v:1,draft:{...legacy,version:3}},
    {v:1,draft:{version:3,work:{id:'unknown'}}},
    {v:1,kept:{...complete,version:3,work:{...work,title:'另一张卡'}}},
    {v:1,draft:{...legacy,work:{...work,api:1}}},
    {v:1,draft:{...legacy,work:{...work,api:3}}},
    {v:1,draft:{...legacy,work:{...work,script:'extra'}}},
    {v:1,draft:{...legacy,work:{...work,permissions:['missions']}}},
    {v:1,draft:{...legacy,mission:1}},
    {v:1,draft:{...legacy,steps:[true,false,true]}},
    {v:1,draft:{...legacy,consent:true}},
    {v:1,draft:complete},{v:1,kept:legacy},
  ]) {
    const {options,raw}=setup(data)
    const original=raw(), walk=createWalk(options)
    const state=walk.getState()
    assert.equal(state.draft,null)
    assert.equal(state.kept,null)
    assert.equal(state.temporary,true)
    assert.match(state.saveWarning,/版本.*保留/)
    assert.ok(walk.start(work,0))
    assert.deepEqual(walk.getState().draft.completed,[])
    walk.dispose()
    assert.equal(raw(),original)
  }
})

test('损坏或超长的进度文件保持原样，不能在读取前直接覆盖',()=>{
  for (const raw of ['{', ' '.repeat(2*ACTIVITY_LIMIT+1024)+'{"v":1}']) {
    let writes=0
    const store={getItem:()=>raw,setItem:()=>writes++}
    const file=records('progress',{},()=>store)
    assert.equal(file.save({draft:null,kept:null}),false)
    const reader=records('progress',{},()=>store)
    assert.equal(reader.load().temporary,true)
    assert.equal(reader.save({draft:null,kept:null}),false)
    assert.equal(writes,0)
  }
})

test('未知条目不阻断另一条有效旧进度的手动继续，整档只读',()=>{
  const {options,raw}=setup({v:1,draft:legacy,kept:{...complete,version:9}})
  const original=raw(), walk=createWalk(options)
  assert.deepEqual(walk.getState().draft.completed,[0])
  assert.equal(walk.getState().kept,null)
  assert.ok(walk.start(work,0))
  assert.equal(walk.getState().temporary,true)
  walk.dispose()
  assert.equal(raw(),original)
})

test('页面打开后其他窗口写入新版，暂存不覆盖并提示',()=>{
  const {options,raw,replace}=setup({v:1,draft:legacy})
  const walk=createWalk(options)
  assert.ok(walk.start(work,0))
  replace({v:3,newData:true})
  const original=raw()
  assert.ok(walk.pause())
  assert.equal(walk.getState().temporary,true)
  assert.match(walk.getState().saveWarning,/变更.*保留/)
  assert.equal(raw(),original)
  walk.dispose()
})
