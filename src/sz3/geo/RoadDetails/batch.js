import {
  BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, Mesh, MeshStandardMaterial,
} from 'three'
import { roadDetails } from './layout.js'
import { SIZE, tiles } from './atlas.js'

// 5m/u. Static vertices, UVs and surface normals. Only the nearby triangle
// indices change when the camera moves 3m or the user changes the preset.
const ranges=[9,14,20,27]
const CELL=12
const key=(x,z)=>x+4096*z

function batch(quads,material) {
  const n=quads.length, cells=new Map()
  const position=new Float32Array(n*12), uv=new Float32Array(n*8)
  const color=new Uint8Array(n*16), normal=new Int8Array(n*12)
  const order=n*4>65535?new Uint32Array(n*6):new Uint16Array(n*6)
  for(let i=0;i<n;i++){
    const {name,points,alpha,from,to}=quads[i]
    const [sx,sy,w,h]=tiles[name]
    const [a,b,c]=points
    const x=(a[0]+c[0])/2, z=(a[2]+c[2])/2
    const id=key(Math.floor(x/CELL),Math.floor(z/CELL))
    if(!cells.has(id))cells.set(id,[])
    cells.get(id).push(x,z,i*4)
    const dx=c[0]-a[0], dz=c[2]-a[2]
    const down=b[1]<a[1], scale=down?127/Math.hypot(dx,dz):0
    const nx=Math.round(-dz*scale), nz=Math.round(dx*scale)
    for(let j=0;j<4;j++){
      const k=i*4+j
      position.set(points[j],k*3)
      uv[2*k]=(sx+w*(j<2?from:to))/SIZE
      uv[2*k+1]=1-(sy+(j===1||j===2?h:0))/SIZE
      normal[3*k]=nx;normal[3*k+1]=down?0:127;normal[3*k+2]=nz
      color[4*k]=color[4*k+1]=color[4*k+2]=255
      color[4*k+3]=Math.round(alpha*255)
    }
  }
  const geo=new BufferGeometry()
  geo.setAttribute('position',new BufferAttribute(position,3))
  geo.setAttribute('normal',new BufferAttribute(normal,3,true))
  geo.setAttribute('color',new BufferAttribute(color,4,true))
  geo.setAttribute('uv',new BufferAttribute(uv,2))
  const index=new BufferAttribute(order,1).setUsage(DynamicDrawUsage)
  geo.setIndex(index)
  geo.setDrawRange(0,0)
  const mesh=new Mesh(geo,material)
  mesh.receiveShadow=true
  mesh.visible=mesh.matrixAutoUpdate=mesh.frustumCulled=false
  mesh.raycast=()=>{}
  // Draw on the opaque road before the projected fleet shadows and headlamps.
  mesh.renderOrder=1
  function cull({x,y,z},range) {
    const distance=range+1.5
    const r2=distance*distance-(y-.1)*(y-.1)
    let used=0
    if(r2>0){
      const right=Math.floor((x+distance)/CELL),bottom=Math.floor((z+distance)/CELL)
      for(let i=Math.floor((x-distance)/CELL);i<=right;i++){
        for(let j=Math.floor((z-distance)/CELL);j<=bottom;j++){
          const list=cells.get(key(i,j))
          if(!list)continue
          for(let k=0;k<list.length;k+=3) {
            if((list[k]-x)**2+(list[k+1]-z)**2>r2)continue
            const p=list[k+2]
            order[used++]=p;order[used++]=p+1;order[used++]=p+2
            order[used++]=p;order[used++]=p+2;order[used++]=p+3
          }
        }
      }
    }
    mesh.visible=used>0
    geo.setDrawRange(0,used)
    if(used){
      index.clearUpdateRanges()
      index.addUpdateRange(0,used)
      index.needsUpdate=true
    }
  }
  return {mesh,cull}
}

export function makeRoadDetails(map) {
  const group=new Group()
  group.name='路面 · 井盖、排水与养护'
  const fade={value:1}
  const {avenue,other}=roadDetails()
  function layer(list,main) {
    // Match each road's own slope bias. CoreStreets uses -2 depth units on
    // asphalt, -4 on paint. Shennan's asphalt has no slope bias.
    const material=new MeshStandardMaterial({
      map,roughness:.78,metalness:.065,transparent:true,alphaTest:.01,
      depthWrite:false,vertexColors:true,polygonOffset:true,
      polygonOffsetFactor:main?0:-1,polygonOffsetUnits:main?-1:-3,
    })
    material.onBeforeCompile=shader=>{
      shader.uniforms.uRoadFade=fade
      shader.vertexShader='uniform float uRoadFade;\n'+shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\n vColor.a *= 1.0 - smoothstep(0.42,1.0,dot(mvPosition.xyz,mvPosition.xyz)*uRoadFade);')
    }
    const result=batch(list,material)
    result.mesh.name=main?'深南大道 · 路面细节':'福田街区 · 路面细节'
    group.add(result.mesh)
    return result
  }
  const layers=[layer(avenue,true),layer(other,false)]
  let previous=-1,px=0,py=0,pz=0
  return {group,update(position,quality) {
    const range=ranges[Math.min(quality.effects,quality.distance)]
    const {x,y,z}=position
    if(range===previous && (px-x)**2+(py-y)**2+(pz-z)**2<.36)return
    previous=range;px=x;py=y;pz=z
    fade.value=1/(range*range)
    for(const layer of layers)layer.cull(position,range)
  },dispose(){
    for(const {mesh} of layers){mesh.geometry.dispose();mesh.material.dispose()}
    map.dispose()
  }}
}
