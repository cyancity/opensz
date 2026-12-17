import {DynamicDrawUsage,Quaternion,Vector3} from 'three'
import {Sculpt,tint} from '../avatar/modeling.js'
import {hexColor} from '../avatar/appearance.js'
import {surface} from './props.js'

const cuffs=new WeakMap()
const radial=9, rings=6
function dirty(attr,anchor){
  attr.clearUpdateRanges()
  attr.addUpdateRange((anchor+radial)*3,radial*rings*3)
  attr.needsUpdate=true
}

// Keep the wrist and the first half of the sleeve rigid. Beyond this ring
// the forearm bends down towards the viewer, independent of the bag's yaw.
function sleeve(geometry,anchor){
  const {position,normal}=geometry.attributes
  position.setUsage(DynamicDrawUsage)
  normal.setUsage(DynamicDrawUsage)
  const centre=i=>{
    const p=new Vector3(),v=new Vector3()
    for(let k=0;k<radial;k++)p.add(v.fromBufferAttribute(position,i+k))
    return p.divideScalar(radial)
  }
  const start=centre(anchor),axis=centre(anchor+radial).sub(centre(anchor-radial)).normalize()
  const profile=Array.from({length:radial},(_,i)=>new Vector3().fromBufferAttribute(position,anchor+i).sub(start))
  geometry.userData.sleeve={anchor,radial,rings}
  cuffs.set(geometry,{start,axis,profile,point:new Vector3(),goal:new Vector3(),tangent:new Vector3(),
    offset:new Vector3(),turn:new Quaternion()})
  return geometry
}

// Camera-space +Z is forward in the grip rig. The entire last ring (including
// its cap) must project below the screen, even in ultrawide or portrait mode.
// Update just the 54 sleeve vertices, retaining the same indexed draw.
export function fitSleeve(geometry,m,camera){
  const {position,normal}=geometry.attributes
  const {anchor}=geometry.userData.sleeve
  const {start,axis,profile,point,goal,tangent,offset,turn}=cuffs.get(geometry)
  const proj=camera.projectionMatrix.elements
  point.copy(start).applyQuaternion(m.rotation).add(m.point)
  const z=Math.max(camera.near*500+10,Math.min(point.z-11,m.point.z*.63))
  const narrow=Math.max(0,Math.min(1,(1.12-camera.aspect)/.67))
  const x=Math.min(1.29,Math.max(.91,m.side*point.x*proj[0]/point.z+.44))+.69*narrow
  goal.set(m.side*x*z/proj[0],Math.min(point.y-12,-(z+10)/proj[5]-9),z)
  goal.sub(m.point).applyQuaternion(turn.copy(m.rotation).invert()).sub(start)
  const bend=Math.min(12,goal.length()*.32)
  for(let r=1;r<=rings;r++){
    const t=r/rings
    point.copy(start).addScaledVector(axis,2*t*(1-t)*bend).addScaledVector(goal,t*t)
    tangent.copy(goal).multiplyScalar(t).addScaledVector(axis,(1-2*t)*bend).normalize()
    turn.setFromUnitVectors(axis,tangent)
    for(let j=0;j<radial;j++){
      const i=anchor+r*radial+j
      offset.copy(profile[j]).applyQuaternion(turn).multiplyScalar(1+.18*t)
      position.setXYZ(i,point.x+offset.x,point.y+offset.y,point.z+offset.z)
      offset.normalize()
      normal.setXYZ(i,offset.x,offset.y,offset.z)
    }
  }
  dirty(position,anchor)
  dirty(normal,anchor)
}

