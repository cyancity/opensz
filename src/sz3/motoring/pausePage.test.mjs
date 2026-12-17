import test from 'node:test'
import assert from 'node:assert/strict'
import {drive} from '../../drive/store.js'
import {bindDriveInput,keys} from '../../drive/input.js'

test('页面缓存返回、可见和聚焦乱序，未全部就绪时保持暂停，不主动抢焦点',async t=>{
  const doc=new EventTarget(),win=new EventTarget()
  const before={...drive}
  let focused=true
  doc.hasFocus=()=>focused
  win.document=doc
  win.focus=()=>assert.fail('不应主动聚焦窗口')
  const oldWindow=globalThis.window,oldDocument=globalThis.document
  globalThis.window=win
  globalThis.document=doc
  t.after(()=>{
    if(oldWindow)globalThis.window=oldWindow
    else delete globalThis.window
    if(oldDocument)globalThis.document=oldDocument
    else delete globalThis.document
    Object.assign(drive,before)
  })
  // The page pause source registers its browser listeners at module load.
  const {bindDriverPause,sampleControls}=await import('./pauseDriver.js')
  const v={speed:10,condition:100,driving:true,throttle:1}
  Object.assign(drive,{mode:'drive',vehicle:v})
  const off=bindDriveInput(win),dispose=bindDriverPause(win)
  const page=type=>win.dispatchEvent(new Event(type))
  function visible(yes){
    doc.hidden=!yes
    doc.dispatchEvent(new Event('visibilitychange'))
  }
  function check(paused){
    sampleControls(v,1/60,null,false,false)
    assert.equal(v.paused,paused)
    assert.equal(v.driving,!paused)
    assert.equal(keys.throttle,false)
    assert.equal(v.speed,10)
  }
  try{
    keys.throttle=true
    page('pagehide')
    assert.ok(v.paused&&!keys.throttle)
    visible(false)
    page('pageshow')
    check(true)
    focused=false
    page('blur')
    visible(true)
    check(true)
    focused=true
    page('focus')
    check(false)
    focused=false
    page('blur')
    page('pagehide')
    visible(false)
    visible(true)
    check(true)
    focused=true
    page('pageshow')
    check(false)
  }finally{dispose();off()}
  page('blur')
  assert.equal(v.driving,true)
})
