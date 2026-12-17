import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createNotebook} from './notebook.js'
import {first,example,page} from './story.js'
import {oneHint} from './folds.js'

function disk(){
  const values=new Map([['wallet','42'],['task','old'],['pin','old-pin'],['bag','tea']])
  const writes=[]
  return {values,writes,getItem:k=>values.get(k),setItem(k,v){values.set(k,v);writes.push(k)}}
}
const open=(storage,key='one',here=()=>true,events=null)=>createNotebook({key,storage:()=>storage,here,events})
const current=b=>b.getState().draft
const next=b=>b.advance(current(b))
function resumes(b,storage){
  const d=current(b),fresh=open(storage)
  assert.ok(!fresh.getState().active)
  assert.deepEqual(current(fresh),d)
  assert.equal(fresh.start(),true)
  assert.equal(fresh.advance(d),false)
  return fresh
}
function solve(b,mirror=false){
  assert.ok(b.start())
  assert.ok(next(b))
  if(mirror){
    assert.ok(b.edit('fold',{id:'roof',field:'slot',value:2}))
    assert.ok(b.edit('fold',{id:'stairs',field:'slot',value:0}))
  }
  for(let suggestion;(suggestion=oneHint(current(b)));){
    const prev=current(b)
    assert.ok(b.edit('fold',suggestion,prev))
    assert.equal(b.edit('fold',suggestion,prev),false)
  }
}
function run(b,direction,dim,low=1,high=4){
  assert.equal(current(b).stage,'light')
  assert.equal(next(b),false)
  assert.ok(b.edit('light',high))
  assert.equal(next(b),false)
  assert.ok(b.edit('light',low))
  assert.ok(next(b))
  assert.equal(next(b),false)
  assert.ok(b.edit('light',high))
  assert.ok(next(b))
  assert.equal(current(b).stage,'player')
  assert.equal(b.edit('player',1),false)
  assert.ok(b.edit('player',direction))
  assert.equal(b.edit('player',2),false)
  for(let i=1;i<=6;i++){
    assert.equal(next(b),false)
    assert.ok(b.edit('player',i))
    assert.equal(b.edit('player',direction==='up'?'down':'up'),false)
  }
  assert.ok(next(b))
  assert.equal(b.finish(current(b)),false)
  assert.ok(b.edit('finish',dim))
  const end=current(b)
  assert.ok(b.finish(end))
  assert.equal(b.finish(end),false)
  assert.equal(b.getState().active,false)
  assert.equal(current(b),null)
  assert.equal(b.getState().kept,end)
  return end
}

test('领件、调整、合拢、打开均可中断，纸景独立留下，重演只能替换自己确认的成品',()=>{
  const store=disk()
  let b=open(store)
  assert.equal(b.start('own'),false)
  assert.equal(b.start(null),false)
  solve(b,true)
  b=resumes(b,store)
  for(const step of ['inspect','closed','paper']){
    assert.ok(next(b))
    assert.equal(current(b).stage,step)
    b=resumes(b,store)
  }
  const sceneCard=b.getState().sceneCard
  assert.equal(sceneCard.roof.slot,2)
  assert.equal(sceneCard.stairs.slot,0)
  assert.ok(Object.isFrozen(sceneCard.roof))
  assert.ok(next(b))
  const result=run(b,'down','roof')
  assert.deepEqual(open(store).getState().kept,result)
  assert.equal(b.start('own'),true)
  assert.equal(current(b).origin,'own')
  assert.equal(current(b).roof.slot,2)
  assert.equal(b.finish(result),false)
  assert.equal(b.getState().kept,result)
  const replacement=run(b,'up','stairs',2,3)
  assert.notEqual(result.attempt,replacement.attempt)
  assert.equal(b.erase('kept',result),false)
  assert.equal(b.erase('sceneCard',sceneCard),true)
  assert.deepEqual(open(store).getState().kept,replacement)
  assert.equal(open(store,'two').getState().kept,null)
  assert.equal(b.erase('kept',replacement),true)
  assert.ok(store.writes.every(k=>k==='one'))
  assert.deepEqual([...store.values.entries()].slice(0,4),[...disk().values.entries()])
})

test('纸景能随身离开搭景点，开车、带路或其他工作占用时只保留原稿',()=>{
  let near=true,busy=false
  const storage=disk()
  const b=createNotebook({storage:()=>storage,key:'test',here:()=>near,mayCarry:()=>!busy})
  solve(b)
  for(let i=0;i<3;i++)assert.ok(next(b))
  const card=current(b)
  assert.equal(card.stage,'paper')
  near=false;busy=true
  assert.equal(next(b),false)
  assert.equal(current(b),card)
  busy=false
  assert.ok(next(b))
  assert.equal(current(b).stage,'light')
  assert.equal(b.edit('light',1),false)
})

