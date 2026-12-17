import { METERS_PER_U, SCENE_BOUNDS } from '../geo/scale.js'

// 分片轮廓只表示已经绘制的区域。地形的连续范围才限定移动，
// 不让一个缺片、内洞或弯角改变原有落点、导航、召车和传送规则。
function inset(margin,scale=1) {
  const {xmin,xmax,zmin,zmax}=SCENE_BOUNDS
  return {
    xmin:(xmin+margin)*scale,xmax:(xmax-margin)*scale,
    zmin:(zmin+margin)*scale,zmax:(zmax-margin)*scale,
  }
}
export const footBounds=Object.freeze(inset(2))
export const fleetBounds=Object.freeze({...inset(4,METERS_PER_U),gradual:true})

// 步行以 u 位移积分。最后 5 米逐渐缩小朝外的分量，入口处一阶连续。
// 两轴互不影响，角落可以直接转向，向内的一步不需要先解除边界状态。
export function footDelta(p,delta,lo,hi) {
  const gap=delta>0?hi-p:p-lo
  if(!delta || gap>=1) return delta
  if(gap<=.0002) return 0
  return delta*gap*(2-gap)
}
