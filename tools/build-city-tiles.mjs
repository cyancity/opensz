// node --single-threaded tools/build-city-tiles.mjs
import { setTimeout as delay } from 'node:timers/promises'
import { mkdir, writeFile, readFile, rename, access } from 'node:fs/promises'
import { cityGeometry, TILE } from './cityTiles/geometry.mjs'
import { encode } from './cityTiles/encode.mjs'
import osm from '../src/sz/futian-osm.json' with {type:'json'}
import {SCENE_BOUNDS} from '../src/sz3/geo/scale.js'

const destination=new URL('../public/chunks/',import.meta.url)
const preview=process.argv.includes('--preview')
const starter=new Set(['-1_-2','-1_-3','-1_-1'])
const {tiles,stats}=cityGeometry()
const manifest={version:1,tileSize:TILE,tileMeters:500,preview,bounds:SCENE_BOUNDS,
  attribution:'© OpenStreetMap contributors',copyright:'https://www.openstreetmap.org/copyright',
  license:'https://opendatacommons.org/licenses/odbl/1-0/',tiles:[]}
if(osm.expansion){
  const {id,xmax,timestamp,counts}=osm.expansion
  if(xmax!==SCENE_BOUNDS.xmax)throw Error('Rebuild streetGrid before city tiles')
  await access(new URL('osm/'+id+'.json.gz',destination))
  manifest.expansion={url:'osm/'+id+'.json.gz',timestamp,counts}
}
console.log('Street geometry',stats,'tiles',tiles.size)
await mkdir(destination,{recursive:true})
if(preview){
  const current=await access(new URL('manifest.json',destination)).then(()=>true,()=>false)
  if(current)throw Error('Preview is for initial integration only. Run without --preview to regenerate.')
}
async function publish(name,bytes){
  const target=new URL(name,destination)
  // Avoid touching unchanged tiles while the city is open in a local browser.
  try {
    if((await readFile(target)).equals(Buffer.from(bytes)))return
  } catch(error) {
    if(error.code!=='ENOENT')throw error
  }
  const tmp=new URL(name+'.tmp',destination)
  await writeFile(tmp,bytes)
  for(let attempt=0;;attempt++){
    try {return await rename(tmp,target)}
    catch(error){
      // A Windows reader can hold a file briefly. Keep the old tile intact.
      if(attempt>=6||!['EPERM','EBUSY'].includes(error.code))throw error
      await delay(25*2**attempt)
    }
  }
}
let total=0,files=0
for(const tile of [...tiles.values()].sort((a,b)=>a.ix-b.ix||a.iz-b.iz)){
  const {id,ix,iz,bounds}=tile
  if(preview&&!starter.has(id))continue
  const row={id,ix,iz,bounds}
  for(const lod of [0,1,2]){
    const artifact=await encode(tile,lod)
    const key='lod'+lod
    if(!artifact){row[key]=null;continue}
    const {compressed,triangles}=artifact, url=id+'.'+key+'.glb.gz'
    await publish(url,compressed)
    row[key]={url,bytes:compressed.length,triangles}
    total+=compressed.length
    files++
  }
  if(row.lod0)manifest.tiles.push(row)
  tiles.delete(id)
}
await publish('manifest.json',JSON.stringify(manifest)+'\n')
console.log('Published',manifest.tiles.length,'tiles',files,'files',total,'bytes')
