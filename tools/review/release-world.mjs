import assert from 'node:assert/strict'
import {GLB_LANDMARKS} from '../../src/sz3/geo/landmarkHeights.js'

export function mapTiles(map){
  assert.equal(map.preview,false)
  assert.equal(map.attribution,'© OpenStreetMap contributors')
  assert.equal(map.copyright,'https://www.openstreetmap.org/copyright')
  assert.equal(map.license,'https://opendatacommons.org/licenses/odbl/1-0/')
  assert.equal(map.expansion?.url,'osm/futian-east.json.gz')
  assert(map.tiles.length>0)
  const ids=new Set(),sizes=new Map()
  for(const t of map.tiles){
    assert(Number.isSafeInteger(t.ix)&&Number.isSafeInteger(t.iz)&&
      (t.lod0||t.lod1||t.lod2),'Invalid or empty map tile '+t.id)
    assert(!ids.has(t.id)&&t.id===t.ix+'_'+t.iz,'Duplicate or inconsistent tile '+t.id)
    ids.add(t.id)
    for(const k of ['lod0','lod1','lod2'])if(t[k]){
      const {url,bytes}=t[k]
      assert.equal(url,t.id+'.'+k+'.glb.gz')
      assert(Number.isSafeInteger(bytes)&&bytes>0,'Invalid tile size '+url)
      sizes.set('chunks/'+url,bytes)
    }
  }
  return sizes
}

export function auditExpansion(map,{meta,data}){
  assert.equal(map.expansion.url,'osm/'+meta.id+'.json.gz')
  for(const key of ['attribution','copyright','license'])assert.equal(meta[key],map[key],key)
  assert.equal(meta.timestamp,map.expansion.timestamp,'Map snapshot timestamp')
  assert.deepEqual(meta.counts,map.expansion.counts,'Map feature counts')
  for(const key of ['buildings','roads','parks','water']){
    assert(Array.isArray(data[key])&&data[key].length===meta.counts[key],'Incomplete map data '+key)
  }
}

export function landmarkAssets(){
  const paths=new Set()
  for(const {file} of GLB_LANDMARKS){
    assert.match(file,/^[\w-]+\.glb$/)
    assert(!paths.has('sz/glb/'+file),'Duplicate landmark '+file)
    paths.add('sz/glb/'+file)
  }
  return paths
}

// The street hall is imported with ?url, so Vite gives it a hashed name
// outside public/. Match exactly one copy and check it against its source.
export function streetAsset(assets){
  const files=[...assets].filter(rel=>/^assets\/expo-street-[\w-]+\.glb$/.test(rel))
  assert.equal(files.length,1,'Expected one bundled expo-street GLB')
  return files[0]
}
