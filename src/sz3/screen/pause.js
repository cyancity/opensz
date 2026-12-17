// 页面级状态独立于 Canvas 的挂载周期。切换窗口焦点、打开菜单都不暂停。
const listeners=new Set()
const hidden=()=>globalThis.document?.hidden||globalThis.document?.visibilityState==='hidden'
let away=false,paused=!!hidden()
export const isPaused=()=>paused||!!hidden()

function sync(){
  const next=away||!!hidden()
  if(next===paused)return
  paused=next
  for(const fn of listeners)fn(paused)
}
// BFCache 中 visibilitychange 和 pageshow 的顺序不固定，两者都就绪才恢复。
globalThis.document?.addEventListener?.('visibilitychange',sync)
globalThis.window?.addEventListener?.('pagehide',()=>{away=true;sync()})
globalThis.window?.addEventListener?.('pageshow',()=>{away=false;sync()})

export function onPauseChange(fn){
  listeners.add(fn)
  if(paused)fn(true)
  return ()=>listeners.delete(fn)
}

// 返回取消函数，可直接作为 effect 清理。排队中的旧回调也必须核对剩余时间。
export function afterPlayTime(fn,ms){
  let left=ms,end,timer,done=false
  function cancel(){
    done=true
    clearTimeout(timer)
    off()
  }
  function check(){
    if(done||isPaused())return
    const remaining=end-performance.now()
    if(remaining>0){
      timer=setTimeout(check,remaining)
      return
    }
    cancel()
    fn()
  }
  function change(stop){
    if(stop){
      clearTimeout(timer)
      if(end!=null)left=Math.max(0,end-performance.now())
    }else{
      end=performance.now()+left
      timer=setTimeout(check,left)
    }
  }
  const off=onPauseChange(change)
  if(!paused)change(false)
  return cancel
}
