// 只做米制运动学，不依赖地图或浏览器。仅对显式启用 gradual 的车辆生效。
// 低速段按约 5 m/s² 的制动距离过渡，剩余几厘米平缓收速。高速补偿项
// 将干预范围控制在最后 100 米内，不在城区正常行驶时逐帧计算根号。
export function outwardLimit(gap) {
  if(gap>=100) return Infinity
  if(gap<=.004) return 0
  return Math.sqrt(4+10*gap)-2+.00011*gap*gap*gap
}

function eased(p,v,lo,hi) {
  if(!v) return v
  const gap=v>0?hi-p:p-lo
  if(gap>=100) return v
  const limit=outwardLimit(gap)
  return v>limit?limit:v< -limit?-limit:v
}

function syncSpeed(v) {
  const magnitude=Math.hypot(v.vx,v.vz)
  if(magnitude<1e-7) v.speed=v.vx=v.vz=0
  else{
    v.speed=Math.sign(v.speed)*magnitude
    v.velYaw=Math.atan2(v.vx,v.vz)
  }
}

// 在场景碰撞扫掠之前限制实际速度与本步位移。方向取世界速度，
// 因此倒车与漂移也只衰减朝外的分量，不调转车头，不打断切向滚动。
export function easeVehicle(v,fromX,fromZ,dt,xmin,xmax,zmin,zmax) {
  const vx=eased(fromX,v.vx,xmin,xmax)
  const vz=eased(fromZ,v.vz,zmin,zmax)
  if(vx===v.vx && vz===v.vz) return
  if(vx!==v.vx) v.x=v.vx>0?Math.min(v.x,fromX+vx*dt):Math.max(v.x,fromX+vx*dt)
  if(vz!==v.vz) v.z=v.vz>0?Math.min(v.z,fromZ+vz*dt):Math.max(v.z,fromZ+vz*dt)
  v.vx=vx
  v.vz=vz
  const prior=v.speed
  syncSpeed(v)
  v.lastAccel+=(v.speed-prior)/dt
}

// 真实接触推出车辆时保留最末的数值保护。恢复自界外位置时允许原地或回走，
// 不把车吸到边线上。这里不创建碰撞、反弹、处罚或车损。
export function guardVehicle(v,fromX,fromZ,xmin,xmax,zmin,zmax) {
  if(v.x>=xmin && v.x<=xmax && v.z>=zmin && v.z<=zmax) return
  const x=Math.max(Math.min(xmin,fromX),Math.min(v.x,Math.max(xmax,fromX)))
  const z=Math.max(Math.min(zmin,fromZ),Math.min(v.z,Math.max(zmax,fromZ)))
  if(x===v.x && z===v.z) return
  if((v.x-x)*v.vx>0) v.vx=0
  if((v.z-z)*v.vz>0) v.vz=0
  v.x=x
  v.z=z
  syncSpeed(v)
}
