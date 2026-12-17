import * as T from 'three'
import {streetArms,ARM} from './streetArms.js'
import {streetColor} from './streetApproaches.js'

// 复用原有角灯的相位和材质。支架、遮檐和灯箱合一批，透镜另一批。
// 所有矩阵一次写好，移动/变灯时只复制仍在视野内的实例。
export function armBatch(signalIM,lensIM,ground,colors,pool,finish) {
  const {bar,barH,level,width,height,depth,radius,pitch}=ARM
  const steel=new T.Color('#75828a'),clamp=new T.Color('#536069'),black=new T.Color('#141d26')
  const off=new T.Color('#090e14')
  const rims={red:new T.Color('#b82e24'),yellow:new T.Color('#ce941c'),green:new T.Color('#068d71')}
  const points=streetArms().map(arm=>{
    const {x,z,yaw,reach,side}=arm
    const pose=new T.Matrix4().makeRotationY(yaw).setPosition(x,ground,z)
    const matrix=(u,y,v,w,h,d)=>new T.Matrix4().makeScale(w,h,d).setPosition(u,y,v).premultiply(pose)
    const span=reach+.218, center=side*reach
    // 套筒抱住已有立杆，灯箱上沿嵌入横梁。朝路口的遮檐略伸出灯面。
    const parts=[
      [matrix(0,bar-.016,0,.10,.105,.102),clamp],
      [matrix(side*span/2,bar,0,span,barH,.057),steel],
      [matrix(center,level,0,width,height,depth),black],
      [matrix(center,level+height/2-.009,.073,width+.018,.018,.093),black],
    ]
    const lenses=[-1,0,1].map(i=>{
      const u=center+i*pitch
      return [matrix(u,level,depth/2+.003,.079,.079,1),
        matrix(u,level,depth/2+.006,radius,radius,1)]
    })
    return {arm,parts,lenses}
  })
  const boxes=pool(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.68,metalness:.24}),4*points.length)
  const lights=pool(lensIM.geometry,lensIM.material,4*points.length)
  signalIM.add(boxes)
  lensIM.add(lights)
  signalIM.addEventListener('dispose',()=>{
    boxes.dispose()
    boxes.material.dispose()
    boxes.geometry.dispose()
  })
  lensIM.addEventListener('dispose',()=>lights.dispose())
  // 路灯实例由 streetVisibility 独立裁剪。共杆灯近处保留 1.5 u 的视点更新
  // 余量；远处只取正前方约 22° 内、155 m 内的杆。最短街具距离是 270 m，
  // 这个角度也落在其视锥外扩和转头余量以内。原地回头时无需等到下一秒。
  const shared=points.filter(p=>p.arm.lamp)
  function supportsChanged({position:{x,z},quaternion:q,far}){
    const fx=q ? -2*(q.x*q.z+q.w*q.y) : 0
    const fz=q ? 2*(q.x*q.x+q.y*q.y)-1 : 0
    const near2=Math.min(23.5,far)**2, far2=Math.min(31,far)**2
    let changed=false
    for(const p of shared){
      const dx=p.arm.x-x,dz=p.arm.z-z,d2=dx*dx+dz*dz
      const show=d2<=near2 || (d2<=far2 && dx*fx+dz*fz>.925*Math.sqrt(d2))
      if(p.show!==show){p.show=show;changed=true}
    }
    return changed
  }
  function updateArms(time,x,z,far){
    let count=0
    for(const {arm,parts,lenses,show} of points){
      if(arm.lamp ? !show : (arm.x-x)**2+(arm.z-z)**2>(far+3)**2) continue
      const cue=streetColor(arm.stop,time)
      const active=cue==='red'?0:cue==='green'?2:1
      const base=count*4
      for(let k=0;k<4;k++){
        boxes.setMatrixAt(base+k,parts[k][0])
        boxes.setColorAt(base+k,parts[k][1])
      }
      for(let k=0;k<3;k++){
        lights.setMatrixAt(base+k,lenses[k][0])
        lights.setColorAt(base+k,k===active?rims[cue]:off)
      }
      lights.setMatrixAt(base+3,lenses[active][1])
      lights.setColorAt(base+3,colors[cue])
      count++
    }
    finish(boxes,4*count)
    finish(lights,4*count)
  }
  return {supportsChanged,updateArms}
}
