import {playHandCue} from '../../audio/field/index.js'
import {audioBus} from '../../audio/mixer.js'
import {drive,onDrive} from '../../drive/store.js'
import {pocket} from './state.js'

const kinds=['pay','shake','sip','eat','lift','photo','phone']
const noop=()=>{}
let buffer,rate
export function playHandSound(kind) {
  if(!kinds.includes(kind))return noop
  let offPose,offDrive
  const stop=playHandCue(kind,(ctx,done)=>foley(ctx,kind,done),()=>{
    offPose?.()
    offDrive?.()
  })
  if(!stop)return noop
  const {pose}=pocket
  const {action,start,item}=pose
  offPose=pocket.subscribe(()=>{
    // A second receipt must not cancel a pending payment and start another.
    if(kind==='pay'&&pose.action==='receive')return
    if(pose.action!==action||pose.start!==start||pose.item!==item)stop()
  })
  offDrive=onDrive(()=>{
    if(drive.mode==='drive'||drive.bicycle)stop()
  })
  return stop
}

function foley(c,kind,done){
  const sources=new Set(),nodes=[]
  function track(node){
    nodes.push(node)
    return node
  }
  function source(node){
    sources.add(node)
    node.onended=()=>{
      node.onended=null
      sources.delete(node)
      if(!sources.size)done()
    }
    return track(node)
  }
  function release(){
    for(const node of sources){
      node.onended=null
      try{node.stop()}catch{/* Not yet started or already ended. */}
    }
    sources.clear()
    for(const node of nodes)node.disconnect()
    nodes.length=0
  }
  try {
    const t=c.currentTime+.009
    function envelope(node,start,span,gain){
      const a=track(c.createGain())
      a.gain.setValueAtTime(.0001,start)
      a.gain.exponentialRampToValueAtTime(gain,start+.008)
      a.gain.exponentialRampToValueAtTime(.0001,start+span)
      node.connect(a);a.connect(audioBus(c,'ambient'))
    }
    function note(delay,hz,seconds,volume,finish=hz) {
      const osc=source(c.createOscillator()),start=t+delay
      osc.type='sine'
      osc.frequency.setValueAtTime(hz,start)
      osc.frequency.exponentialRampToValueAtTime(finish,start+seconds)
      envelope(osc,start,seconds,volume)
      osc.start(start);osc.stop(start+seconds+.01)
    }
    function soft(delay,hz,len,peak){
      if(!buffer||rate!==c.sampleRate){
        rate=c.sampleRate;buffer=c.createBuffer(1,Math.ceil(rate*.6),rate)
        const data=buffer.getChannelData(0)
        for(let i=0;i<data.length;i++) data[i]=Math.random()*2-1
      }
      const src=source(c.createBufferSource()),filter=track(c.createBiquadFilter())
      src.buffer=buffer
      filter.type='bandpass';filter.Q.value=.86
      filter.frequency.value=hz
      src.connect(filter)
      envelope(filter,t+delay,len,peak)
      src.start(t+delay);src.stop(t+delay+len)
    }
    if(kind==='pay') {
      note(0,880,.18,.042);note(.087,1318.5,.34,.035);note(.09,2637,.165,.008)
      soft(.18,1800,.16,.024)
    }else if(kind==='shake'){
      for(let i=0;i<5;i++){
        soft(.08+i*.145,i%2?2200:1360,.13,.045)
        note(.11+i*.145,1550+i*105,.065,.009,1180)
      }
    }else if(kind==='sip'){
      soft(.52,2350,.46,.047);soft(.68,1740,.28,.024)
      note(.89,380,.14,.02,169);note(1.04,243,.11,.016,134)
    }else if(kind==='eat'){
      note(.32,760,.09,.012,550);note(.41,895,.12,.009,720)
      soft(1.03,1130,.16,.025);soft(1.29,860,.21,.017)
    }else if(kind==='lift'){
      soft(.17,2480,.22,.06);soft(.48,1800,.28,.037)
    }else if(kind==='photo'){
      soft(0,2490,.05,.10);soft(.069,1470,.067,.093);note(.025,560,.062,.028,290)
    }else if(kind==='phone')note(0,622,.09,.018,740)
    return release
  } catch(error) {
    release()
    throw error
  }
}
