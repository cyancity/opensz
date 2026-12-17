import {BufferGeometry} from 'three'

// face.js starts with a rigid 101 × 93 grid and two caps. Preserve the
// portrait seam, the nose centreline and both ends of the chin profile.
// Only the FIRST surface is replaced. All hair, glasses, ears and clothing
// keep every original attribute and triangle.
const cols=[0,4,8,12,16,17,18,19,20,24,28,32,36,40,44,48,50,52,56,60,64,68,72,76,80,81,82,83,84,88,92,96,100]
const rows=[0,1,2,4,6,8,10,12,17,22,27,31,36,41,46,51,56,61,65,70,75,80,81,82,84,86,88,89,90,91,92]
const end=101*92
const fullCount=6*(100*92+99)
const tinyCount=6*((cols.length-1)*(rows.length-1)+cols.length-2)

// Reject a new topology rather than applying old indices to a new head.
function matches(a){
  if(!(a instanceof Uint16Array)||a.length<=fullCount||a.length%3)return false
  let n=0
  for(let y=0;y<92;y++)for(let x=0;x<100;x++){
    const i=y*101+x
    if(a[n++]!==i||a[n++]!==i+1||a[n++]!==i+101||
       a[n++]!==i+1||a[n++]!==i+102||a[n++]!==i+101)return false
  }
  for(let x=1;x<100;x++){
    if(a[n++]!==0||a[n++]!==x+1||a[n++]!==x||
       a[n++]!==end||a[n++]!==end+x||a[n++]!==end+x+1)return false
  }
  return n===fullCount
}

// Called once on a newly sculpted street companion, before any GPU upload.
// [original face | unchanged rest | distant face] = two immutable ranges on
// ONE index, with 11,892 extra bytes. No second surface until actually used.
export function prepareFace(near){
  const index=near.index
  if(!index||near.groups.length||near.drawRange.start||near.drawRange.count!==Infinity||
    !matches(index.array))return null
  let n=index.count
  const packed=new Uint16Array(n+tinyCount)
  packed.set(index.array)
  for(let r=1;r<rows.length;r++)for(let c=1;c<cols.length;c++){
    const up=rows[r-1]*101,down=rows[r]*101,left=cols[c-1],right=cols[c]
    packed[n++]=up+left;packed[n++]=up+right;packed[n++]=down+left
    packed[n++]=up+right;packed[n++]=down+right;packed[n++]=down+left
  }
  for(let i=1;i<cols.length-1;i++){
    packed[n++]=0;packed[n++]=cols[i+1];packed[n++]=cols[i]
    packed[n++]=end;packed[n++]=end+cols[i];packed[n++]=end+cols[i+1]
  }
  near.setDrawRange(0,index.count)
  index.array=packed
  index.count=n
  return {near,far:null}
}

function farView(pair){
  if(pair.far)return pair.far
  const {near}=pair,far=new BufferGeometry()
  for(const name in near.attributes)far.setAttribute(name,near.attributes[name])
  far.setIndex(near.index)
  far.setDrawRange(fullCount,near.index.count-fullCount)
  far.boundingSphere=near.boundingSphere
  pair.far=far
  return far
}

// Use the actual buffer and the animated eyes in camera space. Include
// head depth and off-axis projection. The longest distance between any
// two face vertices is 27.89 cm. Round up to 28.5 for tilt and breathing.
function projectedSquared(eyes,scale,camera,canvas){
  if(!canvas||!(canvas.width>0&&canvas.height>0&&scale>0)||!camera?.isPerspectiveCamera)return Infinity
  const v=camera.matrixWorldInverse.elements,p=camera.projectionMatrix.elements
  const {x,y,z}=eyes,margin=27*scale
  const depth=-(x*v[2]+y*v[6]+z*v[10]+v[14])-margin
  if(!(depth>0))return Infinity
  const u=x*v[0]+y*v[4]+z*v[8]+v[12],w=x*v[1]+y*v[5]+z*v[9]+v[13]
  const slope=(Math.sqrt(u*u+w*w)+margin)/depth
  const px=Math.max(Math.abs(p[0])*canvas.width,Math.abs(p[5])*canvas.height)*14.25*scale/depth
  return px*px*(1+slope*slope)
}

// Each body owns ONLY its own timing and mesh selection. Changing a peer's
// distance must never change another peer's drawRange, even in one frame.
export function createFaceSelector(){
  let quiet=0
  const selector={pair:null,frame,restore}
  function restore(mesh){
    quiet=0
    if(selector.pair)mesh.geometry=selector.pair.near
  }
  function frame(mesh,eyes,scale,dt,camera,canvas){
    const pair=selector.pair
    if(!pair)return
    const size=projectedSquared(eyes,scale,camera,canvas)
    if(!(size>0&&size<25))restore(mesh)
    else if(size<4.5*4.5){
      quiet+=Math.min(.1,Math.max(0,dt))
      if(quiet>=.3-1e-8)mesh.geometry=farView(pair)
    }else quiet=0
  }
  return selector
}
