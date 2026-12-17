// Work in the current screen's horizontal axis. A phone can be held either
// landscape way up. Calibrate at rest instead of assuming a flat handset.
export function motionAxis(sample,angle,ios=false){
  if(!sample||![sample.x,sample.y].every(Number.isFinite))return null
  const {x,y,z}=sample
  if(Math.hypot(x,y,Number.isFinite(z)?z:0)<.01)return null
  const a=angle*Math.PI/180
  return (x*Math.cos(a)-y*Math.sin(a))*(ios?1:-1)
}
export function createTilt(){
  let zero=null,filtered=0
  return {
    reset(){zero=null;filtered=0},
    sample(value){
      if(!Number.isFinite(value))return 0
      if(zero===null)zero=value
      const delta=value-zero
      const raw=Math.sign(delta)*Math.min(1,Math.max(0,(Math.abs(delta)-.36)/3.8))
      filtered+=(raw-filtered)*.32
      if(Math.abs(filtered)<.015)filtered=0
      return filtered
    }
  }
}
export function hasMotion(win=globalThis.window){
  return !!win?.DeviceMotionEvent&&win.isSecureContext!==false
}
// Must start synchronously inside the user's gesture on iOS. Never prompt on
// page load, mode switch, focus or after restoring a saved preference.
export async function allowMotion(win=globalThis.window){
  if(!hasMotion(win))return false
  const api=win.DeviceMotionEvent
  try{return !api.requestPermission||await api.requestPermission()==='granted'}
  catch{return false}
}

export function watchMotion(onTurn,onLost,win=window){
  const tilt=createTilt()
  const ios=/iPad|iPhone|iPod/.test(win.navigator.userAgent)||
    (win.navigator.platform==='MacIntel'&&win.navigator.maxTouchPoints>1)
  let last=performance.now(),active=false,angle=null,stopped=false
  function reset(){
    if(active)onTurn(0,false)
    active=false
    tilt.reset()
    last=performance.now()
  }
  function update(event){
    if(stopped||win.document.hidden)return
    const rotation=win.screen?.orientation?.angle??win.orientation??0
    const input=motionAxis(event.accelerationIncludingGravity,rotation,ios)
    if(input===null)return
    if(angle!==rotation){reset();angle=rotation}
    last=performance.now()
    active=true
    onTurn(tilt.sample(input),true)
  }
  const check=setInterval(()=>{
    if(win.document.hidden||stopped)return
    const elapsed=performance.now()-last
    if(active&&elapsed>350){active=false;tilt.reset();onTurn(0,false)}
    if(elapsed>1600){dispose();onLost()}
  },180)
  function dispose(){
    stopped=true
    clearInterval(check)
    win.removeEventListener('devicemotion',update)
    win.document.removeEventListener('visibilitychange',reset)
    reset()
  }
  win.addEventListener('devicemotion',update)
  win.document.addEventListener('visibilitychange',reset)
  return {dispose,reset}
}
