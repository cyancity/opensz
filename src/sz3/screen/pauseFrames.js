import {onPauseChange} from './pause.js'
import {resetTouch} from '../touch/input.js'

function release(){
  resetTouch()
  window.dispatchEvent(new Event('sz-controls-release'))
}

export function bindPauseFrames(get){
  let saved=null
  function resume(){
    if(!saved)return
    const {frameloop,elapsed}=saved
    saved=null
    const state=get()
    state.setFrameloop(frameloop)
    state.clock.elapsedTime=elapsed
    state.invalidate()
  }
  const off=onPauseChange(stop=>{
    // 清掉触屏以及步行、驾驶各自的按键队列，包括后台收到的按键。
    release()
    if(!stop)return resume()
    const state=get()
    if(state.frameloop==='never')return
    // R3F 的 setFrameloop 会 stop/start 并两次归零。保留上一帧的镜头时间，
    // 仅让 start 重置 delta 的基准。清掉待渲染帧，避免 never 模式用 RAF 时间戳推进。
    saved={frameloop:state.frameloop,elapsed:state.clock.elapsedTime}
    state.setFrameloop('never')
    state.clock.elapsedTime=saved.elapsed
    state.internal.frames=0
  })
  return ()=>{off();resume()}
}
