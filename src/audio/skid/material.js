// Original mono excitation and lever transients. The two contact patches use
// unrelated loop lengths and seeds, so their bursts don't repeat in sync.
const rate=24000
const banks=new WeakMap()

function noise(seed){
  return ()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/2147483648-1
  }
}

function contact(pcm,road){
  const random=noise(road?719:331)
  let envelope=0,target=0,left=0
  for(let i=0;i<pcm.length;i++){
    if(--left<=0){
      // Pebbles run together over 1–6 ms. Rubber catches and lets go more slowly.
      left=road?24+Math.floor((1+random())*60):240+Math.floor((1+random())*530)
      target=road ? .26+.74*random()**2 : .81+.19*random()
    }
    envelope+=(target-envelope)*(road ? .16 : .009)
    pcm[i]=random()*envelope
  }
}

function lever(pcm,pull){
  const random=noise(pull?179:983)
  // Each tooth excites the small metal pawl and the lower, damped console.
  // On release the latch lifts once and the handle bumps the stop.
  function strike(ms,level,pitch,body){
    const offset=Math.round(ms*rate/1000)
    let low=0,ring=0,previous=0
    const pole=2*.994*Math.cos(2*Math.PI*pitch/rate)
    for(let i=0;i<pcm.length-offset;i++){
      const n=random()
      low+=.095*(n-low)
      const hit=n*Math.exp(-i/37)
      const next=pole*ring-.994**2*previous+hit
      previous=ring
      ring=next
      pcm[offset+i]+=level*(hit*.34+ring*.032+body*low*Math.exp(-i/405))
    }
  }
  if(pull){
    strike(0,.53,1710,.7)
    strike(24,.68,2060,.55)
    strike(43,.72,2330,.63)
    strike(59,1,1280,1.85)
  }else{
    strike(0,.62,2730,.46)
    strike(32,.94,945,2.25)
  }
  for(let i=0;i<pcm.length;i++){
    pcm[i]=.39*Math.tanh(1.65*pcm[i])*Math.min(1,i/6,(pcm.length-1-i)/96)
  }
}

export function material(ctx,name){
  let bank=banks.get(ctx)
  if(!bank){bank=new Map();banks.set(ctx,bank)}
  if(!bank.has(name)){
    const length={rubber:39371,road:30113,pull:3408,release:2832}[name]
    const clip=ctx.createBuffer(1,length,rate)
    const data=clip.getChannelData(0)
    if(name==='rubber'||name==='road')contact(data,name==='road')
    else lever(data,name==='pull')
    bank.set(name,clip)
  }
  return bank.get(name)
}
