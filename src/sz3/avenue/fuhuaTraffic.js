import {
  ROAD, FLOW_WEST, FLOW_EAST, LANE_M, LANES, laneOffset, medianZ, crossings,
} from '../geo/CoreStreets/layout.js'

// 保持米制测绘坐标与交通的 5m/u 分离。车轮中心、路面画线、车体碰撞用相同的偏移。
export function fuhuaLane(x,dir,lane,out={}) {
  const m=x*5
  const slope=(medianZ(m+2)-medianZ(m-2))/4
  out.x=x
  out.z=(medianZ(m)+dir*laneOffset(lane))/5
  out.yaw=Math.atan2(dir,dir*slope)
  return out
}

// 不把地下通道当成路面斑马线。人进入横道后只阻止尚未进入该横道的车辆。
function crossingAt(x,z,pad=0) {
  const m=x*5, v=z*5-medianZ(m)
  if(Math.abs(v)>16.25+pad*5) return null
  for(const c of crossings) if(Math.abs(m-c.atOffset(v))<2.65) return c
  return null
}

export const FUHUA={
  id:'fuhua', west:FLOW_WEST, east:FLOW_EAST, zMin:-49, zMax:-34,
  groundY:ROAD/5, laneAt:fuhuaLane,
  centres:Array.from({length:LANES},(_,i)=>(i-1)*LANE_M/5),
  radii:[.216,.216,.216], edge:1.17, reserveEdge:1.32,
  counts:[20,22,24], speed:2.31, falloff:.115,
  crossingAt, crossingX:(walk,dir,lane)=>walk.atOffset(dir*laneOffset(lane))/5,
}
