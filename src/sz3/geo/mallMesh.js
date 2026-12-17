import * as T from 'three'
// 面片在米制局部坐标里创建，然后按材质合批。网格不用每帧遍历上千个场景节点。
const paint=new T.Color()
const colors=new Map()
function rgb(hex){
  if(!colors.has(hex))colors.set(hex,paint.set(hex).toArray())
  return colors.get(hex)
}
const uvAll=[0,0,1,1]
export class Batch {
  constructor(){this.p=[];this.c=[];this.uv=[];this.i=[]}
  quad(a,b,c,d,tint='#ffffff',uv=uvAll){
    const i=this.p.length/3
    const col=rgb(tint)
    this.p.push(...a,...b,...c,...d)
    this.c.push(...col,...col,...col,...col)
    this.uv.push(uv[0],uv[1],uv[2],uv[1],uv[2],uv[3],uv[0],uv[3])
    this.i.push(i,i+1,i+2,i,i+2,i+3)
  }
  triangle(a,b,c,tint){
    const i=this.p.length/3,col=rgb(tint)
    this.p.push(...a,...b,...c);this.c.push(...col,...col,...col)
    this.uv.push(0,0,1,0,1,1);this.i.push(i,i+1,i+2)
  }
  box(x,y,z,w,h,d,color,yaw=0){
    const cs=w*.5*Math.cos(yaw),sn=w*.5*Math.sin(yaw),dx=d*.5*Math.sin(yaw),dz=d*.5*Math.cos(yaw)
    const a=[x-cs+dx,y-h/2,z+sn+dz],b=[x+cs+dx,y-h/2,z-sn+dz],c=[x+cs-dx,y-h/2,z-sn-dz],f=[x-cs-dx,y-h/2,z+sn-dz]
    const A=[a[0],y+h/2,a[2]],B=[b[0],y+h/2,b[2]],C=[c[0],y+h/2,c[2]],F=[f[0],y+h/2,f[2]]
    this.quad(a,b,B,A,color);this.quad(b,c,C,B,color);this.quad(c,f,F,C,color);this.quad(f,a,A,F,color)
    this.quad(A,B,C,F,color);this.quad(a,f,c,b,color)
  }
  pole(x,y,z,r,top,h,color,n=9){
    for(let i=0;i<n;i++){
      const a=i*Math.PI*2/n,b=(i+1)*Math.PI*2/n
      const u=[Math.sin(a),Math.cos(a)],v=[Math.sin(b),Math.cos(b)]
      const c=[x+top*v[0],y+h,z+top*v[1]],d=[x+top*u[0],y+h,z+top*u[1]]
      this.quad([x+r*u[0],y,z+r*u[1]],[x+r*v[0],y,z+r*v[1]],c,d,color)
      if(top)this.triangle(d,c,[x,y+h,z],color)
    }
  }
  bake(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.c,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    g.setIndex(this.i);g.computeVertexNormals();g.computeBoundingSphere()
    return g
  }
}

// Static plaza meshes only, after normal generation and before first upload.
// Keep positions, indices and texture coordinates lossless. The City street
// sampler and CoreStreets use Batch.bake() directly and are unaffected.
export function packPlazaAttributes(g,bucket) {
  for(const name of ['normal','color']){
    const src=g.getAttribute(name)
    if(!src||src.itemSize!==3||src.normalized||!(src.array instanceof Float32Array))continue
    const signed=name==='normal',scale=signed?32767:65535
    const packed=signed?new Int16Array(src.array.length):new Uint16Array(src.array.length)
    let safe=true
    for(let i=0;i<packed.length;i++){
      const v=src.array[i]
      if(!(v<=1.000001&&v>=(signed?-1.000001:0))){safe=false;break}
      packed[i]=Math.round(v*scale)
    }
    if(safe)g.setAttribute(name,new T.BufferAttribute(packed,3,true))
  }
  const uv=g.getAttribute('uv')
  if(bucket!=='ground'&&bucket!=='faces'&&uv?.array.every(v=>v===0||v===1))g.deleteAttribute('uv')
  return g
}
export function plane(x,z,yaw){
  const cs=Math.cos(yaw),sn=Math.sin(yaw)
  function point(u,y,d){return [x+cs*u+sn*d,y,z-sn*u+cs*d]}
  return {
    point,
    rect(b,u,y,d,w,h,color,uv){
      b.quad(point(u-w/2,y-h/2,d),point(u+w/2,y-h/2,d),point(u+w/2,y+h/2,d),point(u-w/2,y+h/2,d),color,uv)
    },
    box(b,u,y,d,w,h,t,color){
      const p=point(u,y,d)
      b.box(...p,w,h,t,color,yaw)
    },
    bar(b,x0,y0,x1,y1,d,r,color){
      const dx=x1-x0,dy=y1-y0,k=r/(2*Math.hypot(dx,dy))
      b.quad(point(x0+k*dy,y0-k*dx,d),point(x1+k*dy,y1-k*dx,d),point(x1-k*dy,y1+k*dx,d),point(x0-k*dy,y0+k*dx,d),color)
    }
  }
}
export function paving(b,x0,z0,x1,z1,y,tint='#ffffff',repeat=3){
  b.quad([x0,y,z1],[x1,y,z1],[x1,y,z0],[x0,y,z0],tint,[0,0,(x1-x0)/repeat,(z1-z0)/repeat])
}
