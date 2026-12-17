const CELL=8, MARGIN=2
const key=(i,j)=>i*4096+j
const range=[0,6,10,14]
const clamp=(x,max)=>Number.isFinite(x) ? Math.max(0,Math.min(x,max)) : 0
export const CAPACITY=128

export function makeField(sites) {
  const basins=new Map(),spray=new Map()
  for (const p of sites) {
    const grid=p.splash ? spray : basins
    const id=key(Math.floor(p.x/CELL),Math.floor(p.z/CELL))
    if (!grid.has(id)) grid.set(id,[])
    grid.get(id).push(p)
  }
  return {
    basins,spray,withSpray:false,origin:new Float32Array(CAPACITY*4),
    shape:new Float32Array(CAPACITY*4),flow:new Float32Array(CAPACITY*4),
    x:Infinity,z:Infinity,count:0,dirty:false,range:0,level:0,
    time:0,gain:0,night:0,motion:false,air:false,
  }
}

// 仅在相机走出预留范围或切档时换批。多取的一圈在着色器里已经完全透明。
function gather(f,x,z) {
  f.x=x
  f.z=z
  f.dirty=true
  f.count=0
  f.withSpray=f.air
  // 先保留全部真实积水。低档、减弱动态、车内和雨后不上传瞬间溅点。
  gatherCells(f,f.basins,x,z)
  if (f.withSpray && f.count<CAPACITY) gatherCells(f,f.spray,x,z)
}

function gatherCells(f,grid,x,z) {
  const r=f.range+MARGIN
  for (let i=Math.floor((x-r)/CELL);i<=Math.floor((x+r)/CELL);i++) {
    for (let j=Math.floor((z-r)/CELL);j<=Math.floor((z+r)/CELL);j++) {
      const cell=grid.get(key(i,j))
      if (!cell) continue
      for (let n=0;n<cell.length;n++) {
        const p=cell[n]
        if ((p.x-x)**2+(p.z-z)**2>r*r) continue
        const k=4*f.count++
        f.origin[k]=p.x
        f.origin[k+1]=p.y
        f.origin[k+2]=p.z
        f.origin[k+3]=p.height
        f.shape[k]=p.radius
        f.shape[k+1]=p.angle
        f.shape[k+2]=p.seed
        f.shape[k+3]=p.period
        f.flow[k]=p.dx ?? (.045+.032*p.seed)*p.height
        f.flow[k+1]=p.dz ?? -.03*p.height
        f.flow[k+2]=p.eave ? 1 : 0
        f.flow[k+3]=p.splash ? 1 : 0
        if (f.count===CAPACITY) return
      }
    }
  }
}

// quality 可直接传持续被调节器更新的对象。时间只累加活动帧，后台恢复不追帧。
export function tickField(f,props,camera,delta,systemReduce,hidden) {
  f.dirty=false
  const level=Math.floor(clamp(props.quality?.effects ?? 2,3))
  const limit=clamp(props.maxDistance ?? 14,range[level])
  const target=clamp(props.intensity,1)
  if (!target || !limit) {
    f.gain=0
    f.air=false
    return 0
  }
  if (hidden) return 0
  if (!props.paused) {
    const dt=clamp(delta,.08)
    f.gain+=(target-f.gain)*(1-Math.exp(-dt*3))
    f.night=clamp(props.night?.value ?? props.night,1)
    if (!systemReduce && !props.reducedMotion && level>1) f.time+=dt
  }
  f.level=level
  f.motion=level>1 && !systemReduce && !props.reducedMotion
  f.air=f.motion && !props.inVehicle
  const {x,y,z}=camera
  if (!f.gain || y>6 || y<0 || !Number.isFinite(x+z+y)) return 0
  if (limit!==f.range || f.withSpray!==f.air || (x-f.x)**2+(z-f.z)**2>MARGIN*MARGIN) {
    f.range=limit
    gather(f,x,z)
  }
  return f.count
}

export function syncBatch(mesh,field,count,air,screenHeight=720) {
  const geo=mesh.geometry
  // 隐藏中的雨丝也要标记更新，避免出车或升档复用旧地块。
  if (field.dirty) {
    geo.attributes.aOrigin.needsUpdate=true
    geo.attributes.aShape.needsUpdate=true
    geo.attributes.aFlow.needsUpdate=true
  }
  mesh.visible=count>0 && (!air || field.air)
  if (!mesh.visible) return
  geo.instanceCount=count
  if (air) geo.setDrawRange(0,field.level===3 ? 12 : 6)
  const u=mesh.material.uniforms
  u.uHeight.value=screenHeight
  u.uTime.value=field.time
  u.uRange.value=field.range
  u.uNight.value=field.night
  u.uGain.value=field.gain
  u.uMotion.value=field.motion ? 1 : 0
}
