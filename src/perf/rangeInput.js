import {useRef} from 'react'

// Some mobile browsers change a range on touchdown, before deciding whether
// the gesture scrolls the sheet. Keep that provisional value out of settings.
// Leave value mapping, step rounding, mouse input and AT to the native input.
export function rangeEvents(press, onValue) {
  function start(e) {
    if (e.pointerType!=='touch'||!e.isPrimary) return
    press.current={id:e.pointerId,x:e.clientX,y:e.clientY,axis:'',pending:null}
  }
  function move(e) {
    const p=press.current
    if (!p||p.id!==e.pointerId||p.axis) return
    const x=Math.abs(e.clientX-p.x),y=Math.abs(e.clientY-p.y)
    if (Math.max(x,y)<6) return
    p.axis=x>y?'x':'y'
    if (p.axis==='x'&&p.pending!==null) onValue(p.pending)
    p.pending=null
  }
  function end(e) {
    const p=press.current
    if (!p||p.id!==e.pointerId) return
    move(e)
    press.current=null
    if (p.pending!==null) onValue(p.pending)
  }
  function cancel(e) {
    if (press.current?.id===e.pointerId) press.current=null
  }
  function change(e) {
    const p=press.current, n=Number(e.target.value)
    if (!p||p.axis==='x') onValue(n)
    else if (!p.axis) p.pending=n
  }
  return {onPointerDown:start,onPointerMove:move,onPointerUp:end,
    onPointerCancel:cancel,onLostPointerCapture:cancel,onChange:change}
}

export function useRangeInput(onValue) {
  return rangeEvents(useRef(null),onValue)
}
