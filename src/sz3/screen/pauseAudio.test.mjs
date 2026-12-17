import test from 'node:test'
import assert from 'node:assert/strict'

test('共享声音只在前台解锁，预热、延迟恢复和快速切回不越过暂停边界',async t=>{
  const win=new EventTarget(),doc=new EventTarget()
  for(const [key,value] of Object.entries({window:win,document:doc})){
    const was=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{configurable:true,value})
    t.after(()=>{
      if(was)Object.defineProperty(globalThis,key,was)
      else delete globalThis[key]
    })
  }
  const page=type=>win.dispatchEvent(new Event(type))
  function hide(hidden){
    doc.hidden=hidden
    doc.dispatchEvent(new Event('visibilitychange'))
  }
  const log=[],envelope=[]
  let audio,delayResume,delaySuspend,disconnected=0
  win.AudioContext=class extends EventTarget{
    constructor(){
      super()
      audio=this
      this.state='running'
      this.currentTime=0
      log.push('open')
    }
    async suspend(){
      log.push('suspend')
      if(delaySuspend)await delaySuspend
      this.state='suspended'
      this.dispatchEvent(new Event('statechange'))
    }
    async resume(){
      log.push('resume')
      if(delayResume)await delayResume
      this.state='running'
      this.dispatchEvent(new Event('statechange'))
    }
    createOscillator(){
      return {connect(){},disconnect(){disconnected++},start(){},stop(){},frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}}}
    }
    createGain(){
      const point=(value,at)=>envelope.push({value,at})
      return {connect(){},disconnect(){disconnected++},gain:{setValueAtTime:point,exponentialRampToValueAtTime:point}}
    }
    tick(ms){if(this.state==='running')this.currentTime+=ms/1000}
  }
  doc.hidden=true
  const {getAudioCtx,prepareDesktopAudio}=await import('../../audio/engine/sharedCtx.js')
  prepareDesktopAudio()
  assert.equal(getAudioCtx(),null)
  assert.deepEqual(log,[])
  hide(false)
  prepareDesktopAudio()
  await Promise.resolve()
  hide(true)
  hide(false)
  assert.deepEqual(log,['open','suspend'])
  let finish
  delayResume=new Promise(resolve=>{finish=resolve})
  assert.equal(getAudioCtx(),audio)
  page('pagehide')
  page('keydown')
  page('pointerdown')
  assert.equal(getAudioCtx(),null)
  assert.deepEqual(log,['open','suspend','resume'])
  delayResume=null
  finish()
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(audio.state,'suspended')
  page('pageshow')
  assert.equal(audio.state,'running')
  const {playHandSound}=await import('../hand/sound.js')
  const {updateField,stopField}=await import('../../audio/field/index.js')
  t.after(stopField)
  t.mock.method(globalThis,'fetch',async()=>({ok:false}))
  // The normal street frame reattaches after pageshow. There has been no
  // new click. Reuse the device, with no delayed replay of a previous cue.
  updateField({active:true,night:true,nearRoad:false})
  assert.equal(log.filter(x=>x==='open').length,1)
  audio.tick(160)
  playHandSound('phone')
  audio.tick(40)
  assert.equal(envelope.length,3)
  const remaining=envelope.at(-1).at-audio.currentTime
  assert.ok(remaining>0)
  hide(true)
  page('pagehide')
  assert.equal(disconnected,2)
  audio.tick(120000)
  page('pageshow')
  assert.equal(getAudioCtx(),null)
  playHandSound('phone')
  assert.equal(envelope.length,3)
  assert.equal(envelope.at(-1).at-audio.currentTime,remaining)
  assert.equal(audio.currentTime,.2)
  await Promise.resolve()
  hide(false)
  audio.tick(100)
  assert.ok(audio.currentTime>envelope.at(-1).at)
  assert.equal(Math.round(audio.currentTime*1000),300)
  assert.deepEqual(log,['open','suspend','resume','suspend','resume','suspend','resume'])
  delaySuspend=new Promise(resolve=>{finish=resolve})
  hide(true)
  hide(false)
  delaySuspend=null
  finish()
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(audio.state,'running')
  audio.state='suspended'
  const count=log.length
  hide(true)
  hide(false)
  assert.equal(log.length,count)
})
