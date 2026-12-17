import {BufferGeometry, Color, Float32BufferAttribute, Uint16BufferAttribute, Vector3} from 'three'

const tau = 2 * Math.PI
const curve = (n,k) => Math.sign(n)*Math.abs(n)**k

// Closed cross sections share their seam and their normals. Only the completed
// vertex/index buffers are kept. No intermediate Object3Ds or materials.
export function mould() {
  const pos=[], rgb=[], indices=[]
  const tone=new Color()
  let last, place
  function vertex([x,y,z,tint,light=1]){
    if(place)[x,y,z]=place(x,y,z)
    pos.push(x,y,z)
    if(tint!==last){tone.setHex(tint);last=tint}
    const k=light*65535
    rgb.push(Math.min(65535,tone.r*k+.5),Math.min(65535,tone.g*k+.5),Math.min(65535,tone.b*k+.5))
  }
  function patch(cols,rows,at,closed=false,caps=false){
    const offset=pos.length/3
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      vertex(at(i,j))
      if(j===0||(!i&&!closed))continue
      const b=offset+cols*(j-1)+i,a=i?b-1:b+cols-1
      indices.push(a,b,a+cols,a+cols,b,b+cols)
    }
    if(!caps)return
    const top=offset+cols*(rows-1)
    for(let i=1;i<cols-1;i++){
      indices.push(offset,offset+i+1,offset+i,top,top+i,top+i+1)
    }
  }
  // [height, half width, half depth, forward, light, lateral]. Exponent
  // below one gives padding with rounded corners rather than a box.
  function loft(tint,rows,n=10,power=1){
    patch(n,rows.length,(i,j)=>{
      const [y,w,d,z,k=1,x=0]=rows[j], a=tau*i/n
      return [x+w*curve(Math.sin(a),power),y,z+d*curve(Math.cos(a),power),tint,k]
    },true,true)
  }
  function oval(tint,x,y,z,w,h,d,n=8,k=1){
    loft(tint,[[-.985,.18,.65],[-.48,.88,.83],[.22,1,1],[.79,.635,1.05],[.99,.16,1]]
      .map(([a,b,l])=>[y+a*h,b*w,b*d,z,k*l,x]),n)
  }
  // Parallel transport keeps the cross section continuous around elbows,
  // hair and the steering rim. Each row is [x,y,z,radius,light].
  function tube(tint,rows,n=6,loop=false){
    const dir=new Vector3(),u=new Vector3(),v=new Vector3()
    const last=rows.length-1
    patch(n,rows.length,(i,j)=>{
      const [x,y,z,r,k=1]=rows[j]
      if(i===0){
        const a=rows[j-1]||rows[loop?last-1:0], b=rows[j+1]||rows[loop?1:last]
        dir.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize()
        if(!j||Math.abs(u.dot(dir))>.998)u.set(Math.abs(dir.x)<.9?1:0,Math.abs(dir.x)<.9?0:1,0)
        v.crossVectors(u,dir).normalize()
        u.crossVectors(dir,v)
      }
      const s=r*Math.sin(tau*i/n), c=r*Math.cos(tau*i/n)
      return [x+u.x*s+v.x*c,y+u.y*s+v.y*c,z+u.z*s+v.z*c,tint,k]
    },true,!loop)
  }
  function finish(){
    const geo=new BufferGeometry()
    geo.setAttribute('position',new Float32BufferAttribute(pos,3))
    geo.setAttribute('color',new Uint16BufferAttribute(rgb,3,true))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    geo.computeBoundingBox()
    geo.computeBoundingSphere()
    return geo
  }
  return {
    patch,loft,oval,tube,finish,
    space:transform=>{place=transform},
    count:()=>indices.length,
  }
}
