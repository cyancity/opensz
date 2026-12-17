import * as T from 'three'

// Keep the catalogue and Vite base intact. Insert the LOD and gzip suffix
// before an optional version query or fragment. Never request the raw models.
export function vehicleUrl(car,lod) {
  return car.url.replace(/\.glb(?:\.gz)?(?=[?#]|$)/i,(lod?'.lod'+lod:'')+'.glb.gz')
}

export function proceduralVehicle(car,lod) {
  return prepareVehicle(car.preview(T,lod))
}

// Each request has its own signal. Aborting GLTFLoader's shared manager
// would also cancel the new stage car or other clients of the decoder.
export async function readVehicle(loader,url,signal,readBinaryResponse) {
  const response=await fetch(url,{signal})
  // Static servers may send index.html and HTTP 200 for a missing LOD.
  if (!response.ok || response.headers.get('content-type')?.includes('text/html')) {
    throw new Error('No vehicle model at '+url+' ('+response.status+')')
  }
  const data=await readBinaryResponse(response)
  signal.throwIfAborted?.()
  if (data.byteLength<12 || new DataView(data).getUint32(0,true)!==0x46546c67) {
    throw new Error('Invalid GLB at '+url)
  }
  const {scene}=await loader.parseAsync(data,url.slice(0,url.lastIndexOf('/')+1))
  try {
    signal.throwIfAborted?.()
    return prepareVehicle(scene)
  } catch(error) {
    releaseVehicle(scene)
    throw error
  }
}

function resources(scene) {
  const geometry=new Set(),materials=new Set(),textures=new Set(),skeletons=new Set()
  scene.traverse(node=>{
    if (node.geometry) geometry.add(node.geometry)
    if (node.skeleton) skeletons.add(node.skeleton)
    if (node.material) for(const m of Array.isArray(node.material)?node.material:[node.material]) {
      if (!m || materials.has(m)) continue
      materials.add(m)
      for(const value of Object.values(m)) if(value?.isTexture) textures.add(value)
    }
  })
  return {geometry,materials,textures,skeletons}
}

// Estimate GPU storage, not network bytes. KTX2 mip levels contain the
// actual transcoded blocks. For a conventional image allow RGBA plus mips.
export function vehicleBytes(scene) {
  const {geometry,textures}=resources(scene)
  const buffers=new Set()
  let bytes=0
  function attribute(buffer) {
    const data=buffer?.isInterleavedBufferAttribute?buffer.data:buffer
    if (!data?.array || buffers.has(data)) return
    buffers.add(data)
    bytes+=data.array.byteLength
  }
  for(const g of geometry) {
    attribute(g.index)
    Object.values(g.attributes).forEach(attribute)
    Object.values(g.morphAttributes).forEach(list=>list.forEach(attribute))
  }
  for(const texture of textures) {
    const explicit=texture.mipmaps?.reduce((n,m)=>n+(m.data?.byteLength||0),0)
    if(explicit) bytes+=explicit
    else {
      const img=texture.image
      const base=img?.data?.byteLength || (img?.width||0)*(img?.height||0)*4
      bytes+=Math.ceil(base*(texture.generateMipmaps?4/3:1))
    }
  }
  return bytes
}

export function prepareVehicle(scene) {
  for(const m of resources(scene).materials) {
    if(m.name==='Clearcoat') {
      m.clearcoat=1
      m.clearcoatRoughness=.105
    }
    if(m.transparent && m.map) {m.transparent=false;m.alphaTest=.32}
    if(m.transparent) {m.depthWrite=false;m.forceSinglePass=true}
    if(m.map) m.map.anisotropy=8
  }
  const box=new T.Box3().setFromObject(scene,true)
  if(!Number.isFinite(box.min.y)) throw new Error('Vehicle has no visible geometry')
  scene.position.y-=box.min.y
  scene.updateMatrixWorld(true)
  return scene
}

// Plot parking spaces clone the scene but share these buffers. Only call
// this after React has stopped displaying both the source and the clones.
export function releaseVehicle(scene) {
  const {geometry,materials,textures,skeletons}=resources(scene)
  const images=new Set()
  for(const g of geometry) g.dispose()
  for(const m of materials) m.dispose()
  for(const t of textures) {
    t.dispose()
    if(t.image?.close) images.add(t.image)
  }
  for(const img of images) img.close()
  for(const s of skeletons) s.dispose()
}

// Offline silhouettes for the first frame, a missing LOD or memory pressure.
// One vertex-coloured mesh per vehicle, no textures and no catalogue builds.
function silhouette(car,material) {
  const positions=[],colors=[],color=new T.Color()
  const [length,width,height,wheelbase,rear,tyre]=car.dims
  const L=length/1000,W=width/2000,H=height/1000
  const paint=car.color||'#a3b0bb',glass=0x243342,rubber=0x1e2229,alloy=0x98a2aa
  function tri(a,b,c,tint) {
    positions.push(...a,...b,...c)
    color.set(tint)
    for(let i=0;i<3;i++) colors.push(color.r,color.g,color.b)
  }
  function quad(a,b,c,d,tint) {tri(a,b,c,tint);tri(c,d,a,tint)}
  const hatch=car.hero||car.sound==='fit-spoon'
  // Longitudinal sections: position, lower and upper height, lower and roof width.
  const sections=car.bike ? [
    [-.43,.68,.77,.22,.29],[-.16,.43,.65,.39,.49],
    [.07,.14,.82,.6,.65],[.22,.25,1,.64,.39],[.36,.61,.77,.62,.48],
  ] : [
    [-.5,.16,.53,.85,.86],[-.39,.12,hatch?.87:.61,.98,.83],
    [-.21,.11,1,1,.74],[.096,.11,.98,1,.76],
    [.30,.12,.58,.99,.85],[.49,.16,.43,.88,.84],
  ]
  function section([z,b,t,w,r]) {
    const y=car.bike?(b+t)*.5:Math.min(t-.04,.565)
    return [[-w,b],[w,b],[1.02*w,y],[r,t],[-r,t],[-1.02*w,y]]
      .map(([x,y])=>[x*W,y*H,z*L])
  }
  const rings=sections.map(section)
  for(let j=1;j<rings.length;j++) {
    const a=rings[j-1],b=rings[j]
    for(let i=0;i<6;i++) {
      const k=(i+1)%6
      const window=car.bike?i===3&&j>2:
        (i===2||i===4)&&j>=2&&j<=4 || i===3&&(j===2||j===4)
      quad(a[i],a[k],b[k],b[i],window?glass:i===0?rubber:paint)
    }
  }
  for(const r of [rings[0],rings.at(-1)]) {
    for(let i=1;i<5;i++) tri(r[0],r[i],r[i+1],paint)
  }
  const radius=tyre?(tyre[2]*12.7+tyre[0]*tyre[1]*.01)/1000:.315
  const halfTire=tyre?tyre[0]/2000:.09
  for(const axle of [rear,rear+wheelbase]) for(const side of car.bike?[0]:[-1,1]) {
    const x=side*(W-halfTire+.025)
    const p=(i,d,r=1)=>[x+d*halfTire,radius+r*radius*Math.cos(i*Math.PI/6),
      axle/1000+r*radius*Math.sin(i*Math.PI/6)]
    for(let i=0;i<12;i++) {
      quad(p(i,-1),p(i+1,-1),p(i+1,1),p(i,1),rubber)
      for(const d of car.bike?[-1,1]:[side]) {
        tri(p(i,d),p(i+1,d),p(0,d,0),rubber)
        tri(p(i,d*1.03,.63),p(i+1,d*1.03,.63),p(0,d*1.03,0),alloy)
      }
    }
  }
  for(const side of [-1,1]) for(const front of [false,true]) {
    const z=(front?sections.at(-1)[0]:sections[0][0])*L+(front?.006:-.006)
    const y=H*(car.bike?.72:front?.35:.43),x=side*W*(car.bike?.25:.64)
    const r=W*(car.bike?.16:.175),h=H*.065
    quad([x-r,y,z],[x+r,y,z],[x+r,y+h,z],[x-r,y+h,z],front?0xe2f5ff:0xda3532)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.computeVertexNormals()
  g.computeBoundingSphere()
  const mesh=new T.Mesh(g,material)
  mesh.name='Vehicle silhouette '+car.id
  return mesh
}

export function createStandIns(collection) {
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.43,metalness:.18,side:T.DoubleSide})
  const models=Object.fromEntries(collection.map(car=>[car.id,silhouette(car,material)]))
  return {models,dispose(){
    Object.values(models).forEach(mesh=>mesh.geometry.dispose())
    material.dispose()
  }}
}
