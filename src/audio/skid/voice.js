import {material} from './material.js'

const unit=n=>Number.isFinite(n)?Math.min(1,Math.max(0,n)):0

// Physics already folds straight-line lock and lateral slip into skidIntensity.
// Preserve its fade to zero, even if the rear wheels are still locked.
export function skidMix(v){
  const speed=Number.isFinite(v.speed)?Math.abs(v.speed):0
  const slide=unit(v.skidIntensity),lock=unit(v.rearLock)
  if(speed<=.8||slide<=.015)return null
  const turn=v.drifting?slide:0
  const roll=speed/(speed+15)
  const motion=unit((speed-.8)/6)
  const power=motion*(.32+.94*roll)*Math.sqrt(slide)*(1-Math.exp(-6*slide))
  return {
    hz:580+565*roll+275*slide+185*turn-105*lock,
    focus:7+6*slide+5*turn,
    whine:power*(.38+.39*slide+.25*turn),
    overtone:power*(.105+.16*slide+.145*turn),
    grit:power*(.17+.17*lock+.055*slide),
    roadHz:430+1460*roll+510*slide+360*lock,
    rate:.64+.72*roll+.13*slide,
  }
}

// Exactly one short lever voice and one pair of looping sources per driver.
// Disconnect only our side of the engine bus, including partially built graphs.
function group(ctx){
  const nodes=[],sources=[]
  function track(node){nodes.push(node);return node}
  function source(name,loop){
    const node=track(ctx.createBufferSource())
    node.buffer=material(ctx,name)
    node.loop=loop
    sources.push(node)
    return node
  }
  function stop(){
    for(const node of sources){
      node.onended=null
      try{node.stop()}catch{/* not started */}
    }
    for(const node of nodes)node.disconnect()
    nodes.length=sources.length=0
  }
  return {track,source,stop}
}

export function playLever(ctx,bus,pull,ended){
  const g=group(ctx)
  try{
    const click=g.source(pull?'pull':'release',false)
    click.connect(bus)
    click.onended=()=>{g.stop();ended()}
    click.start()
    return g
  }catch(error){g.stop();throw error}
}

export function startSkid(ctx,bus,mix){
  const g=group(ctx)
  function band(source,hz,q){
    const filter=g.track(ctx.createBiquadFilter()),gain=g.track(ctx.createGain())
    filter.type='bandpass'
    filter.frequency.value=hz
    filter.Q.value=q
    gain.gain.value=0
    source.connect(filter)
    filter.connect(gain)
    gain.connect(bus)
    return {hz:filter.frequency,q:filter.Q,level:gain.gain}
  }
  try{
    const rubber=g.source('rubber',true),road=g.source('road',true)
    const main=band(rubber,mix.hz,mix.focus)
    const shoulder=band(rubber,mix.hz*1.68,10)
    const grit=band(road,mix.roadHz,.76)
    let next=0,releaseAt=null,wander=0
    function update(m){
      const t=ctx.currentTime
      if(!m){
        if(releaseAt===null){
          for(const b of [main,shoulder,grit])b.level.setTargetAtTime(0,t,.032)
          releaseAt=t+.17
        }
        if(t>=releaseAt){g.stop();return false}
        return true
      }
      if(t<next&&releaseAt===null)return true
      next=t+1/40
      releaseAt=null
      // The two contact resonances wander in opposite directions under load.
      wander=.68*wander+.016*(Math.random()*2-1)
      main.hz.setTargetAtTime(m.hz*(1+wander),t,.027)
      main.q.setTargetAtTime(m.focus,t,.05)
      shoulder.hz.setTargetAtTime(m.hz*(1.68-2*wander),t,.033)
      grit.hz.setTargetAtTime(m.roadHz,t,.04)
      main.level.setTargetAtTime(m.whine,t,.024)
      shoulder.level.setTargetAtTime(m.overtone,t,.027)
      grit.level.setTargetAtTime(m.grit,t,.016)
      rubber.playbackRate.setTargetAtTime(m.rate,t,.055)
      road.playbackRate.setTargetAtTime(m.rate*.89,t,.048)
      return true
    }
    update(mix)
    rubber.start()
    road.start()
    return {update,stop:g.stop}
  }catch(error){g.stop();throw error}
}
