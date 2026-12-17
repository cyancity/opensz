import test from 'node:test'
import assert from 'node:assert/strict'
import {controlLayout} from '../bicycle.js'
import {cleanTouchSettings} from '../preferences.js'
import {draftOf,dragChange,changePage,problem,namesOf} from './editor.js'
import {liveLayout,resolveLayout} from './layout.js'
import {readProfile} from './profile.js'
import {createLayoutStore} from './storage.js'

const screen=(width=375,height=812,kind='walk',settings={})=>
  ({width,height,kind,device:'local',settings:cleanTouchSettings(settings)})
const stock=v=>controlLayout(v.width,v.height,v.settings,v.kind)
const live=(v,p)=>liveLayout(v.width,v.height,v.settings,v.kind,p)
const fresh=()=>draftOf(readProfile('local'))
const point=(v,r)=>[r.left+r.width/2,v.height-r.bottom-r.height/2]
function drop(draft,v,slot,x,y){
  const rect=resolveLayout(v,draft.profile).layout.buttons[slot]
  const [a,b]=point(v,rect)
  return dragChange(draft,v,slot,rect,x-a,y-b)
}
function memory(){
  const data=new Map()
  return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k),data}
}

test('no edit keeps live controls exactly intact, including contextual keys on a short screen',()=>{
  for(const [w,h] of [[320,480],[320,535],[375,812],[844,390],[1024,768]]){
    for(const kind of ['walk','car','bicycle']){
      for(const mirror of [true,false]){
        const v=screen(w,h,kind,{mirror})
        const expected=stock(v)
        assert.deepEqual(live(v,fresh().profile),expected)
        assert.deepEqual(Object.keys(namesOf(kind)).sort(),Object.keys(expected.buttons).sort())
      }
    }
  }
})

test('physical drag follows the pointer and survives reload and logical mirroring without altering any other page',()=>{
  for(const [w,h,x,y] of [[320,480,48,208],[320,535,72,224],[375,812,160,352],[844,390,496,232]]){
    const area=memory(),v=screen(w,h)
    const store=createLayoutStore(()=>area)
    const {draft,error}=drop(draftOf(store.get()),v,'right',x,y)
    assert.equal(error,undefined)
    assert.equal(area.data.size,0)
    assert.deepEqual(live(v,store.get()),stock(v))
    assert.equal(store.save(draft.profile),true)
    const saved=createLayoutStore(()=>area).get()
    const layout=live(v,saved)
    assert.deepEqual(point(v,layout.buttons.right),[x,y])
    const mirror=screen(w,h,'walk',{mirror:true})
    assert.deepEqual(point(mirror,live(mirror,saved).buttons.right),[w-x,y])
    const original=resolveLayout(v,readProfile('local')).layout.buttons
    for(const key of Object.keys(original))if(key!=='right')assert.deepEqual(layout.buttons[key],original[key])
    for(const other of [screen(h,w),screen(w,h,'bicycle'),screen(w,h,'car'),screen(w,h,'car',{portrait:'assist'})])
      assert.deepEqual(live(other,saved),stock(other))
  }
})

test('rotation, per-mode undo and reset stay in a local draft until save',()=>{
  const area=memory(),store=createLayoutStore(()=>area)
  const first=drop(fresh(),screen(),'right',160,352).draft
  const second=drop(first,screen(844,390,'car'),'horn',528,288).draft
  const third=drop(second,screen(844,390,'bicycle'),'left',528,288).draft
  assert.deepEqual(Object.keys(third.profile.pages),['tall.walk','wide.drive','wide.bicycle'])
  const reset=changePage(third,'tall.walk',null)
  assert.deepEqual(Object.keys(reset.profile.pages),['wide.drive','wide.bicycle'])
  const undone=changePage(reset,'tall.walk')
  assert.deepEqual(undone.profile,third.profile)
  const noDrive=changePage(undone,'wide.drive')
  assert.deepEqual(Object.keys(noDrive.profile.pages).sort(),['tall.walk','wide.bicycle'])
  assert.equal(changePage(noDrive,'wide.drive'),noDrive)
  assert.deepEqual(store.get(),fresh().profile)
  assert.equal(area.data.size,0)
  assert.equal(store.save(noDrive.profile),true)
  assert.deepEqual(store.get(),noDrive.profile)
  const back=changePage(changePage(noDrive,'tall.walk',null),'wide.bicycle',null)
  assert.deepEqual(store.get(),noDrive.profile)
  assert.equal(store.save(back.profile),true)
  assert.equal(area.data.size,0)
})

