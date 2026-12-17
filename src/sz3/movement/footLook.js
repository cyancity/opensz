import {footPitchRange,radiansForDrag,tiltPitch} from '../../perf/look.js'
export {footPitchRange} from '../../perf/look.js'

const RETURN_SECONDS=.24
const view={yaw:0,pitch:0}
const pendingPitch=[]
let held=false
let elapsed=0,fromYaw=0,fromPitch=0

export const footLook={
  move(dx,dy){
    if(!held)return
    // 保留最短有符号偏角，绕过多圈后松手也不会反向重转。
    const yaw=view.yaw-radiansForDrag(dx)
    view.yaw=Math.atan2(Math.sin(yaw),Math.cos(yaw))
    if(dy)pendingPitch.push(-radiansForDrag(dy,false,1,true))
  },
  start(){
    held=true
    elapsed=0
  },
  end(){held=false},
  reset(){
    held=false
    pendingPitch.length=0
    elapsed=fromYaw=fromPitch=view.yaw=view.pitch=0
  }
}

// 只在相机取景时消费输入，基础俯仰和行走方向始终由原来的控制器维护。
export function stepFootLook(dt,basePitch,first){
  if(pendingPitch.length){
    // 极限区只对向外的拖动减速。同帧换向也要先限幅，再反拖。
    const scale=first?.70:1
    for(const delta of pendingPitch){
      view.pitch=tiltPitch(basePitch+view.pitch,delta*scale,...footPitchRange(first?'first':'third'))-basePitch
    }
    pendingPitch.length=0
  }
  if(held||(!view.yaw&&!view.pitch))return view
  if(!elapsed){
    fromYaw=view.yaw
    fromPitch=view.pitch
  }
  elapsed+=dt
  const t=Math.min(1,elapsed/RETURN_SECONDS)
  const weight=1-t*t*(3-2*t)
  view.yaw=fromYaw*weight
  view.pitch=fromPitch*weight
  return view
}
