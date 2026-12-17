import test from 'node:test'
import assert from 'node:assert/strict'
import {ACTIVITY_LIMIT} from '../schema.js'
import {startActivity} from '../progress.js'
import futian from '../futian.json' with {type:'json'}

// Simulate loading a page for a named slot before profiles.js is evaluated.
const location=globalThis.location
globalThis.location={search:'?profile=分档%3A2'}
const {createShelf,shelf,example,readWalkFile,cardLimit}=await import('./shelf.js')
if(location===undefined)delete globalThis.location
else globalThis.location=location
const base='opensz-walk-shelf-v2'
const key=base+':'+encodeURIComponent('分档:2')
const consent={consent:true}
const work=(id='walk')=>structuredClone({...futian,id})
const raw=items=>JSON.stringify({version:2,items})
const file=(input,name='card.json')=>new File([input],name)
function setup(){
  const data=new Map(),events=new EventTarget()
  const storage={
    getItem:k=>data.get(k)??null,
    setItem:(k,value)=>data.set(k,value),
    removeItem:k=>data.delete(k),
  }
  const sync=(k,area=storage)=>events.dispatchEvent(Object.assign(new Event('storage'),{key:k,storageArea:area}))
  return {data,storage,sync,cards:createShelf(storage,events)}
}

test('内置示例、导出再读和安装项都是可直接开局的冻结活动',async()=>{
  const {cards}=setup()
  assert.deepEqual(shelf.get(futian.id),futian)
  assert.deepEqual(await readWalkFile(file(JSON.stringify(example,null,2))),example)
  const input=work()
  input.activities.reverse()
  cards.install(input,consent)
  input.missions[0].steps[0].x=2000
  const list=cards.list()
  assert.equal(list,cards.list())
  assert.deepEqual(list,[futian,work()])
  assert.ok(Object.isFrozen(list))
  for(const card of list){
    assert.equal(card,cards.get(card.id))
    assert.ok(Object.isFrozen(card.missions[0].steps[0]))
    assert.equal(startActivity(card,{...consent,epoch:1}).point.x,10)
  }
  assert.equal(cards.get('constructor'),undefined)
})

test('只操作当前分档的独立卡库，不读写其他角色、旧作品、存档或历史',()=>{
  const {data,cards,storage}=setup()
  for(const k of [base,base+':other','opensz-mod-library-v1','opensz-save-v1','opensz-walk-progress-v2'])
    data.set(k,raw([work('other')]))
  const before=new Map(data)
  assert.deepEqual(cards.list(),[example])
  cards.install(work(),consent)
  assert.equal(data.get(key),raw([work()]))
  assert.deepEqual(createShelf(storage).get('walk'),work())
  cards.remove(cards.get('walk'),consent)
  assert.deepEqual(data,before)
})

test('导入严格检查文件名、声明和实际大小、UTF-8、BOM 及 JSON',async()=>{
  const text=JSON.stringify(work())
  const padded='\uFEFF'+text+' '.repeat(ACTIVITY_LIMIT-Buffer.byteLength(text)-3)
  assert.deepEqual(await readWalkFile(file(padded,'路线.JSON')),work())
  for(const input of [file(text,'example.json.js'),file(''),file(padded+' '),file('null'),file('[]'),
    file('\uFEFF\uFEFF'+text),file(Uint8Array.of(0xc3,0x28)),file('{"id":'),
    {name:'x.json',size:1,arrayBuffer:async()=>new ArrayBuffer(ACTIVITY_LIMIT+1)},
    {name:'x.json',size:1,arrayBuffer:()=>file(text).arrayBuffer()}]){
    await assert.rejects(readWalkFile(input))
  }
  let read=false
  await assert.rejects(readWalkFile({name:'x.json',size:ACTIVITY_LIMIT+1,arrayBuffer(){read=true}}))
  assert.equal(read,false)
})

