import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export function seeded(n) {
  return () => ((n = Math.imul(1664525,n)+1013904223 >>> 0) / 4294967296)
}
export function texture(w,h,draw) {
  const c=document.createElement('canvas')
  c.width=w; c.height=h
  draw(c.getContext('2d'),w,h)
  const t=new T.CanvasTexture(c)
  t.anisotropy=8
  t.colorSpace=T.SRGBColorSpace
  t.wrapS=t.wrapT=T.RepeatWrapping
  return t
}

export function radial() {
  return texture(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64)
    for (const [a,n] of [[0,.96],[.2,.73],[.52,.34],[.8,.08],[1,0]]) g.addColorStop(a,'rgba(255,255,255,'+n+')')
    c.fillStyle=g;c.fillRect(0,0,128,128)
  })
}

export function batch(group,geometry,material,shadows=false) {
  const points=[]
  const temp=new T.Object3D()
  const add=(color,x,y,z,w=1,h=1,d=1,ry=0,rx=0,rz=0) => {
    temp.position.set(x,y,z); temp.rotation.set(rx,ry,rz,'YXZ'); temp.scale.set(w,h,d)
    temp.updateMatrix()
    points.push([temp.matrix.clone(), color])
  }
  add.flush=()=>{
    const mesh=new T.InstancedMesh(geometry,material,points.length)
    const c=new T.Color()
    points.forEach(([m,tint],i)=>{
      mesh.setMatrixAt(i,m)
      if(tint!=null)mesh.setColorAt(i,c.set(tint))
    })
    mesh.castShadow=shadows
    mesh.receiveShadow=true
    mesh.matrixAutoUpdate=false
    mesh.raycast=()=>{}
    group.add(mesh)
    points.length=0
    return mesh
  }
  return add
}