test('the same editor rule rejects covered turn zones, paddles, instruments, map, edges and duplicate actions',()=>{
  const draft=fresh()
  for(const [v,slot,x,y,error] of [
    [screen(),'right',100,746,'zone'],[screen(),'right',NaN,210,'bounds'],
    [screen(),'right',160,5,'bounds'],[screen(375,812,'car'),'horn',339,361,'paddles'],
    [screen(375,812,'car'),'horn',301,131,'map'],[screen(844,390,'car'),'horn',422,355,'meter'],
    [screen(375,812,'car',{portrait:'assist'}),'horn',180,345,'turns']
  ]){
    const result=drop(draft,v,slot,x,y)
    assert.equal(result.error,problem[error])
    assert.equal(result.draft,draft)
  }
  const v=screen()
  const result=drop(draft,v,'right',...point(v,stock(v).buttons.left))
  assert.equal(result.error,problem.buttons)
  assert.equal(result.draft,draft)
  assert.deepEqual(draft,fresh())
})

test('conflict on a short viewport falls back without destroying an otherwise valid anchor',()=>{
  const v=screen(320,535),tiny=screen(320,480)
  const {profile}=drop(fresh(),v,'right',72,224).draft
  const fallback=resolveLayout(tiny,profile)
  assert.equal(fallback.status,'fallback')
  assert.equal(fallback.reason,'buttons')
  assert.deepEqual(live(tiny,profile),fallback.layout)
  assert.deepEqual(live(tiny,profile),resolveLayout(tiny,readProfile('local')).layout)
  assert.deepEqual(point(v,live(v,profile).buttons.right),[72,224])
})

test('failed saves never replace the live snapshot or announce success, reset clears only the active layout',()=>{
  const area=memory(),legacy='unrelated'
  area.data.set(legacy,'untouched')
  const store=createLayoutStore(()=>area)
  const logs=[]
  const unsub=store.subscribe(()=>logs.push(store.get()))
  const saved=drop(fresh(),screen(),'right',160,352).draft.profile
  assert.equal(store.save(saved),true)
  assert.equal(logs.length,1)
  const foreign=createLayoutStore(()=>area,'tablet')
  assert.deepEqual(foreign.get().pages,{})
  assert.equal(foreign.save(saved),false)
  assert.equal(store.save({...saved,id:'extra'}),false)
  const ref=store.get()
  const {setItem,removeItem}=area
  area.setItem=()=>{throw Error('storage full')}
  assert.equal(store.save(drop(fresh(),screen(844,390),'right',496,232).draft.profile),false)
  area.setItem=()=>{}
  assert.equal(store.save(drop(fresh(),screen(844,390),'right',496,232).draft.profile),false)
  area.removeItem=()=>{}
  assert.equal(store.reset(),false)
  assert.equal(store.get(),ref)
  assert.equal(logs.length,1)
  area.setItem=setItem
  area.removeItem=removeItem
  unsub()
  assert.equal(store.reset(),true)
  assert.deepEqual(store.get(),fresh().profile)
  assert.deepEqual([...area.data],[[legacy,'untouched']])
  assert.equal(logs.length,1)
  assert.equal(createLayoutStore(()=>{throw Error('disabled')}).save(saved),false)
})