// The world avatar's hands are already skinned. This close-up is seen only
// from eye level. Separate finger paths let the thumb sit on the screen,
// fingers curl around a cup and both cords pass through the closed fist.
export function gripGeometry(item,side,skin,cloth){
  const m=new Sculpt(),s=side
  const palm=tint(hexColor(skin,'#fcdcc5'))
  const fabric=tint(hexColor(cloth,'#4fd2d9'),.94,0x43546a,.1)
  const nail=tint(palm,.97,0xffded9,.38)
  const crease=tint(palm,.8,0x9b5542,.13)
  function path(nodes,tone=palm,width=.83,steps=2){
    m.tube(nodes.map(([x,y,z,...tail])=>[s*x,y,z,...tail]),tone,0,width,radial,[0,1,0],steps)
  }
  function oval(x,y,z,w,h,d,c=palm,angle=0){
    m.oval(s*x,y,z,w,h,d,c,0,12,7,s*angle)
  }
  const phone=item==='phone',bag=item==='bag',bite=item==='bite',bowl=item==='bowl'
  const x=bag?3.47:phone?4.59:bite?3.85:bowl?9.43:5.81
  const y=bag?2.16:phone?-3.84:bite?-1.24:bowl?-2.35:-.58
  const wrist=phone?-2:bag?-1.1:-5.16
  // Taper the forearm from a dressed cuff down to the carpal bones.
  path([[x,y,wrist*.38,1.93,3.34],[x+1.23,y-1.2,wrist,2.09,3.02],
    [x+3.53,y-3.76,wrist-3.33,2.71,3.36],
    [x+7.66,y-8.6,wrist-5.76,3.89,4.16],[x+12.06,y-13.81,wrist-7.29,4.15,4.41]])
  path([[x+7.17,y-7.83,wrist-5.34,4.23,4.87],[x+8.61,y-9.47,wrist-6.28,4.33,5.02],
    [x+10.09,y-10.95,wrist-6.83,5.06,5.26],[x+12.41,y-13.65,wrist-7.8,5.18,5.39],
    [x+16,y-18,wrist-9.6,5.51,5.69],[x+21,y-24,wrist-12.3,5.8,6.16],
    [x+25.5,y-30,wrist-15.1,6.1,6.58]],fabric)
  const anchor=m.xyz.length/3-(rings+1)*radial
  path([[x+7.52,y-8.23,wrist-5.55,4.32,4.96],
    [x+8.05,y-8.78,wrist-5.89,4.36,5.02]],tint(fabric,.66),.3,1)
  if(bag){
    oval(2.93,1.52,-.28,2.51,3.69,4.12,palm,-.21)
    for(let i=0;i<4;i++){
      const z=2.84-i*1.78
      path([[2.07,.76,z,1],[2.06,-1.1,z,.96],[1.28,-2.17,z,.88],
        [-.46,-2.09,z,.79],[-1.41,-1.1,z,.73],[-1.43,-.04,z,.51]],tint(palm,.93+i*.021))
    }
    path([[3.7,2.58,-1.63,1.56],[2.04,1.57,-2.22,1.26],
      [.19,.97,-2.12,1.06],[-.98,.8,-1.63,.77]])
    oval(-.32,.82,-2.99,.61,.45,.11,nail,-.26)
  }else if(bite){
    oval(3.79,-1.24,.85,2.34,3.82,2.66,palm,.15)
    path([[3.86,1.29,1.46],[1.67,1.95,1.43],[.52,1.63,.77],[-.53,1.27,-.39,.66]])
    path([[3.55,.18,2.12],[1.69,.19,1.8],[.15,-.03,.74],[-.69,-.17,-.59,.69]])
    for(let i=0;i<2;i++)path([[3.34,-1.28-i*1.51,2.27],[1.61,-1.5-i*1.39,1.88],
      [.16,-1.62-i*1.31,.48],[.54,-1.8-i*1.24,-.97,.64]])
    path([[4.16,-1.85,-1.27,1.56],[2.68,-.57,-1.69,1.2],[.68,.72,-.87,.96],[-.29,.49,-.54,.69]])
    oval(.5,.74,-1.78,.7,.41,.11,nail,.16)
  }else if(bowl){
    oval(9.27,-2.39,-.54,1.97,3.72,3.71,palm,-.22)
    for(let i=0;i<4;i++){
      const z=(i-1.5)*1.65
      path([[8.97,-2.88,z],[7.27,-4.56,z],[5.15,-5.47,z],[3.13,-5.78,z,.69]])
    }
    path([[9.61,-1.63,-2.47,1.34],[9.29,.66,-3.09,1.13],[8.81,2.99,-3.64,.91],[7.74,3.72,-3.81,.72]])
    oval(8.23,3.68,-4.56,.72,.43,.11,nail,-.18)
  }else if(phone){
    oval(4.76,-3.36,.89,1.69,3.98,1.92,palm,-.09)
    for(let i=0;i<4;i++){
      const h=-6.01+i*1.67
      path([[4.43,h,.98,.91],[3.81,h+.34,1.81,.84],[1.48,h+.64,1.67,.72],[-.24,h+1.03,1.39,.54]])
    }
    path([[5.33,-4.61,-.13,1.47],[4.34,-3.03,-1.54,1.23],
      [3.59,-1.76,-1.58,1.03],[2.95,-.9,-1.46,.91],[2.33,-.51,-1.33,.64]])
    oval(2.78,-.93,-2.18,.81,.5,.124,nail,-.76)
    oval(4.15,-2.98,-2.69,.56,.044,.055,crease,.76)
  }else{
    const r=item==='tea'?4.19:3.89
    oval(r+1.69,-.74,-.7,2.03,4.01,3.78,palm,-.15)
    for(let i=0;i<4;i++){
      const h=-3.54+i*1.72,radius=r+h*.076, reach=i===0?.24:i===3?-.83:-1.39
      path([[radius+1.5,h,-.31,.96],[radius+1.04,h+.16,1.63,.9],
        [radius*.8+.65,h+.21,radius*.65,.87],[radius*.48,h+.29,radius+.22,.8],
        [reach,h+.34,radius+.79,.62]],tint(palm,.917+i*.023))
    }
    path([[r+2.11,.29,-2.07,1.49],[r+1.06,1.45,-3.06,1.38],
      [r-.44,2.12,-4.08,1.23],[r-2.23,2.24,-5.08,1.02],[r-3.11,2.14,-5.12,.65]])
    oval(r-2.51,2.24,-6.01,.79,.515,.12,nail,-.046)
    oval(r-.82,2.11,-5.55,.048,.51,.061,crease,-.11)
  }
  return sleeve(surface(m),anchor)
}
