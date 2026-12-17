import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createJournal} from './journal.js'
import {hands,flip,shape,fits,ready,clear,sample} from './pattern.js'
import {stops,reached,guide,suggestion} from './route.js'
import {registerBox,routeClear} from '../../collision/world.js'
import {streetFloorAt} from '../../geo/streetFloor.js'
import {outsideFuhua} from '../../geo/CoreStreets/layout.js'
import {LOC_MAP} from '../../locations.js'

function disk(){
  const values=new Map()
  return {getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value),values}
}
function setup(storage=disk(),key='a',here=()=>true){
  const book=createJournal({storage:()=>storage,key,here})
  const draft=()=>book.getState().draft
  const act=(op,value)=>book.act(draft(),op,value)
  const set=(op,value)=>assert.equal(act(op,value),true,op+' '+value)
  const pick=(op,value)=>{if(draft()[op]!==value)set(op,value)}
  return {book,draft,act,set,pick}
}

test('花店只认柜台正面。门楣、前庭、花店沿直达的人行面，不跨车道，不隔障碍物',()=>{
  assert.deepEqual(stops.paper.target,LOC_MAP.shop_wongtee.pos)
  const path=[stops.paper.target,stops.turn.target,stops.offer.target]
  for(const [i,target] of path.entries()){
    const id=['paper','turn','offer'][i]
    assert.ok(reached(id,target))
    assert.ok(guide(id,target,0).ready)
    assert.ok(!reached(id,target,true))
    for(const other of path)if(other!==target)assert.equal(reached(id,other),false)
    const [x,z]=target
    const remove=registerBox({x,z,w:1,d:1,height:1})
    try{assert.equal(reached(id,target),false)}finally{remove()}
    if(!i)continue
    const [a,b]=path[i-1]
    assert.ok(routeClear(a,b,x,z,.092))
    for(let n=0;n<=25;n++){
      const p=[a+(x-a)*n/25,b+(z-b)*n/25]
      assert.ok(outsideFuhua({x:p[0],z:p[1]}))
      assert.ok(Math.abs(streetFloorAt(...p)-.0696)<1e-6)
    }
  }
  assert.ok(!reached('paper',[-4.55,-47.23]))
  const [cx,cz]=stops.paper.target
  assert.ok(!reached('paper',[cx-.57,cz]))
  assert.ok(!reached('paper',[cx,cz-.4]))
  assert.ok(!reached('paper',[NaN,cz]))
})

test('两种纸、两种提带、三档高度、两只手共 24 组都能调整成功，两种收尾各走 24 遍',()=>{
  let count=0
  const outcomes=new Set()
  for(const wrap of [0,1])for(const strap of hands)for(const lift of [0,1,2])for(const hand of hands){
    count++
    for(const ending of ['pass','shelf']){
      const {book,set,draft,act,pick}=setup()
      book.start()
      pick('wrap',wrap)
      pick('hand',hand)
      const first=hand==='left'?'l':'r'
      set('fold',first)
      assert.equal(act('fold',first),false)
      assert.equal(act('advance'),false)
      set('fold',first==='l'?'r':'l')
      set('advance')
      pick('strap',strap)
      pick('lift',lift)
      assert.equal(act('advance'),false)
      set('test')
      assert.equal(fits(draft()),strap===hand)
      if(!fits(draft())){
        assert.equal(act('advance'),false)
        set('strap',hand);set('test')
      }
      set('advance')
      assert.equal(act('read'),false)
      set('turn');set('read')
      const {cells}=shape(draft())
      outcomes.add(cells.join('|'))
      assert.deepEqual(cells,[lift===2?'bloom':'',wrap?'paper':''])
      if(!clear(draft())){
        assert.equal(act('advance'),false)
        if(cells[0])set('lift',1)
        if(cells[1])set('tuck')
        assert.ok(!draft().read)
        set('read')
      }
      assert.ok(clear(draft()))
      assert.equal(draft().hand,hand)
      assert.equal(draft().wrap,wrap)
      set('advance')
      pick('ending',ending)
      assert.equal(act('finish'),false)
      if(ending==='pass'){
        assert.equal(act('reach'),false)
        set('rotate')
        assert.equal(act('finish'),false)
        set('reach')
      }else{
        set('check')
        assert.equal(act('finish'),false)
        if(hand==='left')set('curl')
        else set('slot','right')
        assert.ok(!draft().shown)
        set('check')
      }
      assert.ok(ready(draft()))
      const stale=draft()
      set('finish')
      assert.equal(book.act(stale,'finish'),false)
      assert.equal(book.getState().kept.ending,ending)
      assert.equal(book.getState().active,false)
      assert.equal(draft(),null)
    }
  }
  assert.equal(count,24)
  assert.equal(outcomes.size,4)
})

