import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {songs} from '../../src/audio/radio/songs.js'
import city from '../../src/cars/publicModels.js'
import sports from '../../src/cars/models/gpt.js'
import bikes from '../../src/cars/models/moto.js'
import {auditRadio,auditField,engineAssets,collectAudioReferences} from './release-audio.mjs'

// Run before the build via test:review. No dist, source recordings or network
// required. The same checks run on dist via audit:release after the build.
const read=path=>readFileSync('public/'+path)
const docs=readFileSync('docs/audio-credits.md','utf8')
const inventory=dir=>new Set(readdirSync('public/'+dir).map(file=>dir+'/'+file))
const replace=(target,edit)=>path=>path===target?edit(read(path)):read(path)
function flip(bytes){
  bytes[bytes.length-1]^=1
  return bytes
}

test('电台与实录的逐行署名及发行哈希覆盖全部公开录音',()=>{
  assert.deepEqual(auditRadio(read),inventory('audio/radio'))
  assert.deepEqual(auditField(read,docs),inventory('audio/field'))
})

test('曲目数量相同也拒绝作者、路径、曲名错配和重复曲目',()=>{
  const [first,...rest]=songs
  for(const key of ['title','artist','src']){
    const other=rest.find(song=>song[key]!==first[key])
    const changed={...first,[key]:other?.[key]??'unknown'}
    assert.throws(()=>auditRadio(read,[changed,...rest]),/Radio title or artist|Radio ID and path/)
  }
  assert.throws(()=>auditRadio(read,[first,first,...rest.slice(1)]),/duplicate radio entry/)
  assert.throws(()=>auditRadio(read,songs.slice(1)),/Unlisted radio/)
})

test('原件校验值与发行值分开核对，拒绝重复、缺失和正文篡改',()=>{
  const credit='audio/radio/CREDITS.md'
  const missing=replace(credit,b=>b.toString().replace(/^[a-f0-9]{64} +.+$/m,''))
  assert.throws(()=>auditRadio(missing),/original SHA-256/)
  const duplicate=replace(credit,b=>b.toString().replace(/^([a-f0-9]{64} +.+)$/m,'$1\n$1'))
  assert.throws(()=>auditRadio(duplicate),/Duplicate audio declaration/)
  const bad=replace(credit,b=>b.toString().replace(/^[a-f0-9]{64}/m,'invalid'))
  assert.throws(()=>auditRadio(bad),/Malformed SHA-256/)
  assert.throws(()=>auditRadio(replace(songs[0].src,flip)),/SHA-256 mismatch/)
  assert.throws(()=>auditField(replace('audio/field/road.mp3',flip),docs),/SHA-256 mismatch/)
})

test('实录作者、作品页与原始文件分别对应剪辑说明',()=>{
  for(const text of ['isaiah658','under-a-highway-bridge','Car_Door_Close.ogg']){
    const changed=replace('audio/field/CREDITS.md',b=>b.toString().replace(text,'other'))
    assert.throws(()=>auditField(changed,docs),/Field author or source|Field original/)
  }
})

test('从不同 JS 分块收集完整电台路径和实录文件名，去重且不计子串',()=>{
  const found=new Set()
  collectAudioReferences('src:`audio/radio/a.mp3`,file:"b.mp3"',found)
  collectAudioReferences("file:'b.mp3',src:'audio/radio/a.mp3.bak'",found)
  assert.deepEqual(found,new Set(['audio/radio/a.mp3','audio/field/b.mp3']))
})

test('车型音色、合成源码署名和每组音档相符，共用音色只计一次',()=>{
  const models=[...city,...sports,...bikes]
  const loops='audio/engine/loops'
  const expected=new Set(['audio/engine/CREDITS.md'])
  for(const dir of readdirSync('public/'+loops)){
    for(const path of inventory(loops+'/'+dir))expected.add(path)
  }
  assert.deepEqual(engineAssets(read,[...models,models[0]]),expected)
  const changed=replace('audio/engine/CREDITS.md',b=>b.toString().replace('`pops`','`unknown`'))
  assert.throws(()=>engineAssets(changed,models),/Unexpected engine credit/)
  const missing=replace('audio/engine/CREDITS.md',b=>b.toString().replace('/ikbenraar/','/anon/'))
  assert.throws(()=>engineAssets(missing,models),/Missing engine source/)
  const other=replace(loops+'/m4-f82/0_on.ogg',()=>Buffer.of(1,2,3))
  assert.throws(()=>engineAssets(other,models),/Unreviewed engine mix/)
  const motor=replace(loops+'/evija-ev/avas.ogg',()=>Buffer.of(12))
  assert.throws(()=>engineAssets(motor,models),/Unreviewed engine mix/)
  const donor=replace('audio/engine/CREDITS.md',b=>b.toString().replace('/justVova/','/anon/'))
  assert.throws(()=>engineAssets(donor,models),/Missing engine source 761685/)
})
