import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {PerspectiveCamera} from 'three'
import {createPortrait} from '../social/portrait/permit.js'
import {createWalk} from './session.js'
import {spotFor} from './places.js'
import {streetFrame} from './street.js'

const hooks=registerHooks({load(url,context,next){
  if(!url.endsWith('/feedback/Feedback.jsx'))return next(url,context)
  return {format:'module',shortCircuit:true,source:'export let captureStreet; export function render(fn){captureStreet=fn}'}
}})
const {render}=await import('../../feedback/Feedback.jsx')
const {capturePhoto,portraitFor}=await import('./capture.js')
hooks.deregister()

const jpeg='data:image/jpeg;base64,'+btoa('\xff\xd8\xff'+'x'.repeat(160)+'\xff\xd9')
const {zone}=spotFor('wongtee')
const [x,z,,,floor]=zone
const camera=new PerspectiveCamera(48,16/9,.01,195)
camera.position.set(x,floor+.252,z+.53)
camera.lookAt(x,floor+.252,z)
camera.updateMatrixWorld()
const peer={x:x-.2,z:z-.45,y:floor,height:.35,visible:true}

// Use the street camera's real lease and one-shot consumption with local
// ACCEPT/END packets. Only the frame reader and JPEG encoder are substitutes.
function fixture(mode='solo',player=true){
  globalThis.document={hidden:false}
  let view,now=3000,alive=true,encoded=0,failSend=false
  const permit=createPortrait({now:()=>now,clock:()=>now,near:()=>true,next:()=>17,
    notify:value=>{view=value},send:()=>!failSend})
  assert.ok(permit.ask())
  permit.receive([2,17,3000,27000])
  const ready=view
  const pair={id:42,started:true,valid:()=>permit.allowed(ready),expose:()=>permit.expose(ready)}
  const lens={active:true,pair:player?pair:null}
  const bound=portraitFor(lens)
  const writes=[]
  const game=createWalk({key:'test',storage:()=>({getItem:()=>null,setItem:(_,v)=>writes.push(JSON.parse(v))}),
    readFrame:kind=>({...streetFrame({x,z,camera,selfie:true,peers:kind==='pair'?[peer]:[]}),
      partner:lens.pair?'player':'resident'})})
  if(mode)game.start('wongtee',mode)
  game.closePhone()
  const f={lens,pair,game,writes,shoot:()=>capturePhoto(lens,bound,game,()=>alive),
    revoke:()=>permit.receive([3,17,3000,0]),expire:()=>{now+=2400},fail:()=>{failSend=true},
    close:()=>{alive=false;game.closePhone()},get encoded(){return encoded}}
  render(async onFrame=>{
    f.before?.()
    f.format=onFrame()
    encoded++
    f.after?.()
    return jpeg
  })
  return f
}

test('竖屏近景在快门点取中央方形，重拍与问题反馈不沿用画幅',async()=>{
  const f=fixture(null)
  f.pair.photoFormat=()=> 'square'
  await f.shoot()
  assert.equal(f.format,'square')
  assert.equal(f.encoded,1)
  assert.equal(f.pair.valid(),false)
  assert.equal(f.writes.length,0)
})

test('快门排队间旋屏更换画幅时放弃这一帧，不消耗许可',async()=>{
  const f=fixture(null)
  let shape='square'
  f.pair.photoFormat=()=>shape
  f.before=()=>{shape='full'}
  await assert.rejects(f.shoot(),/resized/)
  assert.equal(f.encoded,0)
  assert.ok(f.pair.valid())
  await f.shoot()
  assert.equal(f.format,'full')
})

for(const mode of ['solo','pair'])test('皇庭真人合影 · '+mode+' 独立标记授权，不改进度或保存身份',async()=>{
  const f=fixture(mode)
  f.before=()=>assert.equal(f.lens.exposure?.pair,f.pair)
  const photo=await f.shoot()
  assert.equal(f.lens.exposure,null)
  assert.deepEqual(photo,{image:jpeg,player:true})
  assert.equal(f.pair.valid(),false)
  assert.deepEqual(f.game.getState().result,{id:'wongtee',mode,ok:true,repeated:false,player:true})
  assert.deepEqual(f.writes,[{v:1,stamps:{wongtee:mode==='pair'?2:1}}])
  f.game.clearPreview()
  assert.equal(f.game.getState().result,null)
  assert.equal(f.game.getState().active.mode,mode)
  await assert.rejects(f.shoot())
  assert.equal(f.lens.exposure,null)
  assert.equal(f.encoded,1)
  f.lens.pair=null
  f.before=()=>assert.equal(f.lens.exposure,null)
  const next=await capturePhoto(f.lens,null,f.game,()=>true)
  assert.equal(next.player,false)
  assert.equal(f.game.getState().result.player,false)
  assert.ok(f.game.getState().result.ok)
})

test('无任务、构图失败仍按真人保护原图，关闭清空预览',async()=>{
  for(const mode of [null,'solo','pair']){
    const f=fixture(mode)
    if(mode==='pair')f.game.start('station','pair')
    assert.equal((await f.shoot()).player,true)
    if(!mode)assert.equal(f.game.getState().result,null)
    if(mode==='pair')assert.equal(f.game.getState().result.ok,false)
    f.close()
    assert.equal(f.game.getState().result,null)
  }
})

test('未开始、撤回、租期到期、换人、同人换邀请、镜头消失或临时加入均不得复制',async()=>{
  for(const change of [
    f=>{f.pair.started=false},f=>f.revoke(),f=>f.expire(),f=>f.fail(),f=>f.close(),
    f=>{f.pair.id++},f=>{f.lens.pair={...f.pair}},f=>{f.lens.pair=null},
    f=>{f.lens.guest={}},()=>{document.hidden=true},
  ]){
    const f=fixture()
    f.before=()=>change(f)
    await assert.rejects(f.shoot())
    assert.equal(f.encoded,0)
    assert.equal(f.writes.length,0)
    assert.equal(f.game.getState().result,null)
  }
  const personal=fixture('solo',false)
  personal.before=()=>{personal.lens.pair=personal.pair}
  await assert.rejects(personal.shoot())
  assert.equal(personal.encoded,0)
})

test('编码期间关闭或换人后迟到的 JPEG 不可预览、结算或保存',async()=>{
  for(const change of [f=>f.close(),f=>{f.lens.pair={...f.pair}},f=>{f.pair.id++}]){
    const f=fixture()
    f.after=()=>change(f)
    await assert.rejects(f.shoot())
    assert.equal(f.encoded,1)
    assert.equal(f.writes.length,0)
    assert.equal(f.game.getState().result,null)
  }
})

test('取景检查通过后、实际曝光前撤回，不能降级为普通照片',async()=>{
  const f=fixture()
  const expose=f.pair.expose
  f.pair.expose=()=>{f.revoke();return expose()}
  await assert.rejects(f.shoot())
  assert.equal(f.encoded,0)
  assert.equal(f.game.getState().result,null)
  assert.deepEqual(f.writes,[])
})

test('普通 NPC 的独立合影流程不触发真人声明',async()=>{
  const f=fixture('pair',false),finished=[]
  f.lens.guest={shutter:()=>7,finish:(...args)=>finished.push(args)}
  assert.deepEqual(await f.shoot(),{image:jpeg,player:false})
  assert.deepEqual(finished,[[7,jpeg]])
  assert.equal(f.game.getState().result.player,false)
  assert.equal(f.game.getState().result.ok,true)
})
