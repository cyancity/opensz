import {playTone} from '../vehicleTones.js'
import {enterCarAudio} from '../field/carCues.js'

// Mechanical and wind noise have different buses. Parking a car releases the
// wind source immediately instead of leaving ambient travel noise in the scene.
const noiseByContext=new WeakMap()
function roadNoise(ctx,ambient){
  if(!ambient)return null
  if(!noiseByContext.has(ctx)){
    const noise=ctx.createBuffer(1,24000,24000),samples=noise.getChannelData(0)
    let seed=31
    for(let i=0;i<samples.length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      samples[i]=seed/2147483648-1
    }
    noiseByContext.set(ctx,noise)
  }
  const source=ctx.createBufferSource()
  source.loop=true
  source.buffer=noiseByContext.get(ctx)
  function layer(hz,q){
    const filter=ctx.createBiquadFilter(),gain=ctx.createGain()
    filter.type='bandpass'
    filter.Q.value=q
    filter.frequency.value=hz
    gain.gain.value=0
    source.connect(filter)
    filter.connect(gain)
    gain.connect(ambient)
    return {filter,gain}
  }
  const tyre=layer(230,1.5),wind=layer(1050,.77)
  source.start()
  return {
    update(kph,t){
      const roll=Math.min(kph/115,1)
      const rush=Math.min(kph/235,1)
      tyre.gain.gain.setTargetAtTime(.145*roll,t,.12)
      tyre.filter.frequency.setTargetAtTime(165+260*roll,t,.10)
      wind.gain.gain.setTargetAtTime(.22*rush*rush,t,.15)
      wind.filter.frequency.setTargetAtTime(695+935*rush,t,.12)
    },
    stop(){
      const t=ctx.currentTime
      tyre.gain.gain.setTargetAtTime(0,t,.015)
      wind.gain.gain.setTargetAtTime(0,t,.015)
      source.onended=()=>{
        source.disconnect()
        for(const part of [tyre,wind]){part.filter.disconnect();part.gain.disconnect()}
      }
      source.stop(t+.1)
    },
  }
}

export function createDriveLayers(ctx,profile,out,ambient){
  const road=roadNoise(ctx,ambient)
  const stopCarAudio=enterCarAudio(ctx,profile,ambient)
  const turbo=profile.synth?.turboHiss||0,charger=profile.synth?.superchargerWhine||0
  const oscillator=turbo||charger?ctx.createOscillator():null
  const level=oscillator?ctx.createGain():null
  let boost=0,lastThrottle=0,lastHiss=-1
  if(oscillator){
    oscillator.type=turbo?'sine':'triangle'
    level.gain.value=0
    oscillator.connect(level)
    level.connect(out)
    oscillator.start()
  }
  return {
    update(rpm,speed,throttle,shift,t,dt){
      road?.update(speed,t)
      const ratio=Math.min(1,rpm/profile.rpm.redline)
      if(shift>0)playTone(ctx,out,'shift',.55,profile.cylinders===12?.83:1.09)
      if(shift<0)playTone(ctx,out,'blip',.31,.56+ratio)
      if(!oscillator)return
      if(turbo){
        if((lastThrottle>.44&&throttle<.2||shift>0)&&boost>.22&&t-lastHiss>.3){
          playTone(ctx,out,'hiss',turbo*boost*1.8,.81+boost*.39)
          lastHiss=t
          boost*=.54
        }
        lastThrottle=throttle
        boost+=(ratio*throttle-boost)*(1-Math.exp(-dt*6))
        oscillator.frequency.setTargetAtTime(610+2700*boost,t,.05)
        level.gain.setTargetAtTime(boost*turbo*.11,t,.036)
      }else{
        oscillator.frequency.setTargetAtTime(145+ratio*1910,t,.025)
        level.gain.setTargetAtTime((.13+.87*throttle)*charger*.108*ratio,t,.035)
      }
    },
    stop(){
      stopCarAudio?.()
      road?.stop()
      if(!oscillator)return
      level.gain.setTargetAtTime(0,ctx.currentTime,.012)
      oscillator.onended=()=>{oscillator.disconnect();level.disconnect()}
      oscillator.stop(ctx.currentTime+.09)
    },
  }
}

export function combustionLevel(ratio,throttle,limp,t){
  if(limp && Math.sin(t*37+Math.sin(t*11)*2)>.26)return .19
  if(ratio>=.996&&throttle>.4&&Math.sin(t*61)>0)return .075
  return 1
}
