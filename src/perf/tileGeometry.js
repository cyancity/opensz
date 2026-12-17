import { Box3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { readBinaryResponse } from './binary.js'
import { Y } from '../sz3/geo/surfaceLevels.js'
import { mergeAsphalt } from '../sz3/geo/asphaltUnion.js'

const facade=new Set(['glass','stone','sig'])
const road=new Set(['major','minor','walk'])
const buckets=new Set([...facade,...road,'yellow','dash','crown'])

function free(root) {
  root.removeFromParent()
  const geometry=new Set()
  root.traverse(node=>{
    if(node.isInstancedMesh) node.dispose()
    if(node.geometry) geometry.add(node.geometry)
  })
  for(const g of geometry) g.dispose()
  root.clear()
}

// Tile coordinates already include the projection and metre-to-world scaling.
// Materials belong to FutianScene. A tile owns geometry and instance buffers.
export function bindTile(scene,materials,lod,expectedTriangles) {
  const shared=new Set(Object.values(materials))
  const originals=new Set()
  const meshes=[],names=new Set(),bounds=new Box3()
  let triangles=0,memory=0,disposed=false
  scene.traverse(node=>{
    if(!node.isMesh) return
    meshes.push(node)
    for(const mat of Array.isArray(node.material)?node.material:[node.material]) {
      if(mat && !shared.has(mat)) originals.add(mat)
    }
  })
  try {
    if(!meshes.length) throw Error('Empty tile')
    scene.updateMatrixWorld(true)
    for(const mesh of meshes) {
      const key=mesh.userData.bucket||mesh.name
      const building=facade.has(key),instanced=key==='dash'||key==='crown'
      const g=mesh.geometry
      if(!buckets.has(key)||names.has(key)||!materials[key]?.isMaterial||
        !g.index || !g.attributes.position || !g.attributes.normal ||
        instanced!==!!mesh.isInstancedMesh || (lod===2&&!building)) throw Error('Unexpected tile bucket '+key)
      names.add(key)
      // 已发布瓦片和离线生成器使用同一编码高度。只平移解码后的顶点，
      // 虚线共享水平面，实例矩阵和瓦片归属均不变。
      if(key==='yellow'||key==='dash')g.translate(0,(key==='dash'?Y.dash:Y.paint)-Y.marking,0)
      if(building) {
        const data=g.getAttribute('_facade')
        if(data?.itemSize!==4||data.count!==g.attributes.position.count) throw Error('Invalid facade attribute')
        g.setAttribute('color',data)
        g.deleteAttribute('_facade')
      }
      mesh.material=materials[key]
      mesh.castShadow=building && lod!==2
      mesh.receiveShadow=mesh.castShadow || road.has(key)
      mesh.matrixAutoUpdate=false
      mesh.matrixWorldAutoUpdate=false
      const count=instanced?mesh.count:1
      // 清单核验编码面数，流式渲染统计实际提交的并集面数。
      triangles+=g.index.count/3*count
      if(key==='major'||key==='minor')mergeAsphalt(g)
      mesh.userData.tileTriangles=g.index.count/3*count
      const arrays=new Set([g.index.array])
      for(const attr of Object.values(g.attributes)) arrays.add(attr.array)
      if(instanced) arrays.add(mesh.instanceMatrix.array)
      for(const data of arrays) memory+=data.byteLength
      // InstancedMesh bounds must include all translated dashes and crowns,
      // not the small template at the world origin.
      if(instanced) {
        mesh.computeBoundingBox()
        mesh.computeBoundingSphere()
        mesh.userData.tileBounds=mesh.boundingBox
      } else {
        if(!g.boundingBox) g.computeBoundingBox()
        if(!g.boundingSphere) g.computeBoundingSphere()
        mesh.userData.tileBounds=g.boundingBox
      }
      bounds.union(mesh.userData.tileBounds)
    }
    if(triangles!==expectedTriangles || bounds.isEmpty()) throw Error('Tile geometry does not match manifest')
    return {scene,bounds,meshes,triangles,memory,dispose(){
      if(disposed) return
      disposed=true
      free(scene)
    }}
  } catch(error) {
    free(scene)
    throw error
  } finally {
    for(const mat of originals) mat.dispose()
  }
}

export function createTileLoader(base,materials,request=fetch) {
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  return async function load({file,lod},signal) {
    const response=await request(new URL(file.url,base),{signal})
    const data=await readBinaryResponse(response)
    signal.throwIfAborted?.()
    if(data.byteLength<12 || new DataView(data).getUint32(0,true)!==0x46546c67) throw Error('Invalid tile GLB')
    const {scene}=await loader.parseAsync(data,'')
    const tile=bindTile(scene,materials,lod,file.triangles)
    if(signal.aborted) {
      tile.dispose()
      throw signal.reason
    }
    return tile
  }
}
