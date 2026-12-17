import assert from 'node:assert/strict'
import {lstatSync, readFileSync, readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {encode} from '@msgpack/msgpack'
import {gunzipSync} from 'node:zlib'
import sharp from 'sharp'
import {inventory} from './vehicle-records.mjs'
import {auditRadio,auditField,engineAssets,collectAudioReferences,voiceAssets,collectVoiceClips} from './release-audio.mjs'
import {mapTiles,auditExpansion,landmarkAssets,streetAsset} from './release-world.mjs'
import city from '../../src/cars/publicModels.js'
import sports from '../../src/cars/models/gpt.js'
import bikes from '../../src/cars/models/moto.js'
import dimensions from '../../src/cars/studio/dimensions.json' with {type:'json'}

// The deployment is the verification input. Check every public byte, including
// infrequently visited corners of the map and optional levels of detail.
function files(root, path='') {
  const result=[]
  for(const name of readdirSync(root+'/'+path)) {
    const rel=path+name
    const s=lstatSync(root+'/'+rel)
    if(s.isDirectory()) result.push(...files(root,rel+'/'))
    else {
      assert(s.isFile() && s.size>0, 'Unexpected link or empty entry '+rel)
      result.push(rel)
    }
  }
  return result
}

// Vite emits the atlas beside the stylesheet. Only a thumbnail background
// pointing at that exact file counts, not a filename in a comment or JS.
export async function auditWardrobe(assets,read,source) {
  const images=[...assets].filter(rel=>rel.startsWith('assets/')&&rel.endsWith('.webp'))
  assert.equal(images.length,1,'Expected one bundled wardrobe WebP')
  const [atlas]=images
  assert.match(atlas,/^assets\/looks-[\w-]+\.webp$/)
  const bytes=read(atlas)
  assert(bytes.equals(source),'Changed after build '+atlas)
  const {format,width,height}=await sharp(bytes).metadata()
  assert.deepEqual([format,width,height],['webp',792,1450],'Expected a 792×1450 wardrobe WebP')

  const thumb=/(?:^|[{}])\s*\.av-panel\s+\.av-thumb\s*\{([^{}]*)(?=\})/g
  const image=/(?:^|;)\s*background-image\s*:\s*url\(\s*(["']?)([^"'\s)]+)\1\s*\)\s*(?=;|$)/g
  const backgrounds=new Set()
  for(const rel of assets) {
    if(!/^assets\/[\w.-]+\.css$/.test(rel))continue
    const css=read(rel).toString().replace(/\/\*[\s\S]*?\*\//g,'')
    for(const [,body] of css.matchAll(thumb)) {
      for(const [,,url] of body.matchAll(image)) {
        backgrounds.add('assets/'+url.replace(/^\.\//,''))
      }
    }
  }
  assert.deepEqual(backgrounds,new Set([atlas]),'Wardrobe thumbnail CSS must reference '+atlas)
  return atlas
}

// Importing the atlas check in unit tests must not read a deployment.
if(import.meta.main!==false)await auditRelease()

async function auditRelease() {
  const read=path=>readFileSync('dist/'+path)
  const html=read('index.html').toString()
  assert.match(html,/来了就是深圳人/)
  assert.match(html,/type="module"[^>]+src="\.\/assets\//)
  const installation=['opensz.svg','opensz-180.png','opensz-192.png','opensz-512.png','manifest.webmanifest']
  const assets=new Set(files('dist'))
  const pwa=JSON.parse(read('manifest.webmanifest'))
  assert.equal(pwa.start_url,'./')
  assert.equal(pwa.scope,'./')
  assert.equal(pwa.display,'standalone')
  assert(pwa.icons.some(i=>i.sizes==='192x192')&&pwa.icons.some(i=>i.sizes==='512x512'))
  for(const icon of pwa.icons){
    assert.equal(icon.type,'image/png')
    assert(installation.includes(icon.src.replace(/^\.\//,''))&&icon.src.startsWith('./opensz-'))
    const bytes=read(icon.src.slice(2))
    assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
    assert.equal(bytes.readUInt32BE(16)+'x'+bytes.readUInt32BE(20),icon.sizes)
  }
  const models=[...city,...sports,...bikes]
  const sheet=readFileSync('docs/VEHICLES.md','utf8').replaceAll('\r\n','\n')
  assert.equal(sheet.split('<!-- Vehicle inventory -->\n\n')[1]?.trimEnd(),inventory(read).trimEnd(),
    'Recheck vehicle sources, material labels and hashes in docs/VEHICLES.md')
  const radio=auditRadio(read)
  const field=auditField(read,readFileSync('docs/audio-credits.md','utf8'))
  const engine=engineAssets(read,models)
  const map=JSON.parse(read('chunks/manifest.json'))
  const tiles=mapTiles(map)
  const expansion='chunks/'+map.expansion.url
  const landmarks=landmarkAssets()
  const allow=new Set([...installation,...radio,...field,...engine,...landmarks,...tiles.keys(),'chunks/manifest.json',expansion,
    'sz/basis/LICENSE.txt','sz/basis/basis_transcoder.js','sz/basis/basis_transcoder.wasm',
    'sz/materials/concrete_pavement_diff_1k.jpg','sz/materials/concrete_pavement_nor_gl_1k.jpg',
    'sz/preview/street.webp','sz/preview/roof.webp'])
  assert.deepEqual(models.map(m=>m.id).sort(),Object.keys(dimensions).sort())
  for(const {id,procedural} of models) {
    if(!procedural) for(const lod of ['','.lod1','.lod2']) allow.add('cars/glb/'+id+lod+'.glb.gz')
  }

  assert.deepEqual(new Set(files('public')),allow,'Only explicitly catalogued assets may ship')
  for(const rel of allow)assert(assets.has(rel),rel)
  function model(buf,name) {
    assert.equal(buf.toString('ascii',0,4),'glTF',name)
    assert.equal(buf.readUInt32LE(4),2,name)
    assert.equal(buf.readUInt32LE(8),buf.length,name)
    assert.equal(buf.toString('ascii',16,20),'JSON',name)
    const gltf=JSON.parse(buf.subarray(20,20+buf.readUInt32LE(12)))
    for(const entry of [...(gltf.images||[]),...(gltf.buffers||[])]) {
      assert(!entry.uri || entry.uri.startsWith('data:'),'External GLB asset '+name)
    }
  }
  const generated=new Set(['LICENSE.txt','THIRD_PARTY_NOTICES.txt'])
  generated.add(await auditWardrobe(assets,read,readFileSync('src/sz3/avatar/looks.webp')))
  const street=streetAsset(assets)
  generated.add(street)
  assert.equal(read('LICENSE.txt').toString(),readFileSync('LICENSE','utf8'),'Source license changed')
  const notices=read('THIRD_PARTY_NOTICES.txt').toString()
  const packages=new Map(notices.split(/^## /m).slice(1).map(section=>{
    const [heading,...body]=section.split('\n')
    const [name]=heading.split(' - ')
    assert(body.join('\n').trim().length>250,'Missing license text for '+name)
    return [name,body.join('\n').trim()]
  }))
  for(const name of ['react','react-dom','@react-three/fiber','@react-three/drei','three','@msgpack/msgpack']){
    assert(packages.has(name),'Missing package notice '+name)
  }
  assert.equal(packages.get('@react-three/fiber').replaceAll('\r\n','\n'),
    readFileSync('docs/licenses/react-three-fiber-9.8.2.txt','utf8').trim().replaceAll('\r\n','\n'))
  assert.match(notices,/Permission is hereby granted/)
  const dataHints=new Set()
  for(const key of ['futian-osm','futian-poi']) {
    const prefix='chunks/geo/'+key+'-'
    const file=[...assets].find(n=>n.startsWith(prefix))
    assert(file,'Missing map dataset '+key)
    const b=read(file)
    assert.equal(file,prefix+createHash('sha256').update(b).digest('hex').slice(0,12)+'.bin.gz')
    const expected=encode(JSON.parse(readFileSync('src/sz/'+key+'.json','utf8')))
    assert(gunzipSync(b,{maxOutputLength:64*1024*1024}).equals(expected),'Map data mismatch '+key)
    generated.add(file)
    dataHints.add('./'+file)
  }
  for(const [,url] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if(url.startsWith('data:image/')) continue
    if(dataHints.delete(url)){
      assert(html.includes('<link rel="preload" as="fetch" crossorigin="anonymous" href="'+url+'">'), 'Invalid map preload '+url)
      continue
    }
    assert((url.startsWith('./assets/') || installation.some(name=>url==='./'+name)) && assets.has(url.slice(2)), 'Entry point '+url)
  }
  assert.equal(dataHints.size,0,'Both startup datasets must be preloaded exactly once')
  let bytes=0
  const references=new Set()
  const voices=voiceAssets(file=>readFileSync(file))
  const voiceDigests=new Set()
  for(const rel of assets) {
    assert(allow.has(rel)||generated.has(rel)||rel==='index.html'||/^assets\/[\w.-]+\.(?:js|css|wasm)$/.test(rel),
      'Unlisted file '+rel)
    let b=read(rel)
    if(allow.has(rel))assert(b.equals(readFileSync('public/'+rel)), 'Changed after build '+rel)
    if(rel===street)assert(b.equals(readFileSync('src/sz3/geo/expo-street.glb')), 'Changed after build '+rel)
    if(tiles.has(rel))assert.equal(b.length,tiles.get(rel),rel)
    bytes+=b.length
    if(rel.endsWith('.gz')) b=gunzipSync(b,{maxOutputLength:64*1024*1024})
    if(/\.glb(?:\.gz)?$/.test(rel)) model(b,rel)
    if(rel.endsWith('.ogg')) assert.equal(b.toString('ascii',0,4),'OggS',rel)
    if(rel===expansion)auditExpansion(map,JSON.parse(b))
    if(/\.(?:js|css|html|md)$/.test(rel)) {
      const text=b.toString()
      if(rel.startsWith('assets/')&&rel.endsWith('.js')) {
        collectAudioReferences(text,references)
        collectVoiceClips(text,voiceDigests)
      }
      assert(!/(?:[a-z]:[\\/]+Users[\\/]|file:\/\/\/|gh[pousr]_[0-9a-z]{36,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/i.test(text), 'Check local metadata '+rel)
    }
  }
  assert.deepEqual(voiceDigests,voices,'Bundled spoken lines differ from credited recordings')
  assert.deepEqual(references,new Set([...radio,...field].filter(path=>path.endsWith('.mp3'))),
    'Bundled recording references differ from credited files')
  assert.match(readFileSync('LICENSE','utf8'),/Apache License/)
  assert.match(readFileSync('docs/OPEN_ASSETS.md','utf8'),/OpenStreetMap/)
  console.log('Verified',assets.size,'files ·',map.tiles.length,'map tiles ·',
    landmarks.size,'landmarks ·',models.length,'showroom models ·',
    engine.size-1,'engine samples ·',field.size-1,'field clips ·',radio.size-1,'radio tracks ·',voices.size,'spoken clips ·',
    (bytes/2**20).toFixed(2),'MiB')
}
