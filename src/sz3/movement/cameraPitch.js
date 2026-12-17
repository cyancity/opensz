import {MAX_PITCH_STEP} from '../../perf/look.js'

// 步行、取景和驾驶轮流接管同一台 YXZ 相机。只过渡最终视线，
// 不插值碰撞位置，也不把旧机位的角度写回新机位的输入范围。
const frames=new WeakMap()
export function settlePitch(camera,mode,dt){
  const target=camera.rotation.x
  let frame=frames.get(camera)
  if(!frame){
    frames.set(camera,{mode,last:target,from:target,time:0,duration:0})
    return
  }
  if(frame.mode!==mode){
    frame.mode=mode
    frame.from=frame.last
    frame.time=0
    frame.duration=Math.max(.14,Math.abs(target-frame.last)*.23)
  }
  let next=target
  if(frame.time<frame.duration){
    frame.time+=Math.min(.05,Math.max(0,dt))
    const t=Math.min(1,frame.time/frame.duration)
    next=frame.from+(target-frame.from)*t*t*(3-2*t)
  }
  // 碰撞缩臂、低帧回正也可能使 lookAt 的结果突变。常规拖动不加滞后。
  frame.last=Math.max(frame.last-MAX_PITCH_STEP,Math.min(frame.last+MAX_PITCH_STEP,next))
  if(frame.last!==target)camera.rotation.x=frame.last
}
