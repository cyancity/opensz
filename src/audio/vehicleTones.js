// Original mono effects, generated once per variant and reused by each vehicle.
// At 24 kHz a full bank uses less than 300 KiB. No microphone or external files.
const rate=24000,tau=2*Math.PI
const lengths={tap:.21,crunch:.38,tear:.63,horn:.33,bike:.26,shift:.12,blip:.18,hiss:.47}
const buffers=new WeakMap()

export function synthVehicleTone(kind) {
  if(!Object.hasOwn(lengths,kind))throw new RangeError('Unknown vehicle sound')
  const out=new Float32Array(Math.ceil(rate*lengths[kind]))
  let seed=0x69ba63,previous=0,low=0
  for(let i=0;i<out.length;i++){
    const t=i/rate
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const noise=seed/2147483648-1
    low+=(noise-low)*.22
    const high=noise-previous
    previous=noise
    const fade=Math.min(1,t*550,(out.length-1-i)/110)
    const wave=f=>Math.sin(tau*f*t)
    let x=0
    if(kind==='horn'||kind==='bike'){
      // Twin vibrating discs. A smaller, higher single disc for the bike.
      const f=kind==='bike'?510:401
      const envelope=Math.min(1,t*52,(lengths[kind]-t)*16)
      x=(wave(f)+.33*wave(f*2)+.15*wave(f*3)
        +(kind==='horn'?.93*wave(497)+.21*wave(994):.25*wave(f*4)))*.31*envelope
    }else if(kind==='hiss'){
      const flutter=1+.55*Math.sin(tau*t*(24-18*t))
      x=(low*.72+high*.17)*Math.exp(-7*t)*flutter
    }else if(kind==='shift'){
      x=(.72*wave(150-420*t)+.5*low+.18*high)*Math.exp(-38*t)
    }else if(kind==='blip'){
      x=(wave(212+270*t)+.35*wave(424+540*t))*.47*Math.sin(Math.PI*t/lengths.blip)**2
    }else{
      // Panel impulse, then a pair of ringing modes, then a ragged metal scrape.
      x=.8*wave(135-225*t)*Math.exp(-22*t)+.54*low*Math.exp(-25*t)
      if(kind!=='tap'){
        x+=(.36*wave(446)+.23*wave(811)+.11*wave(1782))*Math.exp(-13*t)
        x+=high*.21*Math.exp(-27*t)
      }
      if(kind==='tear'){
        const grind=.5+.32*wave(26+25*t)+.18*wave(57)
        x+=(.35*high+.32*wave(1210-690*t)+.18*wave(2600-1090*t))*grind*Math.exp(-3.4*t)
        if(t>.09)x+=.41*wave(89)*Math.exp(-10*(t-.09))
      }
    }
    out[i]=fade*Math.tanh(x)
  }
  return out
}

export function playTone(ctx,destination,kind,volume=1,pitch=1){
  let bank=buffers.get(ctx)
  if(!bank){bank=new Map();buffers.set(ctx,bank)}
  if(!bank.has(kind)){
    const pcm=synthVehicleTone(kind)
    const clip=ctx.createBuffer(1,pcm.length,rate)
    clip.getChannelData(0).set(pcm)
    bank.set(kind,clip)
  }
  const source=ctx.createBufferSource(),gain=ctx.createGain()
  source.buffer=bank.get(kind)
  source.playbackRate.value=pitch
  gain.gain.value=volume
  source.connect(gain)
  gain.connect(destination)
  source.onended=()=>{source.disconnect();gain.disconnect()}
  source.start()
}
