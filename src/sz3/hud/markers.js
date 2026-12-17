const directions = ['前方','右前方','右方','右后方','后方','左后方','左方','左前方']
const arrows = '↑↗→↘↓↙←↖'

// 街景坐标的 +z 朝南，yaw 从 +z 转向 +x，屏幕方向则顺时针为正。
export function directionTo([x,z],[tx,tz],heading) {
  if (x===tx && z===tz) return {glyph:'◎',label:'已到达'}
  const turns = Math.round((heading - Math.atan2(tx-x,tz-z))*4/Math.PI)
  const index = (turns%8+8)%8
  return {glyph:arrows[index],label:directions[index]}
}

import {p0Sample} from '../qualityProbe/samples.js'
export function drawCalledCar(ctx,view,vehicle,project) {
  if (!Number.isFinite(vehicle?.x) || !Number.isFinite(vehicle?.z)) {
    if(import.meta.env?.DEV)p0Sample?.trialIcon(false)
    return
  }
  const [x,y]=project(view,vehicle.x/5,vehicle.z/5)
  const dx=x-view.w/2, dy=y-view.h/2
  const d=Math.hypot(dx,dy)
  // 近距离时用引线让开中心的玩家箭头，远处贴住圆形地图内缘。
  const radius=Math.min(Math.max(d,30),Math.min(view.w,view.h)/2-21)
  const sx=view.w/2+(d?dx/d:0)*radius, sy=view.h/2+(d?dy/d:-1)*radius
  ctx.save()
  ctx.strokeStyle='#563421'
  ctx.lineWidth=3
  if(d<radius){
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(sx,sy);ctx.stroke()
  }
  ctx.translate(sx,sy)
  ctx.fillStyle='#ff845f'
  ctx.beginPath();ctx.arc(0,0,17,0,2*Math.PI);ctx.fill();ctx.stroke()
  ctx.fillStyle='#fff'
  ctx.beginPath()
  ctx.moveTo(-11,6);ctx.lineTo(-11,-2);ctx.lineTo(-7,-9);ctx.lineTo(7,-9)
  ctx.lineTo(11,-2);ctx.lineTo(11,6);ctx.closePath();ctx.fill()
  ctx.fillRect(-9,5,4,4);ctx.fillRect(5,5,4,4)
  ctx.fillStyle='#563421'
  ctx.fillRect(-6,-6,12,5)
  ctx.fillRect(-9,1,4,3);ctx.fillRect(5,1,4,3)
  if(import.meta.env?.DEV)p0Sample?.trialIcon(true)
  ctx.restore()
}