// 叶片顶点的折线轮廓、叶脉和渐变随同整树一起实例化。
export function palm() {
  const pos=[],color=[],idx=[]
  const rnd=seeded(171)
  const a=new T.Color(),b=new T.Color()
  for(let i=0;i<17;i++){
    const yaw=i*2.399, dx=Math.cos(yaw), dz=Math.sin(yaw)
    const len=.75+rnd()*.34-i*.014, height=.16+i*.036, bend=.57-(i/17)*.53
    a.set(i%2?'#246744':'#23583f'); b.set(i%2?'#81b74e':'#58a359')
    for(let j=0;j<=9;j++){
      const t=j/9, u=t*len, w=(j===9?.001:.012+Math.sin(t*Math.PI)**.8*.078)*(j%2?.53:1)
      // Trunk top is 2.09 before tree scale. Anchor the base of every
      // frond inside that cap and arch the spine out from it.
      const y=2.055+.135*(1-(1-t)**6)+Math.sin(t*1.92)*height-t*t*bend
      const n=pos.length/3
      for(const s of [-1,0,1]){
        const k=Math.min(1,t*.64+(s===0?.24:0))
        color.push(a.r+(b.r-a.r)*k,a.g+(b.g-a.g)*k,a.b+(b.b-a.b)*k)
        pos.push(dx*u-s*dz*w,y-Math.abs(s)*w*.56,dz*u+s*dx*w)
      }
      if(j) idx.push(n-3,n-2,n,n,n-2,n+1,n-2,n-1,n+1,n+1,n-1,n+2)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(color,3))
  g.setIndex(idx);g.computeVertexNormals()
  return g
}

// A small tiling canopy gives the trimmed hedges depth without stacking
// hundreds of intersecting foliage clumps along each side of the road.
export function leafTexture() {
  const rnd=seeded(1709)
  return texture(256,128,(c,w,h)=>{
    c.fillStyle='#a7b6a4'
    c.fillRect(0,0,w,h)
    const tones=['#b5c7a2','#829683','#ececc7','#d2e3c9','#f7f4d8','#b7ceae']
    for(let i=0;i<3400;i++){
      const x=rnd()*w,y=rnd()*h
      c.fillStyle=tones[Math.floor(rnd()*tones.length)]
      c.beginPath()
      c.ellipse(x,y,1+rnd()*2,.65+rnd(),rnd()*Math.PI,0,Math.PI*2)
      c.fill()
    }
  })
}

// Unit volume with a bevel at the clipped crown. Side UVs follow the
// perimeter, the top projects in plan. No bottom face hidden in the ground.
export function hedgeGeometry() {
  const ring=[[-.5,-.39],[-.471,-.5],[-.16,-.485],[.18,-.5],[.471,-.49],[.5,-.39],
    [.5,.39],[.471,.5],[.18,.486],[-.16,.5],[-.471,.493],[-.5,.39]]
  const pos=[],uv=[],colors=[],idx=[],rnd=seeded(214)
  function vertex(x,y,z,u,v,shade) {
    pos.push(x,y,z)
    uv.push(u,v)
    colors.push(shade,shade,shade)
  }
  const n=ring.length
  for(const [width,height,tone] of [[.975,0,.43],[1,.70,.90],[.985,.92,1.04],[.955,.99,1.28]]) {
    const start=pos.length/3
    let length=0
    for(let i=0;i<=n;i++){
      const [x,z]=ring[i%n]
      if(i>0) length+=Math.hypot((x-ring[i-1][0])*3.6,z-ring[i-1][1])
      const y=i===n?pos[3*start+1]:height*(1-.036*rnd())
      vertex(x*width,y,z*width,length,y,tone)
      if(start>0&&i<n){
        const p=start+i,q=p-n-1
        idx.push(q,p,q+1,q+1,p,p+1)
      }
    }
  }
  const center=pos.length/3
  vertex(0,1,0,0,0,1.32)
  for(let i=0;i<n;i++){
    const k=(center-n-1+i)*3
    const [x,y,z]=pos.slice(k,k+3)
    vertex(x,y,z,3.6*x,2*z,1.28)
    idx.push(center,center+(i+1)%n+1,center+i+1)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

export function clusters(flower=false) {
  const rnd=seeded(flower?62:221), parts=[]
  for(let i=0;i<(flower?8:7);i++){
    const g=new T.IcosahedronGeometry(1,0)
    const r=.32+rnd()*.24, a=i*2.4
    g.scale(r,r*(flower?.61:.81),r)
    g.translate(.42*Math.cos(a),(i/8)*.31,.36*Math.sin(a))
    const attrs=[]
    const p=g.getAttribute('position')
    for(let k=0;k<p.count;k++){
      const c=.6+.57*Math.max(0,p.getY(k)+.4)
      attrs.push(c,c,c)
    }
    g.setAttribute('color',new T.Float32BufferAttribute(attrs,3))
    parts.push(g)
  }
  const result=mergeGeometries(parts)
  parts.forEach(g=>g.dispose())
  return result
}

export function signAtlas(group) {
  const panels=[], slots=[]
  const sign=(key,draw,x,y,z,w,h,yaw,flat=false)=>{
    let i=slots.findIndex(s=>s.key===key)
    if(i<0){i=slots.length;slots.push({key,draw})}
    panels.push({i,x,y,z,w,h,yaw,flat})
  }
  sign.flush=()=>{
    const cols=4, rows=Math.ceil(slots.length/cols)
    const map=texture(cols*768,rows*256,(c)=>{
      slots.forEach(({draw},i)=>{
        c.save()
        c.translate((i%cols)*768,Math.floor(i/cols)*256)
        c.beginPath();c.rect(0,0,768,256);c.clip()
        c.textAlign='center';c.textBaseline='middle'
        draw(c,(value,x,y,font,max,color='#fff')=>{
          c.fillStyle=color;c.font='bold '+font+'px "Microsoft YaHei",sans-serif'
          c.fillText(value,x,y,max)
        })
        c.restore()
      })
    })
    const geos=panels.map(({i,x,y,z,w,h,yaw,flat})=>{
      const g=new T.PlaneGeometry(w,h)
      const uv=g.attributes.uv
      for(let k=0;k<4;k++){
        uv.setXY(k,(i%cols+.007+uv.getX(k)*.986)/cols,1-(Math.floor(i/cols)+.99-uv.getY(k)*.98)/rows)
      }
      if(flat) g.rotateX(-Math.PI/2)
      g.rotateY(yaw);g.translate(x,y,z)
      return g
    })
    const mesh=new T.Mesh(mergeGeometries(geos),new T.MeshBasicMaterial({map,toneMapped:false,alphaTest:.36}))
    geos.forEach(g=>g.dispose())
    group.add(mesh)
  }
  return sign
}
