import {test} from 'node:test'
import assert from 'node:assert/strict'
import {getAudioCtx,prepareDesktopAudio} from './sharedCtx.js'

test('prepare audio only on desktop, silently, then reuse the context on demand', t=>{
  const before=globalThis.window
  t.after(()=>{if(before===undefined)delete globalThis.window
    else globalThis.window=before})
  const events=[]
  let portable=true,available=false
  globalThis.window={
    matchMedia:()=>({matches:portable}),
    AudioContext:class {
      constructor(){
        if(!available)throw Error('sound device unavailable')
        events.push('open')
        this.state='running'
      }
      async suspend(){events.push('suspend');this.state='suspended'}
      async resume(){events.push('resume');this.state='running'}
    }
  }
  prepareDesktopAudio()
  portable=false
  assert.doesNotThrow(prepareDesktopAudio)
  assert.deepEqual(events,[])
  available=true
  portable=true
  prepareDesktopAudio()
  assert.deepEqual(events,[])
  portable=false
  prepareDesktopAudio()
  prepareDesktopAudio()
  assert.deepEqual(events,['open','suspend'])
  const audio=getAudioCtx()
  assert.equal(audio,getAudioCtx())
  assert.equal(audio.state,'running')
  assert.deepEqual(events,['open','suspend','resume'])
  audio.state='interrupted'
  getAudioCtx()
  assert.equal(events.filter(e=>e==='resume').length,2)
})
