import { Box3, Frustum, Matrix4, Vector3 } from 'three'
import { distanceUnits } from './settings.js'

// Distances from the actual tile rectangle in game units (1 u = 5 m).
// The extra exit margin is larger than one camera pan or walking step.
const near=[22,28,36,44]
const middle=[72,105,143,181]
const surround=[40,54,70,85]

export function checkTileManifest(data) {
  if(data?.version!==1 || data.tileSize!==100 || data.tileMeters!==500 ||
    data.preview!==false || !Array.isArray(data.tiles) || !data.tiles.length)
    throw Error('A complete version 1 tile manifest is required')
  const names=new Set()
  for(const tile of data.tiles) {
    const {id,ix,iz,bounds}=tile
    if(!Number.isSafeInteger(ix)||!Number.isSafeInteger(iz)||names.has(id)||
      id!==ix+'_'+iz||!Array.isArray(bounds)||bounds.length!==4||
      [ix,iz,ix+1,iz+1].some((n,i)=>bounds[i]!==100*n))
      throw Error('Inconsistent city grid')
    names.add(id)
    for(let i=0;i<=2;i++) {
      const file=tile['lod'+i]
      if(file===null) continue
      if(file?.url!==id+'.lod'+i+'.glb.gz'||!Number.isSafeInteger(file.bytes)||file.bytes<=0||
        !Number.isSafeInteger(file.triangles)||file.triangles<=0) throw Error('Invalid tile entry')
    }
  }
  return data.tiles
}

export function cameraFrustum(camera,frustum,matrix) {
  camera.updateWorldMatrix(true,false)
  matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  frustum.setFromProjectionMatrix(matrix,camera.coordinateSystem,camera.reversedDepth)
}

// L0 includes crossings and markings. L1 preserves the complete street and
// wall silhouette. A null L2 means empty skyline, not a missing asset.
export function createTilePlanner(manifest) {
  const tiles=checkTileManifest(manifest).map(tile=>{
    const [x,z,u,v]=tile.bounds
    // Light look-ahead at the edge of the shot, including overhanging crowns.
    const box=new Box3(new Vector3(x-14,-2,z-14),new Vector3(u+14,121,v+14))
    return {tile,box,level:3}
  })
  const frustum=new Frustum(),matrix=new Matrix4(),position=new Vector3()
  return function plan({camera,start,tier=2}) {
    if(camera) {
      cameraFrustum(camera,frustum,matrix)
      position.setFromMatrixPosition(camera.matrixWorld)
    } else position.set(start[0],0,start[1])
    const {x,y,z}=position
    const centre=Math.floor(x/100)+'_'+Math.floor(z/100)
    const horizon=distanceUnits[tier]
    const high=Math.max(0,y-8)
    const wanted=[]
    for(const record of tiles) {
      const {tile,box,level}=record
      const [x0,z0,x1,z1]=tile.bounds
      const dx=Math.max(0,x0-x,x-x1),dz=Math.max(0,z0-z,z-z1)
      const dist=Math.sqrt(dx*dx+dz*dz)
      const inside=tile.id===centre
      const nearCut=near[tier]+(level===0?10:0)
      const middleCut=middle[tier]+(level<2?20:0)
      const visible=camera&&frustum.intersectsBox(box)
      const core=inside || dist<=near[tier]
      if(dist>horizon+(level<3?12:0) || (!camera&&!core)) {
        record.level=3
        continue
      }
      // Above the streets, tiny lane dashes no longer need L0. Keep roads
      // and lower buildings under the elevated camera in the L1 footprint.
      let lod=dist*dist+high*high*.25 <= nearCut*nearCut?0:
        dist<=middleCut && (visible || dist<=surround[tier] || level===1)?1:2
      if(core && lod===2) lod=1
      let file=tile['lod'+lod]
      while(!file && lod<2) file=tile['lod'+(++lod)]
      if(!file) {record.level=3;continue}
      // Fetch the complete close ring for seamless turns. Beyond that, keep
      // only a lightweight skyline behind the camera. Demand in view wins.
      record.level=lod
      const priority=inside?-1:core?dist:visible?120+dist:dist<=surround[tier]?240+dist:900+dist
      wanted.push({id:tile.id,lod,file,core,priority,dist})
    }
    wanted.sort((a,b)=>a.priority-b.priority)
    return {centre,wanted,tier}
  }
}
