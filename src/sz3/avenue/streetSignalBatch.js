import { signalTime } from './trafficView.js'
import * as T from 'three'
import {SIGNAL, streetSignals} from './signalLayout.js'
import {streetColor, streetWalk} from './streetApproaches.js'
import {armBatch} from './armBatch.js'

function pool(geometry,material,n) {
  const mesh=new T.InstancedMesh(geometry,material,n)
  mesh.count=0
  mesh.frustumCulled=false
  mesh.matrixAutoUpdate=false
  mesh.raycast=()=>{}
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  return mesh
}

function finish(mesh,count) {
  mesh.count=count
  if (count) {
    mesh.instanceMatrix.needsUpdate=true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate=true
  }
}

// Both lenses and their actual box enter and leave the camera radius
// together. A second box below the first shares an existing corner pole.
export function streetSignalBatch(geometry,ground) {
  const n=streetSignals.length
  const signalIM=pool(geometry,new T.MeshStandardMaterial({
    vertexColors:true,roughness:.6,metalness:.3}),n)
  const lensIM=pool(new T.CircleGeometry(1,12),new T.MeshBasicMaterial({toneMapped:false}),2*n)
  signalIM.receiveShadow=true
  const colors={red:new T.Color('#ff3824'),yellow:new T.Color('#ffc14e'),green:new T.Color('#29ffd3')}
  const dark=new T.Color('#131518')
  const points=streetSignals.map(({x,z,yaw,stop,secondary})=>{
    const pose=new T.Matrix4().makeRotationY(yaw).setPosition(x,ground,z)
    if (!secondary) return {x,z,pose,stop}
    const side=new T.Matrix4().makeRotationY(Math.atan2(-secondary.fx,-secondary.fz))
      .setPosition(x,ground+SIGNAL.motor-.17,z)
    return {x,z,pose,stop,secondary,side}
  })
  const shared=points.filter(p=>p.side).length
  const box=pool(new T.BoxGeometry(SIGNAL.width,SIGNAL.boxH,SIGNAL.depth),
    new T.MeshStandardMaterial({color:'#1b1e22',roughness:.6,metalness:.3}),shared)
  const lamps=pool(lensIM.geometry,lensIM.material,3*shared)
  signalIM.add(box)
  lensIM.add(lamps)
  signalIM.addEventListener('dispose',()=>{
    box.dispose()
    box.material.dispose()
    box.geometry.dispose()
  })
  lensIM.addEventListener('dispose',()=>lamps.dispose())
  const {supportsChanged,updateArms}=armBatch(signalIM,lensIM,ground,colors,pool,finish)

  const matrix=new T.Matrix4()
  function put(mesh,pose,i,x,y,z,r,color) {
    matrix.makeScale(r,r,1).setPosition(x,y,z).premultiply(pose)
    mesh.setMatrixAt(i,matrix)
    mesh.setColorAt(i,color)
  }
  let lastTime=-1,lastX=Infinity,lastZ=Infinity,lastFar
  function updateStreetSignals(seconds,camera) {
    seconds=signalTime(seconds)
    const {x,z}=camera.position, far=camera.far
    // All game phase boundaries and offsets are whole seconds.
    const tick=Math.floor(seconds)
    if (!supportsChanged(camera) && tick===lastTime && lastFar===far && (x-lastX)**2+(z-lastZ)**2<1) return
    lastTime=tick;lastX=x;lastZ=z;lastFar=far
    let count=0, extra=0
    for (const p of points) {
      if ((x-p.x)**2+(z-p.z)**2>(far+3)**2) continue
      const cue=streetColor(p.stop,seconds)
      const walk=streetWalk(p.stop,seconds)
      signalIM.setMatrixAt(count,p.pose)
      const offset=cue==='red' ? -.103 : cue==='green' ? .103 : 0
      put(lensIM,p.pose,count*2,offset,SIGNAL.motor,SIGNAL.depth/2+.004,.042,colors[cue])
      put(lensIM,p.pose,count*2+1,0,SIGNAL.walk+(walk==='red' ? .04 : -.04),
        SIGNAL.walkD/2+.004,.03,colors[walk])
      if (p.side) {
        box.setMatrixAt(extra,p.side)
        const turn=streetColor(p.secondary,seconds)
        const active=turn==='red'?0:turn==='green'?2:1
        for (let k=0;k<3;k++) put(lamps,p.side,extra*3+k,(k-1)*.103,0,SIGNAL.depth/2+.004,
          k===active ? .042 : .036,k===active?colors[turn]:dark)
        extra++
      }
      count++
    }
    finish(signalIM,count)
    finish(lensIM,2*count)
    finish(box,extra)
    finish(lamps,3*extra)
    updateArms(seconds,x,z,far)
  }
  return {signalIM,lensIM,updateStreetSignals}
}
