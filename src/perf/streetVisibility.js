// 大道和街边家具都采用密集实例数组。按相机扇区和距离选前缀，
// 只向显卡上传仍看得到的实例；无需为每棵树额外建立 Object3D。
import { DynamicDrawUsage } from 'three'
import { quality } from './settings.js'
const RANGE=[54,85,133,212]
const records=new WeakMap()
export function filterByView(mesh,factor=1){
  if(mesh.count<32)return mesh
  const matrix=mesh.instanceMatrix, color=mesh.instanceColor
  const n=mesh.count
  // 列表在初始化完成后只读。避免为 useFrame 的逐项筛选创建临时向量。
  const source=matrix.array.slice(), colors=color?.array.slice()
  mesh.frustumCulled=false
  matrix.setUsage(DynamicDrawUsage)
  color?.setUsage(DynamicDrawUsage)
  records.set(mesh,{source,colors,n,factor})
  return mesh
}
function upload(attr,n){
  attr.clearUpdateRanges()
  if(n>0)attr.addUpdateRange(0,attr.itemSize*n)
  attr.needsUpdate=true
}
export function makeVisibility(scene){
  let lastX=1e6,lastZ=1e6,lastYaw=0,lastFov=0,lastDistance=-1,refresh=0
  const batches=[]
  return function update(camera,dt){
    refresh-=dt
    if(refresh<=0){
      refresh=2.5
      batches.length=0
      scene.traverse(m=>{if(records.has(m))batches.push(m)})
      lastDistance=-1
    }
    const {x,z}=camera.position,q=camera.quaternion
    const yaw=Math.atan2(-2*(q.x*q.z+q.w*q.y),2*(q.x*q.x+q.y*q.y)-1)
    const fov=camera.fov*camera.aspect
    if((lastX-x)**2+(lastZ-z)**2<2.25&&Math.abs(lastYaw-yaw)<.095&&
       fov===lastFov&&lastDistance===quality.distance)return
    lastX=x;lastZ=z;lastYaw=yaw;lastFov=fov;lastDistance=quality.distance
    const fx=Math.sin(yaw),fz=Math.cos(yaw)
    const a=Math.atan(Math.tan(camera.fov*Math.PI/360)*camera.aspect)+.25
    const cone=Math.cos(a), range=RANGE[quality.distance]
    for(let j=0;j<batches.length;j++){
      const m=batches[j],{source,colors,n,factor}=records.get(m)
      const r2=(range*factor)**2, dest=m.instanceMatrix.array, c=m.instanceColor?.array
      let used=0
      for(let i=0;i<n;i++){
        const k=i*16,dx=source[k+12]-x,dz=source[k+14]-z,dist2=dx*dx+dz*dz
        // 留出近场阴影、相机俯仰和快速转头的缓冲距离。
        if(dist2>r2 || (dist2>625 && dx*fx+dz*fz<Math.sqrt(dist2)*cone-12))continue
        const d=used*16
        for(let k2=0;k2<16;k2++)dest[d+k2]=source[k+k2]
        if(colors){c[used*3]=colors[i*3];c[used*3+1]=colors[i*3+1];c[used*3+2]=colors[i*3+2]}
        used++
      }
      m.count=used
      if(used>0){upload(m.instanceMatrix,used);if(c)upload(m.instanceColor,used)}
    }
  }
}