test('默认纸样不能解锁自制纸景，四种结尾各有一条有效回执，存档只含白名单',()=>{
  for(const direction of ['up','down'])for(const dim of ['roof','stairs']){
    const store=disk(),b=open(store)
    assert.ok(b.start('sample'))
    assert.equal(current(b).origin,'sample')
    const saved=run(b,direction,dim)
    assert.equal(saved.dim,dim)
    assert.equal(saved.direction,direction)
    assert.equal(b.getState().sceneCard,null)
    assert.equal(b.start('own'),false)
    const data=JSON.parse(store.values.get('one'))
    assert.deepEqual(Object.keys(data).sort(),['draft','kept','sceneCard','serial','v'])
    assert.deepEqual(Object.keys(data.kept).sort(),Object.keys(example).sort())
    assert.ok(store.values.get('one').length<512)
    assert.equal(data.kept.attempt,1)
    assert.deepEqual(page({...saved,name:'omitted',peer:'omitted'},'kept'),saved)
  }
})

test('误摆会保留后排画面并可退回，未夹不能检查，暂停时不能推进',()=>{
  const store=disk(),b=open(store)
  assert.ok(b.start())
  assert.equal(b.start(),false)
  assert.ok(next(b))
  assert.equal(next(b),false)
  for(const id of ['stairs','roof'])assert.ok(b.edit('fold',{id,field:'clip',value:true}))
  assert.ok(next(b))
  const stale=current(b)
  assert.equal(next(b),false)
  assert.equal(b.pause(),true)
  assert.equal(b.back(stale),false)
  assert.equal(b.start('sample'),false)
  assert.equal(b.start(),true)
  assert.equal(b.back(stale),false)
  assert.ok(b.back(current(b)))
  assert.ok(current(b).roof.clip&&current(b).stairs.clip)
})

test('两盏灯和每个落脚格重新打开后都保留，重调能返回前一选择',()=>{
  const store=disk()
  let b=open(store)
  b.start('sample')
  b.edit('light',1);next(b)
  b=resumes(b,store)
  assert.equal(current(b).low,1)
  assert.ok(b.back(current(b)))
  assert.equal(current(b).low,0)
  b.edit('light',2);next(b);b.edit('light',4);next(b)
  b=resumes(b,store)
  assert.ok(b.edit('player','down'))
  for(let n=1;n<=6;n++){
    assert.ok(b.edit('player',n))
    b=resumes(b,store)
    assert.equal(current(b).step,n)
  }
  assert.ok(next(b))
  b.edit('finish','roof')
  b=resumes(b,store)
  assert.ok(b.back(current(b)))
  assert.equal(current(b).step,6)
  assert.ok(b.edit('player',5))
  assert.ok(b.back(current(b)))
  assert.equal(current(b).low,2)
  assert.equal(current(b).high,0)
})

test('同角色旧页即使漏掉 storage 通知也不能覆盖新版或重复保存，不同角色互不影响',()=>{
  const store=disk(),a=open(store),b=open(store),other=open(store,'other')
  a.start('sample')
  assert.equal(b.start('sample'),false)
  assert.equal(b.getState().conflict,true)
  assert.equal(b.start(),false)
  assert.ok(b.refresh())
  b.start()
  const saved=run(a,'down','roof')
  const count=store.writes.length
  assert.equal(b.edit('light',1),false)
  assert.equal(b.getState().conflict,true)
  assert.deepEqual(b.getState().kept,saved)
  assert.equal(b.erase('kept',b.getState().kept),false)
  assert.equal(store.writes.length,count)
  assert.ok(other.start('sample'))
  assert.equal(open(store,'other').getState().kept,null)
  assert.deepEqual(open(store).getState().kept,saved)
})

test('拒存、旧版本或破损草稿只在本页继续，仍可查看同一记录中完好的上场演出',()=>{
  const store=disk(),good=open(store)
  good.start('sample')
  const kept=run(good,'up','stairs')
  const old=JSON.parse(store.values.get('one'))
  for(const bad of [null,'{',JSON.stringify({...old,v:0}),JSON.stringify({...old,draft:{...kept,step:7}})]){
    if(bad==null)store.getItem=()=>{throw Error('denied')}
    else{store.values.set('one',bad);store.getItem=k=>store.values.get(k)}
    const b=open(store)
    assert.equal(b.getState().temporary,true)
    assert.equal(current(b),null)
    if(bad?.includes('"step":7'))assert.deepEqual(b.getState().kept,kept)
    assert.ok(b.start('sample'))
    run(b,'down','roof')
    if(bad!=null)assert.equal(store.values.get('one'),bad)
  }
  const denied=open({getItem:()=>null,setItem:()=>{throw Error('full')}})
  assert.ok(denied.start('sample'))
  assert.equal(denied.getState().temporary,true)
  run(denied,'down','stairs')
})

test('拒绝未完成即保存、浮点档位、无光走人、非法朝向与角色枚举',()=>{
  const cases=[{step:5},{attempt:Infinity},{level:2.5},{direction:'left'},{origin:'stranger'},
    {high:0},{low:0},{dim:''},{roof:{...example.roof,turn:1}},{stairs:{...example.stairs,slot:0}}]
  for(const patch of cases)assert.equal(page({...example,...patch},'kept'),null)
  assert.equal(page({...first(1),stage:'paper'}),null)
  assert.equal(page({...example,direction:'',step:6}),null)
})
