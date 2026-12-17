import test from 'node:test'
import assert from 'node:assert/strict'
import {cleanTouchSettings} from '../preferences.js'
import {changePage,draftOf,dragChange,problem} from './editor.js'
import {editLayout,liveLayout,resolveLayout,safeBox} from './layout.js'
import {readProfile} from './profile.js'
import {resizeChange,resizeDirection} from './resize.js'
import {createLayoutStore} from './storage.js'

const view=(width=375,height=812,kind='walk',settings={})=>
  ({width,height,kind,settings:cleanTouchSettings(settings),device:'local'})
const fresh=()=>draftOf(readProfile('local'))
const buttons=(v,draft)=>resolveLayout(v,draft.profile).layout.buttons
const center=r=>[r.left+r.width/2,r.bottom+r.height/2]
const tall=view(),wide=view(844,390),car=view(844,390,'car')
function move(draft,v,slot,x,y){
  const rect=buttons(v,draft)[slot]
  const [cx,cy]=center(rect)
  const result=dragChange(draft,v,slot,rect,x-cx,cy-y)
  assert.equal(result.error,undefined)
  return result.draft
}
function resize(draft,v,slot,direction){
  const before=buttons(v,draft)
  const result=resizeChange(draft,v,slot,direction)
  assert.equal(result.error,undefined)
  const after=buttons(v,result.draft)
  assert.deepEqual(center(after[slot]),center(before[slot]))
  assert.equal(Math.sign(after[slot].width-before[slot].width),direction)
  assert.equal(after[slot].width,after[slot].height)
  assert.ok(after[slot].width>=44)
  for(const key of Object.keys(before))if(key!==slot)assert.deepEqual(after[key],before[key])
  return result.draft
}
function blocked(draft,v,slot,direction,reason){
  const result=resizeChange(draft,v,slot,direction)
  assert.equal(result.draft,draft)
  assert.equal(result.error,problem[reason])
  assert.ok(result.error)
}

test('keyboard accepts plus, equals and minus without intercepting browser shortcuts',()=>{
  for(const [key,step] of [['+',1],['=',1],['-',-1],['ArrowRight',0],['Enter',0]]){
    assert.equal(resizeDirection({key,shiftKey:true}),step)
    for(const mod of ['ctrlKey','altKey','metaKey'])assert.equal(resizeDirection({key,[mod]:true}),0)
  }
})

test('relative sizing follows the global setting and leaves default anchors free',()=>{
  const small=resize(fresh(),tall,'left',-1)
  assert.deepEqual(small.profile.pages['tall.walk'].left,{scale:.95})
  for(const buttonSize of [.6,1,1.3]){
    const v=view(375,812,'walk',{buttonSize})
    const base=buttons(v,fresh()).left
    const actual=buttons(v,small).left
    assert.equal(actual.width,Math.max(44,Math.round(base.width*.95)))
    assert.deepEqual(center(actual),center(base))
    assert.equal(v.settings.buttonSize,buttonSize)
  }
  assert.deepEqual(changePage(small,'tall.walk').profile,fresh().profile)
})

test('44px floor has no hidden undo steps, including old scales and small screens',()=>{
  for(const [w,h,x,y] of [[320,480,48,272],[375,812,160,460],[568,320,302,128],[844,390,496,158]]){
    const v=view(w,h,'walk',{buttonSize:.6})
    const saved=editLayout(v,fresh().profile,'right',{scale:.6})
    assert.ok(saved.ok)
    const draft=draftOf(saved.profile)
    assert.equal(buttons(v,draft).right.width,44)
    blocked(draft,v,'right',-1,'minimum')
    const moved=move(draft,v,'right',x,y)
    const larger=resize(moved,v,'right',1)
    assert.equal(larger.history[saved.page].length,2)
    assert.deepEqual(changePage(larger,saved.page).profile,moved.profile)
  }
})

test('safe box, exact 12px clearance and invalid pages reject edits without changing history',()=>{
  const v={...wide,...safeBox(844,390,{top:2,bottom:21,left:47,right:39})}
  const nearEdge=move(fresh(),v,'car',450,245)
  blocked(nearEdge,v,'car',1,'bounds')
  const pair=move(move(fresh(),car,'car',500,220),car,'horn',568,220)
  blocked(pair,car,'horn',1,'buttons')
  blocked(fresh(),tall,'left',1,'buttons')
  blocked(fresh(),view(200,390),'left',1,'viewport')
  blocked(fresh(),tall,'missing',1,'slot')
  const fitted=move(fresh(),view(320,535),'right',72,311)
  blocked(fitted,view(320,480),'right',1,'fallback')
})

test('drive, assist and bicycle have separate size histories and obey the scale floor',()=>{
  const drive=view(375,812,'car')
  const assist=view(375,812,'car',{portrait:'assist'})
  const bike=view(375,812,'bicycle')
  const a=resize(fresh(),drive,'right',-1)
  const b=resize(a,assist,'left',-1)
  const c=resize(b,bike,'left',-1)
  assert.deepEqual(Object.keys(c.history),['tall.drive','tall.assist','tall.bicycle'])
  const reverted=changePage(c,'tall.assist')
  assert.deepEqual(buttons(assist,reverted),buttons(assist,fresh()))
  assert.deepEqual(buttons(drive,reverted),buttons(drive,a))
  assert.deepEqual(buttons(bike,reverted),buttons(bike,c))
  let draft=reverted
  for(let i=0;i<8;i++)draft=resize(draft,car,'right',-1)
  assert.equal(draft.profile.pages['wide.drive'].right.scale,.6)
  assert.ok(buttons(car,draft).right.width>44)
  blocked(draft,car,'right',-1,'minimum')
})

test('scale survives dragging, mirroring, page undo, reset and device-local save',()=>{
  const data=new Map()
  const access=()=>({getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)})
  const store=createLayoutStore(access)
  let draft=move(draftOf(store.get()),wide,'left',524,140)
  for(let i=0;i<6;i++)draft=resize(draft,wide,'left',1)
  assert.equal(draft.profile.pages['wide.walk'].left.scale,1.3)
  blocked(draft,wide,'left',1,'maximum')
  const shifted=move(draft,wide,'left',520,140)
  const mirror=view(844,390,'walk',{mirror:true})
  assert.deepEqual(center(buttons(mirror,shifted).left),[324,140])
  assert.equal(buttons(mirror,shifted).left.width,94)
  const portrait=resize(shifted,tall,'left',-1)
  const reset=changePage(portrait,'wide.walk',null)
  assert.deepEqual(changePage(reset,'wide.walk').profile,portrait.profile)
  assert.deepEqual(changePage(portrait,'tall.walk').profile,shifted.profile)
  assert.deepEqual(buttons(car,portrait),buttons(car,fresh()))
  assert.equal(data.size,0)
  assert.ok(store.save(portrait.profile))
  assert.deepEqual(createLayoutStore(access,'other').get().pages,{})
  const saved=createLayoutStore(access).get()
  for(const v of [tall,wide,mirror])
    assert.deepEqual(liveLayout(v.width,v.height,v.settings,v.kind,saved).buttons,buttons(v,portrait))
})
