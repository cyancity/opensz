// Run from the project root with node tools/social-call.mjs
// Optional browser acceptance only. No real microphone, browser profile,
// room server, logs, files, external assets or third-party endpoints.
import {readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {chromium} from 'playwright'

const origin='http://127.0.0.1:47051'
const sources=new Map()
let stage='startup'

async function isolatedPage(browser){
  stage='isolated context'
  const context=await browser.newContext({permissions:[],serviceWorkers:'block'})
  await context.route('**/*',route=>{
    const body=sources.get(route.request().url())
    if(!body)return route.abort()
    return route.fulfill({status:200,contentType:route.request().url()===origin+'/'?'text/html':'text/javascript',body})
  })
  stage='isolated page'
  const page=await context.newPage()
  page.setDefaultTimeout(16000)
  stage='isolated navigation'
  await page.goto(origin+'/')
  return page
}

async function install(page,peer,initiator,manual){
  // Only the ephemeral signaling exchange crosses the automation boundary.
  // Do not pass raw browser errors or parameters to stdout/stderr.
  stage='signaling hookup'
  await page.exposeFunction('relay',signal=>peer.evaluate(s=>window.probe.call.receive(s),signal).catch(()=>false))
  stage='module load'
  await page.evaluate(async()=>{await import('/index.js')})
  stage='media support'
  expect(await page.evaluate(()=>!!(navigator.mediaDevices&&window.RTCPeerConnection&&window.isSecureContext)))
  stage='media test setup'
  await page.evaluate(async({initiator,manual})=>{
    const {createCall}=await import('/index.js')
    const info=window.probe={open:false,received:0,requests:0,closed:false,failed:false}
    const NativePeer=window.RTCPeerConnection
    window.RTCPeerConnection=class extends NativePeer{
      constructor(options){
        if(options.iceServers.length)throw Error('network')
        super(options)
        info.pc=this
      }
    }
    // An oscillator feeds only the synthetic capture stream. It is never
    // connected to the speaker. Chromium is also launched with audio muted.
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async options=>{
      if(!options.audio||options.video)throw Error('capture')
      info.requests++
      const context=info.audio=new AudioContext()
      await context.resume()
      const oscillator=context.createOscillator(),gain=context.createGain()
      const dest=context.createMediaStreamDestination()
      gain.gain.value=.08
      oscillator.connect(gain).connect(dest)
      oscillator.start()
      info.track=dest.stream.getAudioTracks()[0]
      return dest.stream
    }})
    info.heard=async()=>{
      const stats=await info.pc.getStats()
      for(const report of stats.values()){
        if(report.type==='inbound-rtp'&&report.kind==='audio'&&report.packetsReceived>0&&
          (report.totalAudioEnergy==null||report.totalAudioEnergy>0))return true
      }
      return false
    }
    info.call=createCall({initiator,manual,sendSignal:window.relay,onEvent:event=>{
      if(event.op==='open')info.open=true
      if(event.op==='closed')info.closed=true
      if(event.op==='failed')info.failed=true
      if(event.op==='data'&&event.value.test===1)info.received++
      if(event.op==='microphone')info.talking=event.active
      if(event.op==='speaker')info.muted=event.muted
    }})
  },{initiator,manual})
}

function expect(value){if(!value)throw Error('assertion')}
async function verifyPair(browser,manual){
  const mode=manual?'manual':'signaled'
  stage=mode+' setup'
  const a=await isolatedPage(browser)
  const b=await isolatedPage(browser)
  try{
    await install(a,b,true,manual)
    await install(b,a,false,manual)
    stage=mode+' negotiation'
    if(manual){
      stage='manual offer encoding'
      const offer=await a.evaluate(async()=>{
        const {encodeInvite}=await import('/iceCode.js')
        return encodeInvite({description:await window.probe.call.offer(),name:1})
      })
      stage='manual offer decoding and answer encoding'
      const answer=await b.evaluate(async input=>{
        const {decodeInvite,encodeInvite}=await import('/iceCode.js')
        const {description,id,expires}=await decodeInvite(input)
        return encodeInvite({description:await window.probe.call.answer(description),name:2,id,expires})
      },offer)
      stage='manual answer decoding'
      expect(await a.evaluate(async input=>{
        const {decodeInvite}=await import('/iceCode.js')
        const {description}=await decodeInvite(input)
        return window.probe.call.accept(description)
      },answer))
    }else{
      await b.evaluate(()=>window.probe.call.start())
      await a.evaluate(()=>window.probe.call.start())
    }
    for(const page of [a,b]){
      await page.waitForFunction(()=>window.probe.open||window.probe.failed,null,{polling:80})
      expect(await page.evaluate(()=>{
        const p=window.probe,t=p.pc.getTransceivers()
        return p.open&&!p.failed&&p.requests===0&&t.length===1&&
          t[0].currentDirection==='sendrecv'&&!t[0].sender.track
      }))
    }
    for(const [sender,receiver] of [[a,b],[b,a]]){
      stage=mode+' data'
      await sender.bringToFront()
      expect(await sender.evaluate(()=>window.probe.call.send({test:1})))
      await receiver.waitForFunction(()=>window.probe.received===1,null,{polling:80})
      stage=mode+' voice'
      expect(await sender.evaluate(()=>window.probe.call.startTalk()))
      await receiver.waitForFunction(()=>window.probe.heard(),null,{polling:100})
      expect(await receiver.evaluate(()=>{
        const p=window.probe
        p.call.setMuted(true)
        const muted=p.muted
        p.call.setMuted(false)
        return muted&&!p.muted
      }))
      stage=mode+' release'
      expect(await sender.evaluate(()=>{
        const p=window.probe
        p.call.stopTalk()
        return p.track.readyState==='ended'&&!p.talking&&p.requests===1
      }))
      await sender.waitForFunction(()=>!window.probe.pc.getTransceivers()[0].sender.track,null,{polling:80})
    }
    stage=mode+' close'
    for(const page of [a,b]){
      const status=await page.evaluate(async()=>{
        const p=window.probe
        p.call.close()
        await p.audio?.close()
        if(!p.closed||p.failed)return 'terminal'
        if(p.call.send({test:1}))return 'post-close data'
        if(p.pc.signalingState!=='closed')return 'signaling state'
        return 'ok'
      })
      stage=mode+(page===a?' caller ':' receiver ')+status
      expect(status==='ok')
    }
    console.log(mode+' pairing, data and two-way synthetic audio passed')
  }finally{
    await a.context().close()
    await b.context().close()
  }
}

async function main(){
  sources.set(origin+'/','<!doctype html><meta charset="utf-8"><title>Local call test</title>')
  for(const file of ['index.js','voice.js','wire.js']){
    sources.set(origin+'/'+file,await readFile(new URL('../src/sz3/social/call/'+file,import.meta.url)))
  }
  sources.set(origin+'/iceCode.js',await readFile(new URL('../src/sz3/social/iceCode.js',import.meta.url)))
  const browser=await chromium.launch({channel:'chrome',headless:true,args:[
    '--mute-audio','--disable-background-networking','--disable-background-timer-throttling',
    '--disable-renderer-backgrounding','--autoplay-policy=no-user-gesture-required',
  ]})
  try{
    await verifyPair(browser,false)
    await verifyPair(browser,true)
  }finally{await browser.close()}
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  main().catch(error=>{
    const reason=/net::ERR_[A-Z_]+|TimeoutError|TypeError|SyntaxError/.exec(String(error?.message))?.[0]??'assertion'
    console.error('Call test failed at '+stage+' ('+reason+')')
    process.exitCode=1
  })
}
