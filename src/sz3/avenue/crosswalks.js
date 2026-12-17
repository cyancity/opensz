import { CURB_RETURN, EDGE, STOPS, TURN_LINKS, hasArm, junctionAt, roadZ, slopeAt, turnAt } from './axis.js'

// 主横道与自动步行的过街点一致，辅横道沿两侧的步行轴铺设。
// 西段斜率较大，不能拿路口中心的一个 z 坐标画整条横道。
export function crosswalkBars() {
  const bars=[]
  const along = (x,d,kind)=>{
    const z=roadZ(x,d)+d*2.51
    bars.push({x,z,w:.105,h:.66,yaw:-Math.atan(slopeAt(x,d)),kind,d})
  }
  for(const stop of STOPS) for(const d of [-1,1]) {
    const x=stop.x-d*(stop.half-.57)
    const end=roadZ(x,1)+EDGE-.045
    for(let z=roadZ(x,-1)-EDGE+.09;z<end;z+=.19)
      bars.push({x,z,w:.65,h:.094,yaw:0,kind:'main',d})
    if(!hasArm(stop,d)) continue
    for(let u=stop.x-stop.half+1.25;u<stop.x+stop.half-1.12;u+=.21)
      along(u,d,'arm')
  }
  // 左右相邻的上下匝道有时共用一个过街区域，以同一个节距排布，避免重复刷漆。
  const used=new Set()
  for(const {median,d,quads} of TURN_LINKS) {
    if(median) continue
    const start=Math.ceil(Math.min(...quads.map(q=>q.x0))/.21)
    const end=Math.max(...quads.map(q=>q.x1))
    for(let i=start;i*.21<end;i++){
      const x=i*.21, id=2*i+(d>0?1:0)
      if(used.has(id) || junctionAt(x,-CURB_RETURN)) continue
      const z=roadZ(x,d)+d*2.51
      if(!turnAt(x,z)) continue
      along(x,d,'ramp')
      used.add(id)
    }
  }
  return bars
}
