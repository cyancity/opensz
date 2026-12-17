import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {mapTiles,auditExpansion,landmarkAssets,streetAsset} from './release-world.mjs'

test('正式地图清单逐级登记分片并与增量包的署名、快照和内容相符',()=>{
  const map=JSON.parse(readFileSync('public/chunks/manifest.json'))
  const paths=mapTiles(map)
  const disk=readdirSync('public/chunks').filter(name=>name.endsWith('.glb.gz'))
  assert.deepEqual(new Set(paths.keys()),new Set(disk.map(name=>'chunks/'+name)))
  const pack=JSON.parse(gunzipSync(readFileSync('public/chunks/'+map.expansion.url),{maxOutputLength:64*1024*1024}))
  auditExpansion(map,pack)
  assert.throws(()=>mapTiles({...map,tiles:[map.tiles[0],map.tiles[0]]}),/Duplicate/)
  assert.throws(()=>mapTiles({...map,tiles:[{ix:0,iz:0,id:'0_0'}]}),/empty map tile/)
  assert.throws(()=>auditExpansion(map,{...pack,meta:{...pack.meta,license:''}}),/license/)
  pack.data.roads.pop()
  assert.throws(()=>auditExpansion(map,pack),/Incomplete map data roads/)
})

test('地标与公开模型逐一对应，街区会展模型不能漏包或重复',()=>{
  const files=readdirSync('public/sz/glb').map(file=>'sz/glb/'+file)
  assert.deepEqual(landmarkAssets(),new Set(files))
  const glb='assets/expo-street-abc.glb'
  assert.equal(streetAsset(['index.html',glb]),glb)
  assert.throws(()=>streetAsset(files),/expo-street/)
  assert.throws(()=>streetAsset([glb,'assets/expo-street-def.glb']),/expo-street/)
})