test('每一次折纸、转身、接力均可中断恢复。错误位置、重复、旧草稿不推进，两个角色互不改写',()=>{
  const storage=disk(),other=JSON.stringify({money:123,bags:5,right:'phone',pin:[1,2],job:'welcome'})
  storage.setItem('city',other)
  let open=true
  const path=[
    ['fold','l'],['unfold'],['fold','r'],['fold','l'],['advance'],
    ['test'],['strap','right'],['test'],['advance'],['mirror'],['turn'],['read'],['lift',1],['read'],
    ['advance'],['rotate'],['reach'],['finish'],
  ]
  let before=null
  for(const [op,arg] of path){
    const {draft,book,act}=setup(storage,'a',()=>open)
    assert.deepEqual(draft(),before)
    let count=0
    const off=book.subscribe(()=>count++)
    assert.equal(book.getState().active,false)
    assert.equal(act(op,arg),false)
    assert.equal(book.start(),true)
    assert.equal(book.act(before,op,arg),false)
    open=false
    assert.equal(act(op,arg),false)
    open=true
    assert.equal(act(op,arg),true)
    before=draft()
    assert.equal(count,2)
    off()
    book.pause()
    assert.equal(count,2)
    assert.equal(storage.getItem('city'),other)
  }
  const {book}=setup(storage)
  assert.equal(book.getState().kept.hand,'left')
  assert.equal(setup(storage,'b').book.getState().kept,null)
  assert.deepEqual([...storage.values.keys()],['city','a'])
  book.start()
  assert.ok(book.erase('draft',book.getState().draft))
  assert.equal(book.getState().kept.hand,'left')
  assert.ok(book.erase('kept',book.getState().kept))
  assert.equal(setup(storage).book.getState().kept,null)
})

test('不保存第三方字段。拒绝解锁坏档，存储无权限时自动退回当前页',()=>{
  const store=disk()
  for(const edit of [{wrap:99},{crease:'ll'},{turned:false},{read:false},{lift:2},{strap:'left'},{shown:'yes'}]){
    const d={...sample(),...edit}
    store.setItem('a',JSON.stringify({v:1,draft:d,kept:d}))
    const {book,draft}=setup(store)
    assert.equal(draft(),null)
    assert.equal(book.getState().kept,null)
  }
  store.setItem('a',JSON.stringify({v:1,kept:{...sample(),peerId:'no',user:'no'}}))
  const {book}=setup(store)
  assert.deepEqual(book.getState().kept,sample())
  const tmp=setup(null)
  assert.ok(tmp.book.start())
  tmp.set('fold','l')
  assert.ok(tmp.book.getState().temporary)
  assert.equal(tmp.draft().crease,'l')
})

test('姿态只产生本机手势建议，不接花、不要求加入。远处、其他楼层、断线和遮挡均不代答',()=>{
  const pt=stops.turn.target,[x,z]=pt
  const read=(gesture,patch={})=>suggestion(()=>[{id:'private',name:'visitor',state:{scene:'street',x:x+.4,z,y:.07,gesture,...patch}}],pt)
  assert.equal(read(1),'left')
  assert.equal(read('like'),'right')
  assert.equal(read(11),'near')
  assert.equal(read(1,{scene:'roof'}),'')
  assert.equal(read(1,{y:1}),'')
  assert.equal(read(1,{x:x+3}),'')
  assert.equal(suggestion(()=>[],pt),'')
  const remove=registerBox({x:x+.18,z,w:.05,d:.31,height:.8})
  try{assert.equal(read(1),'')}finally{remove()}
  const {book,set,draft}=setup()
  book.start()
  set('hand',flip(draft().hand))
  assert.equal(suggestion(()=>{throw Error()},pt),'')
  assert.equal(draft().hand,'left')
  assert.equal(draft().shown,false)
})
