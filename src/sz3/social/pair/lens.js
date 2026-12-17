import {scenicView} from './scenery.js'

// The shared camera is a short-lived override. Save the exact local viewpoint,
// including pitch and FOV, once. Never write into the driver, presence or avatar.
export function createPassengerLens(scenery=scenicView) {
  let saved=null
  function restore() {
    if(!saved)return
    const {camera,position,rotation,fov}=saved
    saved=null
    scenery.update(null)
    camera.position.copy(position)
    camera.quaternion.copy(rotation)
    camera.fov=fov
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  function show(camera,peers,id,frame) {
    const peer=peers.find(p=>p.id===id)
    if(!peer||peer.state.pose!==7||peer.state.car!==frame.car)return null
    if(saved&&saved.camera!==camera)restore()
    saved??={camera,position:camera.position.clone(),rotation:camera.quaternion.clone(),fov:camera.fov}
    const {x,y,z,yaw,dx,dy,dz,qx,qy,qz,qw,fov}=frame
    camera.position.set(x+dx,y+dy,z+dz)
    camera.quaternion.set(qx,qy,qz,qw).normalize()
    if(camera.fov!==fov){
      camera.fov=fov
      camera.updateProjectionMatrix()
    }
    camera.updateMatrixWorld()
    scenery.update(frame)
    // Only the matching peer is visible on direct connections. Use one clock
    // for the car and camera even on frames interpolated around a packet gap.
    return [{...peer,state:{...peer.state,x,y,z,yaw}}]
  }
  return {show,restore}
}
