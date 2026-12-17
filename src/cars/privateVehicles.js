// 只有文件选择器显式传入的数据可进入这里。文件保存在当前会话的内存中，
// 不注册到公共车辆目录，不从存档恢复，也不回退到网络 URL。
import { Box3, LoadingManager, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { prepareVehicle, releaseVehicle } from './vehicleStreamAssets.js'

const records=new WeakMap()
const MiB=1024*1024
const check=ok=>{if(!ok)throw new Error('本地车包格式无效')}
const extensionNames=new Set(['KHR_materials_clearcoat','KHR_materials_emissive_strength',
  'KHR_materials_unlit','KHR_materials_ior','KHR_materials_specular','KHR_texture_transform'])
const index=(value,items)=>Number.isSafeInteger(value)&&value>=0&&value<items.length
const label=value=>{
  check(typeof value==='string'&&value.trim()&&/^[\p{L}\p{N} ·_()（）/″+.-]{1,72}$/u.test(value))
  return value.trim()
}

// 不允许外部二进制、数据 URI、任意插件、脚本和可写原型键。
function json(text) {
  return JSON.parse(text,(key,value)=>{
    check(!/^(?:uri|url|__proto__|prototype|constructor|scripts?|onload)$/i.test(key))
    if(key==='extensions')check(Object.keys(value).every(n=>extensionNames.has(n)))
    if(typeof value==='number')check(Number.isFinite(value))
    return value
  })
}

function imagePixels(view,mime) {
  const u16=i=>view.getUint16(i),u32=i=>view.getUint32(i)
  if(mime==='image/png'){
    check(u32(0)===0x89504e47 && u32(4)===0x0d0a1a0a && u32(12)===0x49484452)
    return [u32(16),u32(20)]
  }
  check(mime==='image/jpeg'&&u16(0)===0xffd8)
  for(let i=2;i<view.byteLength-8;){
    const tag=u16(i),size=u16(i+2)
    check(size>=2&&(tag>>8)===0xff)
    if([0xffc0,0xffc1,0xffc2].includes(tag))return [u16(i+7),u16(i+5)]
    i+=size+2
  }
  throw new Error('不支持的图片')
}

function validate(bytes) {
  const v=new DataView(bytes),u=i=>v.getUint32(i,true)
  check(v.byteLength>=32&&u(0)===0x46546c67&&u(4)===2&&u(8)===v.byteLength&&u(16)===0x4e4f534a)
  const n=u(12),bin=20+n
  check(n&&n<=2*MiB&&n%4===0&&bin+8<=v.byteLength&&u(bin+4)===0x004e4942&&
    u(bin)%4===0&&bin+8+u(bin)===v.byteLength)
  const doc=json(new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(bytes,20,n)))
  const {buffers,bufferViews,accessors,images=[],nodes,meshes,scenes}=doc
  check(doc.asset.version==='2.0'&&Array.isArray(buffers)&&buffers.length===1&&
    !doc.skins?.length&&!doc.animations?.length&&!doc.cameras?.length)
  for(const name of [...doc.extensionsUsed||[],...doc.extensionsRequired||[]])check(extensionNames.has(name))
  const size=buffers[0].byteLength
  check(Number.isSafeInteger(size)&&size>0&&size<=u(bin)&&u(bin)-size<=3)
  check(Array.isArray(bufferViews)&&Array.isArray(accessors)&&Array.isArray(images)&&images.length<=32)
  for(const item of bufferViews) {
    const {buffer,byteOffset=0,byteLength}=item
    check(buffer===0&&Number.isSafeInteger(byteOffset)&&byteOffset>=0&&Number.isSafeInteger(byteLength)&&
      byteLength>0&&byteOffset+byteLength<=size)
  }
  let pixels=0
  for(const image of images) {
    check(index(image.bufferView,bufferViews))
    const {byteLength,byteOffset=0}=bufferViews[image.bufferView]
    const [w,h]=imagePixels(new DataView(bytes,bin+8+byteOffset,byteLength),image.mimeType)
    pixels+=w*h
    check(w>0&&h>0&&w<=4096&&h<=4096&&pixels<=16*1024*1024)
  }
  for(const a of accessors) {
    check(!a.sparse&&index(a.bufferView,bufferViews)&&Number.isSafeInteger(a.count)&&a.count>0)
    const item=bufferViews[a.bufferView],bytes={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4}[a.componentType]
    const step=bytes*({SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type]),stride=item.byteStride??step
    const start=a.byteOffset??0
    check(step>0&&Number.isSafeInteger(stride)&&stride>=step&&stride<=252&&
      Number.isSafeInteger(start)&&start>=0&&start+stride*(a.count-1)+step<=item.byteLength)
  }
  check(Array.isArray(nodes)&&nodes.length<=1024&&Array.isArray(meshes)&&
    Array.isArray(scenes)&&scenes.length===1)
  const seen=new Set(),bounds=new Box3()
  let triangles=0,draws=0
  const visit=(id,depth)=>{
    check(index(id,nodes)&&!seen.has(id)&&depth<48)
    seen.add(id)
    const node=nodes[id]
    if(node.mesh!=null) {
      check(index(node.mesh,meshes))
      for(const p of meshes[node.mesh].primitives) {
        check(!p.targets&&(p.mode==null||p.mode===4)&&index(p.attributes.POSITION,accessors))
        const a=accessors[p.attributes.POSITION]
        check(a.type==='VEC3'&&a.componentType===5126)
        if(p.indices!=null)check(index(p.indices,accessors))
        triangles+=accessors[p.indices??p.attributes.POSITION].count/3
        check(++draws<=512&&triangles<=500000)
        if(a.min&&a.max){
          bounds.expandByPoint(new Vector3().fromArray(a.min))
          bounds.expandByPoint(new Vector3().fromArray(a.max))
        }
      }
    }
    for(const child of node.children||[])visit(child,depth+1)
  }
  for(const id of scenes[0].nodes)visit(id,0)
  check(triangles>0)
  return bounds.getSize(new Vector3())
}

