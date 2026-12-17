import {BufferGeometry, Color, Float32BufferAttribute, Vector3} from 'three'

// Append directly into a single indexed, vertex-coloured part per rigid body.
// Local offsets let the parked variant bake all joints into the same buffers.
export class Parts {
  constructor(light){
    this.light=light
    this.p=[]; this.n=[]; this.c=[]; this.i=[]
    this.at(0,0,0)
  }
  at(x,y,z){
    this.x=x; this.y=y; this.z=z
    return this
  }
  vertex(p,n,c){
    this.p.push(p.x+this.x,p.y+this.y,p.z+this.z)
    this.n.push(n.x,n.y,n.z)
    this.c.push(c.r,c.g,c.b)
  }
  quad(a,b,c,d){
    this.i.push(a,b,d,b,c,d)
  }
  box(color,x,y,z,w,h,d){
    const c=new Color(color),center=new Vector3(x,y,z),size=[w/2,h/2,d/2]
    for(let axis=0;axis<3;axis++)for(const s of [-1,1]){
      const n=new Vector3().setComponent(axis,s)
      const u=(axis+1)%3,v=(axis+2)%3,base=this.p.length/3
      for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
        const p=n.clone().multiplyScalar(size[axis])
        this.vertex(p.setComponent(u,a*size[u]).setComponent(v,s*b*size[v]).add(center),n,c)
      }
      this.quad(base,base+1,base+2,base+3)
    }
  }
  rod(color,r,a,b,sides){
    this.tube(color,r,[a,b],sides)
  }
  tube(color,r,points,sides=this.light?5:8,loop=false){
    const c=new Color(color),path=points.map(p=>new Vector3(...p))
    const count=path.length,base=this.p.length/3
    const t=new Vector3(),u=new Vector3(),v=new Vector3(),n=new Vector3(),p=new Vector3()
    for(let j=0;j<count;j++){
      const prev=path[j-1]??path[loop?count-1:0]
      const next=path[j+1]??path[loop?0:count-1]
      t.subVectors(next,prev).normalize()
      if(!j){
        if(Math.abs(t.x)<.85)u.set(1,0,0)
        else u.set(0,1,0)
      }
      v.crossVectors(t,u).normalize()
      u.crossVectors(v,t)
      for(let k=0;k<sides;k++){
        const a=k*2*Math.PI/sides
        n.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(v,Math.sin(a))
        this.vertex(p.copy(path[j]).addScaledVector(n,r),n,c)
        if(j||loop){
          const a0=base+((j+count-1)%count)*sides,b0=base+j*sides,l=(k+1)%sides
          this.quad(a0+k,a0+l,b0+l,b0+k)
        }
      }
    }
    if(!loop&&r>.5){
      for(let k=1;k<sides-1;k++){
        const end=base+(count-1)*sides
        this.i.push(base,base+k+1,base+k,end,end+k,end+k+1)
      }
    }
  }
  // Sweep a shallow folded sheet along the wheel, including its underside.
  fender(path,y,z,paint,edge){
    const body=new Color(paint),trim=new Color(edge)
    const cross=[[-3,-.8,trim],[-2.4,.5,trim],[-1.4,.8,body],
      [1.4,.8,body],[2.4,.5,trim],[3,-.8,trim],[0,-.4,trim]]
    const radial=new Vector3(),p=new Vector3(),n=new Vector3(),count=cross.length
    for(let j=0;j<path.length;j++){
      const [,h,d]=path[j],base=this.p.length/3
      radial.set(0,h-y,d-z).normalize()
      for(let i=0;i<count;i++){
        const [x,r,c]=cross[i]
        p.set(x,h,d).addScaledVector(radial,r)
        n.copy(radial).multiplyScalar(i===6?-1:1)
        n.x=(Math.abs(x)>2?x*.42:0)
        this.vertex(p,n.normalize(),c)
        const a=base+i,b=base+(i+1)%count
        if(j)this.quad(a-count,a,b,b-count)
      }
    }
  }
  // Horizontal sections [height, half width, half length, centre Z].
  loft(color,x,rows,sides=this.light?8:14){
    const c=new Color(color),p=new Vector3(),n=new Vector3()
    for(let j=0;j<rows.length;j++){
      const [y,w,d,z]=rows[j],base=this.p.length/3
      const lo=rows[j-1]??rows[j],hi=rows[j+1]??rows[j]
      for(let k=0;k<sides;k++){
        const a=k*2*Math.PI/sides,s=Math.sin(a),co=Math.cos(a)
        const incline=((lo[1]-hi[1])*s*s+(lo[2]-hi[2])*co*co)/(hi[0]-lo[0])
        this.vertex(p.set(x+w*s,y,z+d*co),n.set(s,incline,co).normalize(),c)
        if(j){
          const b=base+k,e=base+(k+1)%sides
          this.quad(b-sides,e-sides,e,b)
        }
      }
    }
    const end=this.p.length/3-sides,start=end-(rows.length-1)*sides
    for(let k=1;k<sides-1;k++)this.i.push(start,start+k+1,start+k,end,end+k,end+k+1)
  }
  geometry(scale=1){
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(this.p,3))
    g.setAttribute('normal',new Float32BufferAttribute(this.n,3))
    g.setAttribute('color',new Float32BufferAttribute(this.c,3))
    g.setIndex(this.i)
    if(scale!==1)g.scale(scale,scale,scale)
    g.computeBoundingSphere()
    return g
  }
}
