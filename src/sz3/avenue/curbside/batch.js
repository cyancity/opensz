import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, MeshStandardMaterial } from 'three'
import { KERB_BAYS, KERB_Y } from './layout.js'
import { bayUV } from './finish.js'

export function bayBatch(map) {
  const positions=[],uv=[],indices=[],ranges=[]
  for(const [i,bay] of KERB_BAYS.entries()){
    const first=positions.length/3, start=indices.length
    for(const p of bay.sections){
      const k=positions.length/3
      positions.push(p.x,KERB_Y,p.z0)
      uv.push(...bayUV(i,p.x,p.inner))
      if(k>first)indices.push(k-2,k-1,k)
      if(p.x===bay.b)break
      positions.push(p.x,KERB_Y,p.z1)
      uv.push(...bayUV(i,p.x,p.outer))
      if(k>first)indices.push(k,k-1,k+1)
    }
    ranges.push({bay,first,last:positions.length/3,start,end:indices.length,alpha:255})
  }
  const geo=new BufferGeometry()
  const colors=new BufferAttribute(new Uint8Array(positions.length/3*4).fill(255),4,true)
  geo.setAttribute('position',new BufferAttribute(new Float32Array(positions),3))
  geo.setAttribute('uv',new BufferAttribute(new Float32Array(uv),2))
  geo.setAttribute('color',colors.setUsage(DynamicDrawUsage))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const material=new MeshStandardMaterial({
    map,vertexColors:true,roughness:.91,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:0,polygonOffsetUnits:-2,
  })
  const mesh=new Mesh(geo,material)
  mesh.name='深南 · 试驾接驳'
  mesh.receiveShadow=true
  mesh.visible=false
  mesh.renderOrder=-1
  mesh.raycast=()=>{}

  // 车位沿 x 排序。只提交近处的连续索引段，过渡区只更新顶点透明度。
  function update({x,y,z}){
    let start=Infinity,end=0,dirty=false
    for(const range of ranges){
      const {bay}=range
      const d=Math.hypot(x-bay.x,y-KERB_Y,z-bay.z)
      const t=Math.max(0,Math.min(1,(30-d)/9))
      const alpha=Math.round(255*t*t*(3-2*t))
      if(alpha){
        start=Math.min(start,range.start)
        end=range.end
      }
      if(alpha===range.alpha)continue
      for(let k=range.first;k<range.last;k++)colors.array[k*4+3]=alpha
      range.alpha=alpha
      dirty=true
    }
    if(dirty)colors.needsUpdate=true
    mesh.visible=end>0
    if(mesh.visible)geo.setDrawRange(start,end-start)
  }
  function dispose(){
    geo.dispose()
    material.dispose()
    map.dispose()
  }
  return {mesh,update,dispose}
}
