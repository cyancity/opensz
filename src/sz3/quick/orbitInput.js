import {makePitchGuard} from '../../perf/look.js'

// A panel can open and close without another pointer event. Cancel only
// this canvas's gesture, without releasing keyboard or pedal input.
const gestures=new WeakMap()
export function cancelOrbitDrag(canvas){
  gestures.get(canvas)?.()
}

// Right drag is a temporary offset. Never feed it into walking or steering.
// Locked and unlocked browsers emit both pointermove and mousemove. Consume
// one stream only, and use window capture so releasing off the canvas works.
export function bindOrbit(win,canvas,{mode,blocked,walk,car}){
  const doc=win.document,events=new AbortController()
  const on=(obj,type,fn)=>obj.addEventListener(type,fn,{capture:true,signal:events.signal})
  const owns=()=>doc.pointerLockElement===canvas
  const guard=makePitchGuard(win)
  let drag=null,tail=null
  function release(){
    const prev=drag
    drag=null
    tail=null
    if(prev?.id!=null&&canvas.hasPointerCapture?.(prev.id))canvas.releasePointerCapture(prev.id)
  }
  function reset(){
    release()
    car.reset()
    walk.reset()
  }
  function down(e){
    if(e.target!==canvas||blocked()||e.ctrlKey||e.metaKey||e.altKey)return
    const right=e.button===2&&(!e.pointerType||e.pointerType==='mouse')
    const camera=mode()==='car'?car:mode()==='walk'?walk:null
    if(!camera||(!right&&(e.button!==0||camera===walk||owns())))return
    if(drag)return
    tail=null
    if(right){
      e.preventDefault()
      camera.start()
    }
    drag={right,camera,mode:mode(),id:e.pointerId,x:e.clientX,y:e.clientY,touch:e.pointerType==='touch'}
    if(!owns()&&e.pointerId!=null){
      try{canvas.setPointerCapture(e.pointerId)}catch{ /* window still receives releases */ }
    }
  }
  function up(e){
    if(!drag||e.pointerId!=null&&drag.id!=null&&drag.id!==e.pointerId||
      e.button!==(drag.right?2:0))return
    const prev=drag
    release()
    if(prev.right)prev.camera.end()
    if(prev.right&&prev.camera===car&&owns())tail={until:e.timeStamp+50,x:0,y:0}
  }
  function move(e){
    if(!drag||owns()||drag.id!==e.pointerId)return
    if(drag.mode!==mode()||blocked()){reset();return}
    if(!drag.touch&&!(e.buttons&(drag.right?2:1))){up({button:drag.right?2:0});return}
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    drag.x=e.clientX;drag.y=e.clientY
    if(dx||dy)drag.camera.move(dx,guard(dy,drag.touch),drag.touch)
    if(drag.right)e.stopImmediatePropagation()
  }
  function relative(e){
    if(!owns()||(!drag&&mode()!=='car'))return
    if(blocked()||drag&&drag.mode!==mode()){reset();return}
    e.stopImmediatePropagation()
    let {movementX:dx=0,movementY:dy=0}=e
    if(!dx&&!dy)return
    // A tiny residual delta must not restart the normal 650 ms hold.
    // Keep slow intentional motion by accumulating it across packets.
    if(tail){
      if(!e.buttons&&e.timeStamp<=tail.until){
        dx=tail.x+=dx
        dy=tail.y+=dy
        if(Math.hypot(dx,dy)<=2)return
      }
      tail=null
    }
    const camera=drag?.camera||car
    camera.move(dx,guard(dy))
  }
  function cancel(e){
    if(drag&&(e.pointerId==null||e.pointerId===drag.id))reset()
  }
  on(win,'pointerdown',down)
  on(win,'mousedown',e=>{if(owns()&&e.button===2&&!drag)down(e)})
  on(win,'pointermove',move)
  on(win,'mousemove',relative)
  on(win,'pointerup',up)
  on(win,'mouseup',up)
  on(win,'pointercancel',cancel)
  on(win,'lostpointercapture',cancel)
  on(win,'blur',e=>{if(e.target===win)reset()})
  on(win,'sz-controls-release',reset)
  on(doc,'visibilitychange',reset)
  on(doc,'pointerlockchange',reset)
  gestures.set(canvas,release)
  return {reset,dispose(){
    if(gestures.get(canvas)===release)gestures.delete(canvas)
    events.abort()
    reset()
  }}
}