test('导入、写入与重载均拒绝脚本、链接、扩权、进度注入和危险坐标',async()=>{
  const {cards,data}=setup()
  for(const edit of [
    w=>w.api=1,w=>w.permissions.push('scene'),w=>w.title='javascript',w=>w.title='https://example.org',
    w=>w.missions[0].steps[1].text='fetch',w=>w.activities[1].template='custom',w=>w.script='run',
    w=>w.completed=[0],w=>w.save={},w=>w.missions[0].steps[0].x=500.01,w=>w.missions[0].steps[0].z=-501,
    w=>w.missions[0].steps[1].x=Infinity,w=>w.id='constructor',w=>w.activities[0].step=90,
  ]){
    const item=work()
    edit(item)
    await assert.rejects(readWalkFile(file(JSON.stringify(item))))
    data.delete(key)
    assert.throws(()=>cards.install(item,consent))
    assert.equal(data.size,0)
    data.set(key,raw([item]))
    assert.deepEqual(cards.list(),[example])
    assert.ok(cards.read().error)
  }
  await assert.rejects(readWalkFile(file(JSON.stringify(work()).replace('{','{"__proto__":{"fake":1},'))))
  assert.equal(Object.prototype.fake,undefined)
})

test('授权只接受 true，内置及同号不可覆盖，旧快照不能卸载新版',()=>{
  const {cards,data}=setup()
  for(const option of [undefined,{consent:1},{consent:'true'}])
    assert.throws(()=>cards.install(work(),option))
  assert.throws(()=>cards.install(futian,consent))
  assert.throws(()=>cards.remove(example,consent))
  cards.install(work(),consent)
  const old=cards.get('walk')
  assert.throws(()=>cards.install(work(),consent))
  assert.throws(()=>cards.remove(old))
  assert.throws(()=>cards.remove(work(),consent))
  const next=raw([{...work(),title:'新路线'}])
  data.set(key,next)
  assert.throws(()=>cards.remove(old,consent))
  assert.equal(data.get(key),next)
})

test('订阅同步反映同页变更和跨页存储事件，忽略其他键与存储区，支持取消',()=>{
  const {cards,data,sync}=setup()
  const seen=[]
  const off=cards.subscribe(()=>seen.push(cards.list().slice(1).map(w=>w.id)))
  cards.install(work(),consent)
  sync(base)
  sync(key,{})
  data.set(key,raw([work('next')]))
  sync(key)
  data.delete(key)
  sync(null)
  cards.install(work(),consent)
  cards.remove(cards.get('walk'),consent)
  off()
  sync(key)
  cards.install(work(),consent)
  assert.deepEqual(seen,[['walk'],['next'],[],['walk'],[]])
})

test('异常库只读，拒绝重复或冒充内置的卡，保留无关合格项',()=>{
  const {data,cards}=setup()
  for(const text of ['{','null',raw([]).padEnd(512*1024+1),
    JSON.stringify({version:1,items:[work()]}),JSON.stringify({version:2,items:[work()],history:[]}),
    raw(Array.from({length:25},(_,i)=>work('a'+i)))]){
    data.set(key,text)
    assert.deepEqual(cards.list(),[example])
    assert.throws(()=>cards.install(work(),consent))
    assert.equal(data.get(key),text)
  }
  const bad=raw([work('valid'),work(),work(),{...futian,title:'替代'},{api:1}])
  data.set(key,bad)
  assert.deepEqual(cards.list(),[example,work('valid')])
  assert.throws(()=>cards.remove(cards.get('valid'),consent))
  assert.equal(data.get(key),bad)
})

test('卡数和 UTF-8 总容量各自限流，拒绝时原库不变',()=>{
  const {data,cards}=setup()
  for(let i=0;i<cardLimit;i++)cards.install(work('a'+i),consent)
  const full=data.get(key)
  assert.throws(()=>cards.install(work(),consent),/24/)
  assert.equal(data.get(key),full)
  data.delete(key)
  const big=work()
  big.missions=Array(8).fill({title:'夜游',steps:Array(16).fill({x:500,z:-500,text:'站'.repeat(120)})})
  let n=0
  while(n<cardLimit){
    const next={...big,id:'big'+n}
    const bytes=Buffer.byteLength(raw([...cards.list().slice(1),next]))
    if(bytes>512*1024)break
    cards.install(next,consent)
    n++
  }
  assert.ok(n>0&&n<cardLimit)
  const saved=data.get(key)
  assert.throws(()=>cards.install(big,consent),/512/)
  assert.equal(data.get(key),saved)
})

test('存储不可用或写入失败时不产生虚假安装状态或通知',()=>{
  const blocked=createShelf(null)
  assert.deepEqual(blocked.list(),[example])
  assert.throws(()=>blocked.install(work(),consent))
  const {storage,cards}=setup()
  let count=0
  cards.subscribe(()=>count++)
  storage.setItem=()=>{throw Error()}
  assert.throws(()=>cards.install(work(),consent))
  assert.equal(count,0)
  assert.deepEqual(cards.list(),[example])
})
