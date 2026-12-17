import test from 'node:test'
import assert from 'node:assert/strict'
import {createPortraitSession} from './session.js'
import {nearLandmark} from './places.js'

// An opaque JPEG envelope stands in only for the camera encoder. The preview
// object is separate so header validity alone never implies successful display.
const photo='data:image/jpeg;base64,'+Buffer.from([255,216,255,...Array(150).fill(0),255,217]).toString('base64')
function image(src=photo){
  return {isConnected:true,complete:true,naturalWidth:350,naturalHeight:601,getAttribute:key=>key==='src'?src:null}
}
function setup(){
  const run={clock:50,alive:true,warning:'',releases:0,requests:0,writes:[],wait:null}
  const s=createPortraitSession({
    id:'3456789',card:'card',place:nearLandmark(-91.55,-195.76),
    now:()=>run.clock,live:()=>run.alive,inspect:()=>run.warning,release:()=>run.releases++,
    memory:{async remember(id,card,place,valid){
      run.requests++
      if(run.wait)await run.wait
      if(!valid())return null
      run.writes.push({id,card,place})
      return {temporary:false}
    }},
  })
  return Object.assign(run,{s})
}
function take({s}){
  s.backToLens()
  s.tick()
  assert.ok(s.read().ready)
  const t=s.shutter()
  assert.ok(s.finish(t,photo))
  const node=image()
  assert.ok(s.verify(photo,node))
  assert.equal(s.read().stage,'preview')
  return node
}

test('快门后且真实图片成功显示，仍须单独确认才记录一次地标',async()=>{
  const run=setup(),{s}=run
  const stages=[]
  const un=s.subscribe(()=>stages.push(s.read().stage))
  assert.equal(await s.save(photo),false)
  const ticket=s.shutter()
  assert.equal(s.finish({},photo),false)
  assert.equal(s.finish(ticket,photo),true)
  assert.equal(s.finish(ticket,photo),false)
  assert.equal(await s.save(photo),false)
  assert.equal(s.verify(photo+'n',image()),false)
  assert.ok(s.verify(photo,image()))
  assert.equal(await s.save(photo+'n'),false)
  assert.equal(run.requests,0)
  const a=s.save(photo)
  assert.equal(await s.save(photo),false)
  assert.equal(await a,true)
  assert.equal(await s.save(photo),false)
  assert.deepEqual(run.writes,[{id:'3456789',card:'card',place:'view-station'}])
  assert.deepEqual(stages,['decoding','preview','saving','saved'])
  un()
  s.cancel();s.cancel()
  assert.equal(run.releases,1)
})
test('切街景、画面被挡、快门过期、编码失败都不产生记忆',async()=>{
  for(const [reason,delay,src] of [['切回自拍',0,photo],['有遮挡',0,photo],['',10001,photo],['',0,'data:image/jpeg;base64,xx']]){
    const run=setup(),{s}=run
    run.warning=reason
    const ticket=s.shutter()
    run.clock+=delay
    assert.equal(s.finish(ticket,src),false)
    assert.equal(s.read().stage,'missed')
    assert.equal(s.verify(photo,image()),false)
    assert.equal(await s.save(photo),false)
    assert.equal(run.requests,0)
  }
})
test('无图片、未加载、已被替换和解码失败的预览不能确认',async()=>{
  for(const node of [null,{...image(),complete:false},{...image(),naturalWidth:0},{...image(),naturalHeight:0},
    {...image(),isConnected:false},image('different')]){
    const run=setup(),{s}=run
    assert.ok(s.finish(s.shutter(),photo))
    assert.equal(s.verify(photo,node),false)
    assert.equal(await s.save(photo),false)
    assert.equal(run.requests,0)
  }
})
test('不记地点、重拍、晚到的旧帧、离开取景都不保存',async()=>{
  const run=setup(),{s}=run
  const t=s.shutter()
  take(run)
  s.skip()
  assert.equal(await s.save(photo),false)
  take(run)
  s.backToLens()
  assert.equal(await s.save(photo),false)
  assert.equal(s.finish(t,photo),false)
  const current=s.shutter()
  s.cancel()
  assert.equal(s.finish(current,photo),false)
  assert.equal(run.requests,0)
})
test('确认时撤销、换了行人、相机退后台或等待超时，锁内复查失败',async()=>{
  for(const leave of [(r)=>r.s.cancel(),(r)=>{r.alive=false},(r)=>{r.clock+=90001},(r,n)=>{n.isConnected=false},
    (r)=>r.s.backToLens()]){
    const run=setup()
    const node=take(run)
    let resume
    run.wait=new Promise(resolve=>{resume=resolve})
    const result=run.s.save(photo)
    leave(run,node)
    resume()
    assert.equal(await result,false)
    assert.deepEqual(run.writes,[])
    run.s.cancel()
    assert.equal(run.releases,1)
  }
})
test('持续取景、预览和保存后停留超过九十秒，直到主动退出才放行',async()=>{
  const run=setup(),{s}=run
  function wait(stage){
    for(let i=0;i<620;i++){
      run.clock+=150
      s.tick()
    }
    assert.equal(s.read().stage,stage)
    assert.equal(run.releases,0)
  }
  wait('framing')
  take(run)
  wait('preview')
  assert.ok(await s.save(photo))
  wait('saved')
  s.cancel()
  assert.equal(run.releases,1)
})
test('遇见结束会自动清理，任意旧句柄不能恢复上一个人',()=>{
  for(const lose of [(r)=>{r.alive=false},(r)=>{r.clock+=90001}]){
    const run=setup(),{s}=run
    s.tick()
    lose(run)
    s.tick()
    assert.equal(s.read().stage,'ended')
    assert.equal(run.releases,1)
    run.alive=true;run.clock=50
    s.backToLens()
    assert.equal(s.shutter(),null)
    assert.equal(run.releases,1)
  }
})
