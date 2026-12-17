import {permit,hideRoofPeers} from './permit.js'

let sample=null
export function refreshPeers(){sample?.()}

// Normal presence interpolates 104ms behind the received pose. At shutter
// time read the newest *received* frame, including cancellation or movement.
// Only advance this buffer while the normal roof renderer is suppressed.
export function latest(source,at=performance.now()){
  return source.frames('roof',at+106)
}

export function trackPermits(circle,controls){
  const sync=()=>{
    if(document.hidden){permit.reset();return}
    try{
      const frames=hideRoofPeers()?latest(circle):circle.frames('roof')
      permit.observe(circle.read(),frames,controls.current.walk)
    }catch{permit.reset()}
  }
  sample=sync
  const off=circle.subscribe(sync)
  const timer=setInterval(sync,115)
  document.addEventListener('visibilitychange',sync)
  sync()
  return ()=>{
    off()
    clearInterval(timer)
    document.removeEventListener('visibilitychange',sync)
    if(sample===sync){sample=null;permit.reset()}
  }
}
