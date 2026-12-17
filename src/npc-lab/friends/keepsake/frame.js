import {Vector3} from 'three'

const delta=(u,v)=>Math.atan2(Math.sin(u-v),Math.cos(u-v))
export function gap(a,b){
  if(!a||!b||![a.x,a.y,a.z,a.height,b.x,b.y,b.z,b.height].every(Number.isFinite))return '等两个人都站稳，再试一次。'
  if(Math.min(a.height,b.height)<.23||Math.max(a.height,b.height)>.51)return '等两个人都站稳，再试一次。'
  const d=Math.hypot(b.x-a.x,b.z-a.z)
  // A normal stop at the two capsule radii (.066 + .060) must work.
  if(d<.125)return '靠得太近了，往旁边挪一步再合影。'
  if(d>1.6)return '离得有点远，走近一些再合影。'
  if(Math.abs(a.y-b.y)>.064)return '台阶有高差，换到旁边的平地再拍。'
  return ''
}
export function framing(a,b,heading){
  const dx=b.x-a.x,dz=b.z-a.z
  const normal=Math.atan2(dz,-dx)
  const ay=a.y+(a.offset||0),by=b.y+(b.offset||0)
  const y=(ay+by+.715*(a.height+b.height))*.5
  // Leave headroom for the taller guest and enough shoulder room for the
  // shorter one, including a small difference in pavement elevation.
  const above=Math.max(ay+1.06*a.height,by+1.06*b.height)-y
  const below=y-Math.min(ay+.68*a.height,by+.68*b.height)
  return {x:(a.x+b.x)/2,z:(a.z+b.z)/2,y,halfHeight:Math.max(.248,above/.59,below/.43),
    yaw:Math.abs(delta(normal,heading))<=Math.PI/2?normal:normal+Math.PI,
    distance:Math.hypot(dx,dz)}
}

// Set only the temporary phone camera and the render model. No changes
// to the player's saved yaw, player/actor position, city pin or route.
export function compose(camera,base,turn=0,pitch=0){
  const k=Math.tan(camera.fov*Math.PI/360)/camera.zoom
  const reach=Math.max(.48,base.halfHeight/k,(base.distance*.5+.082)/(k*camera.aspect*.63))
  const yaw=base.yaw+turn,angle=.127-pitch,r=reach*Math.cos(angle)
  camera.position.set(base.x+r*Math.sin(yaw),base.y+reach*Math.sin(angle),base.z+r*Math.cos(yaw))
  camera.lookAt(base.x,base.y,base.z)
  camera.updateMatrixWorld()
  return camera
}
const obstruction='两个人之间有遮挡，换到旁边的空地再拍。'
const adjust='拖动取景，让两人的脸都留在画面里。'
function projected(camera,p,h,offset=0){
  // Horizontal shoulder offset is measured in camera space.
  const q=new Vector3(p.x,p.y+(p.offset||0)+h*p.height,p.z)
  q.applyMatrix4(camera.matrixWorldInverse)
  if(!(-q.z>camera.near&&-q.z<camera.far))return null
  q.x+=offset
  q.applyMatrix4(camera.projectionMatrix)
  if(!Number.isFinite(q.x+q.y)||Math.abs(q.x)>.764||q.y>.65||q.y<-.52)return null
  return q
}

export function pairInFrame(camera,a,b,clear,withFacing=true){
  const reason=gap(a,b)
  if(reason)return reason
  if(!camera?.isPerspectiveCamera||!(camera.aspect>0))return '镜头准备中'
  const eye=camera.position
  const heads=[]
  for(const p of [a,b]){
    if(eye.y-p.y<.065||!clear(eye,p))return obstruction
    const head=projected(camera,p,.91),width=p.height*.16
    if(!head||!projected(camera,p,1.06)||!projected(camera,p,.68,-width)||
      !projected(camera,p,.68,width))return adjust
    heads.push(head)
  }
  const [m,n]=heads
  if(Math.abs(m.x-n.x)*camera.aspect<.112)return '两张脸重叠了，试着向旁边转一点。'
  if(withFacing&&Number.isFinite(b.yaw)&&Math.abs(delta(b.yaw,Math.atan2(eye.x-b.x,eye.z-b.z)))>1.1){
    return '等我转过来，马上就好。'
  }
  return ''
}

// Pick a clear side once. Manual drags never snap to a different side,
// and no candidate is allowed to move either actor across the street.
export function findFrame(camera,a,b,yaw,clear){
  if(!camera?.isPerspectiveCamera||gap(a,b))return null
  const target=framing(a,b,yaw)
  const probe=camera.clone()
  for(const extra of [0,.24,-.24,Math.PI,Math.PI+.24,Math.PI-.24,.47,-.47]){
    const base={...target,yaw:target.yaw+extra}
    compose(probe,base)
    if(!pairInFrame(probe,a,b,clear,false))return base
  }
  return null
}
