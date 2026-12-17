import * as T from 'three'

const tau=Math.PI*2
export const clamp=v=>Math.max(0,Math.min(1,v))
export function smooth(a,b,v){
  const t=clamp((v-a)/(b-a))
  return t*t*(3-2*t)
}
export function tint(color,k=1,mix=null,t=0){
  const c=new T.Color(color)
  if (mix!==null) c.lerp(new T.Color(mix),t)
  return c.multiplyScalar(k)
}
export const power=(v,n)=>Math.sign(v)*Math.pow(Math.abs(v),n)
export const blend=(a,b,t)=>[a,b,clamp(t)]

// An indexed, vertex-coloured skin. Each shape contributes to one surface
// buffer, including the small fittings, so clothing does not multiply draws.
export class Sculpt {
  constructor(){
    this.xyz=[]
    this.rgb=[]
    this.index=[]
    this.joint=[]
    this.weight=[]
    this.palette=new Map()
    this.transform=null
    this.tmp=new T.Vector3()
  }
  v(x,y,z,tone,bone,light=1){
    if (this.transform) {
      const p=this.tmp.set(x,y,z).applyMatrix4(this.transform)
      x=p.x;y=p.y;z=p.z
    }
    const i=this.xyz.length/3
    this.xyz.push(x,y,z)
    let c=tone
    if (!tone.isColor) {
      if (!this.palette.has(tone)) this.palette.set(tone,new T.Color(tone))
      c=this.palette.get(tone)
    }
    this.rgb.push(c.r*light,c.g*light,c.b*light)
    if (Array.isArray(bone)) {
      this.joint.push(bone[0],bone[1],0,0)
      this.weight.push(1-bone[2],bone[2],0,0)
    } else {
      this.joint.push(bone,0,0,0)
      this.weight.push(1,0,0,0)
    }
    return i
  }
  // Rings run from bottom to top. The first vertex lies on +Z, and
  // increasing angles turn right in a front view.
  grid(cols,rows,write,closed=true,reverse=false){
    const base=this.xyz.length/3
    for (let r=0;r<rows;r++) for (let i=0;i<cols;i++) {
      write(r,i/(closed?cols:cols-1),i)
      if (!r || !closed && i===cols-1) continue
      const a=base+(r-1)*cols+i, b=i+1===cols ? a-i : a+1
      if (reverse) this.index.push(a,a+cols,b, b,a+cols,b+cols)
      else this.index.push(a,b,a+cols,b,b+cols,a+cols)
    }
  }
  caps(start,cols,rows){
    const end=start+cols*(rows-1)
    for(let k=1;k<cols-1;k++) this.index.push(start,start+k+1,start+k,end,end+k,end+k+1)
  }
  // Rows: elevation, half width, half depth, lateral offset, depth offset,
  // squareness exponent and optional ambient occlusion.
  loft(rows,color,bone,n=18,shape=null){
    const base=this.xyz.length/3
    this.grid(n,rows.length,(r,u)=>{
      const [y,w,d,x=0,z=0,p=1,light=1]=rows[r]
      const a=tau*u, xx=power(Math.sin(a),p), zz=power(Math.cos(a),p)
      const joint=typeof bone==='function' ? bone(y,r) : bone
      const q={x:x+w*xx,y,z:z+d*zz,light,color}
      if (shape) shape(q,a,xx,zz,r)
      this.v(q.x,q.y,q.z,q.color,joint,q.light)
    })
    this.caps(base,n,rows.length)
  }
  oval(x,y,z,w,h,d,color,bone,n=12,rings=8,tilt=0,turn=0){
    const base=this.xyz.length/3
    const ct=Math.cos(tilt), st=Math.sin(tilt), cs=Math.cos(turn), ss=Math.sin(turn)
    this.grid(n,rings+1,(r,u)=>{
      const phi=(r/rings-.5)*3.13
      const a=w*Math.sin(u*tau)*Math.cos(phi), b=h*Math.sin(phi), c=d*Math.cos(u*tau)*Math.cos(phi)
      const lateral=ct*a-st*b
      this.v(x+cs*lateral+ss*c,y+st*a+ct*b,z+cs*c-ss*lateral,color,bone)
    })
    this.caps(base,n,rings+1)
  }
  // A swept oval along a smooth control path. [x,y,z,radius,half-depth].
  // Hair locks, seams, laces, piping and fingers all use this construction.
  tube(nodes,color,bone,width=.18,n=6,hint=[0,0,1],steps=1){
    const base=this.xyz.length/3, path=[]
    for(let k=0;k<nodes.length;k++){
      const a=nodes[Math.max(0,k-1)], b=nodes[k], c=nodes[Math.min(k+1,nodes.length-1)], d=nodes[Math.min(k+2,nodes.length-1)]
      for(let s=0;s<(k===nodes.length-1?1:steps);s++){
        const t=s/steps, q=[]
        for(let i=0;i<5;i++){
          const x=a[i]??a[3]??width,y=b[i]??b[3]??width,z=c[i]??c[3]??width,w=d[i]??d[3]??width
          q.push(y+.5*t*(z-x+t*(2*x-5*y+4*z-w+t*(3*(y-z)+w-x))))
        }
        path.push(q)
      }
    }
    const up=new T.Vector3(...hint), along=new T.Vector3(), across=new T.Vector3(), out=new T.Vector3()
    const last=new T.Vector3()
    this.grid(n,path.length,(r,u,i)=>{
      const p=path[r]
      if (!i){
        const a=path[Math.max(0,r-1)], b=path[Math.min(r+1,path.length-1)]
        along.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize()
        across.crossVectors(along,up)
        if (across.lengthSq()<.0001) across.crossVectors(along,Math.abs(along.x)<.9?new T.Vector3(1,0,0):new T.Vector3(0,1,0))
        across.normalize()
        if (last.dot(across)<0) across.negate()
        last.copy(across)
        out.crossVectors(across,along)
      }
      const w=Math.max(.006,p[3])*Math.sin(u*tau),d=Math.max(.006,p[4])*Math.cos(u*tau)
      this.v(p[0]+across.x*w+out.x*d,p[1]+across.y*w+out.y*d,p[2]+across.z*w+out.z*d,color,
        typeof bone==='function'?bone(p[1],r):bone)
    })
    this.caps(base,n,path.length)
  }
  geometry(){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3))
    geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(this.joint,4))
    geo.setAttribute('skinWeight',new T.Float32BufferAttribute(this.weight,4))
    geo.setIndex(this.index)
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    return geo
  }
}
