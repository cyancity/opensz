import { BoxGeometry } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Document, NodeIO } from '@gltf-transform/core'
import { EXTMeshGPUInstancing, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'
import { gzipSync } from 'node:zlib'
import { BUCKETS } from './geometry.mjs'
import {laneDashGeometry} from '../../src/sz3/geo/laneDash.js'

await MeshoptEncoder.ready
await MeshoptDecoder.ready
const io=new NodeIO().registerExtensions([EXTMeshoptCompression,EXTMeshGPUInstancing])
  .registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder})

function ring(){
  const parts=[]
  for(const s of [-1,1]){
    parts.push(new BoxGeometry(4.6,.5,.5).translate(0,.25,1.9*s))
    parts.push(new BoxGeometry(.5,.5,3.4).translate(1.9*s,.25,0))
  }
  const g=mergeGeometries(parts)
  for(const part of parts)part.dispose()
  return g
}
const templates={dash:laneDashGeometry(),crown:ring()}

function indexed(triangles,lod){
  const indices=[],positions=[],normals=[],uv=[],facades=[],lookup=new Map()
  function insert(v){
    const key=v.join(',')
    let id=lookup.get(key)
    if(id===undefined){
      id=lookup.size
      lookup.set(key,id)
      positions.push(v[0],v[1],v[2])
      normals.push(v[3],v[4],v[5])
      if(v.length===12)facades.push(v[8],v[9],v[10],v[11])
      if(!lod || v.length!==12)uv.push(v[6],v[7])
    }
    indices.push(id)
  }
  for(const {a,b,c,mask} of triangles)if(mask & (1<<lod)){
    insert(a);insert(b);insert(c)
  }
  if(!indices.length)return null
  return {indices:lookup.size<65535?new Uint16Array(indices):new Uint32Array(indices),
    positions:new Float32Array(positions),normals:new Float32Array(normals),
    uv:new Float32Array(uv),facades:new Float32Array(facades)}
}

export async function encode(tile,lod) {
  const doc=new Document(), buffer=doc.createBuffer(), scene=doc.createScene(tile.id)
  doc.getRoot().setDefaultScene(scene)
  // Use the extension directly. Do not quantize or weld the world positions,
  // interpolated road UVs, or the four shader inputs packed in _FACADE.
  doc.createExtension(EXTMeshoptCompression).setRequired(true)
    .setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.QUANTIZE})
  let triangles=0,instancing
  function accessor(type,array){
    return doc.createAccessor().setBuffer(buffer).setType(type).setArray(array)
  }
  function attach(bucket,primitive){
    const mesh=doc.createMesh(bucket).setExtras({bucket}).addPrimitive(primitive)
    const node=doc.createNode(bucket).setMesh(mesh).setExtras({bucket})
    scene.addChild(node)
    return node
  }
  for(const bucket of BUCKETS){
    if(!tile.buckets[bucket])continue
    const data=indexed(tile.buckets[bucket],lod)
    if(!data)continue
    const primitive=doc.createPrimitive()
      .setIndices(accessor('SCALAR',data.indices))
      .setAttribute('POSITION',accessor('VEC3',data.positions))
      .setAttribute('NORMAL',accessor('VEC3',data.normals))
    if(data.uv.length)primitive.setAttribute('TEXCOORD_0',accessor('VEC2',data.uv))
    if(data.facades.length)primitive.setAttribute('_FACADE',accessor('VEC4',data.facades))
    attach(bucket,primitive)
    triangles+=data.indices.length/3
  }
  if(lod===0)for(const bucket of ['dash','crown']){
    const spots=tile[bucket]
    if(!spots.length)continue
    const g=templates[bucket]
    const data=doc.createPrimitive().setIndices(accessor('SCALAR',g.index.array))
      .setAttribute('POSITION',accessor('VEC3',g.attributes.position.array))
      .setAttribute('NORMAL',accessor('VEC3',g.attributes.normal.array))
      .setAttribute('TEXCOORD_0',accessor('VEC2',g.attributes.uv.array))
    const positions=[],transforms=[]
    for(const [x,y,z,yaw] of spots){
      positions.push(x,y,z)
      if(bucket==='dash')transforms.push(0,Math.sin(yaw/2),0,Math.cos(yaw/2))
      else {
        const factor=Math.min(2.2,.7+y/60)
        transforms.push(factor,1,factor)
      }
    }
    instancing??=doc.createExtension(EXTMeshGPUInstancing).setRequired(true)
    const batch=instancing.createInstancedMesh()
      .setAttribute('TRANSLATION',accessor('VEC3',new Float32Array(positions)))
    if(bucket==='dash')batch.setAttribute('ROTATION',accessor('VEC4',new Float32Array(transforms)))
    else batch.setAttribute('SCALE',accessor('VEC3',new Float32Array(transforms)))
    attach(bucket,data).setExtension('EXT_mesh_gpu_instancing',batch)
    triangles+=spots.length*g.index.count/3
  }
  if(!triangles)return null
  const raw=await io.writeBinary(doc)
  const decoded=await io.readBinary(raw)
  if(!decoded.hasExtension('EXT_meshopt_compression'))throw Error('Missing meshopt '+tile.id)
  if(decoded.getRoot().listNodes().length!==scene.listChildren().length)throw Error('Missing bucket '+tile.id)
  const compressed=gzipSync(raw,{level:9})
  return {compressed,triangles}
}