function dimensions(size,declared) {
  const sane=size.z>=3&&size.z<=6&&size.x>=1.2&&size.x<=2.6&&size.y>=.9&&size.y<=2.5
  const l=Math.round(size.z*1000)
  const dims=declared??(sane?[l,Math.round(size.x*1000),Math.round(size.y*1000),
    Math.round(l*.59),-Math.round(l*.29)]:[4450,1850,1480,2650,-1310])
  check(Array.isArray(dims)&&dims.length===5&&dims.every(Number.isFinite))
  const [length,width,height,base,rear]=dims
  check(length>=3000&&length<=6000&&width>=1200&&width<=2600&&height>=900&&height<=2500&&
    rear>-length/2&&rear<0&&rear+base>0&&rear+base<length/2)
  return Object.freeze(dims)
}

// 可直接一次选多个自包含 GLB，也可附 pack.json 指定显示文字和毫米尺寸。
export async function openPrivatePack(files) {
  try {
    const selected=Array.from(files)
    check(selected.length>0&&selected.length<=10&&selected.every(f=>f instanceof File))
    const byName=new Map(selected.map(f=>[f.name,f]))
    check(byName.size===selected.length&&selected.reduce((s,f)=>s+f.size,0)<=48*MiB)
    const manifest=byName.get('pack.json')
    let rows
    if(manifest) {
      check(manifest.size<=16384)
      const pack=json(await manifest.text())
      check(pack.version===1&&Array.isArray(pack.cars)&&Object.keys(pack).length===2)
      byName.delete('pack.json')
      rows=pack.cars
    }
    check(byName.size>0&&byName.size<=9&&(!rows||rows.length===byName.size))
    const cars=[],names=[...byName.keys()]
    for(let i=0;i<names.length;i++) {
      const row=rows?.[i]
      if(rows)check(row&&typeof row.id==='string'&&/^[a-z][a-z0-9_-]{0,47}$/.test(row.id)&&
        Object.keys(row).every(k=>['id','title','brand','variant','parts','color','dims'].includes(k)))
      const file=byName.get(row?row.id+'.glb':names[i])
      check(file&&/\.glb$/i.test(file.name)&&file.size<=24*MiB)
      byName.delete(file.name)
      const bytes=await file.arrayBuffer(),size=validate(bytes)
      const title=label(row?.title??'本地车辆 '+String(i+1).padStart(2,'0'))
      const color=row?.color??'#7a93a6'
      check(typeof color==='string'&&/^#[0-9a-f]{6}$/i.test(color))
      const car=Object.freeze({id:'local:'+i,title,name:title,bike:false,color,dims:dimensions(size,row?.dims),
        brand:label(row?.brand??'本机车包'),variant:label(row?.variant??'会话预览'),parts:label(row?.parts??'仅在本机显示')})
      records.set(car,bytes)
      cars.push(car)
    }
    return Object.freeze(cars)
  }catch{
    throw new Error('车包无效。请选择自包含 GLB，每辆不超过 24 MB，合计不超过 48 MB。')
  }
}

export const isPrivateVehicle=car=>typeof car?.id==='string'&&car.id.startsWith('local:')
export async function loadPrivateVehicle(car,signal) {
  const bytes=records.get(car)
  check(bytes)
  signal?.throwIfAborted()
  const manager=new LoadingManager()
  manager.setURLModifier(url=>{check(url.startsWith('blob:'));return url})
  const {scene}=await new GLTFLoader(manager).parseAsync(bytes,'')
  try {
    signal?.throwIfAborted()
    const box=new Box3().setFromObject(scene,true),size=box.getSize(new Vector3())
    const center=box.getCenter(new Vector3())
    check(Number.isFinite(size.z)&&size.z>0&&size.x>0&&size.y>0)
    const scale=car.dims[0]/(size.z*1000)
    check(size.x*scale<2.8&&size.y*scale<2.7)
    scene.scale.setScalar(scale)
    scene.position.set(-center.x*scale,0,-center.z*scale)
    return prepareVehicle(scene)
  }catch(error) {
    releaseVehicle(scene)
    throw error
  }
}
