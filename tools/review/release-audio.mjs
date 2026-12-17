import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {songs} from '../../src/audio/radio/songs.js'
import {getEngineProfile} from '../../src/audio/engine/profiles.js'

// Keep the reviewed digests in the contributor-facing tables. Index each
// declaration separately so another row cannot supply a missing credit or hash.
const cc0='[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)'
const rows=text=>text.split(/\r?\n/).filter(line=>line.startsWith('|'))
  .map(line=>line.split('|').slice(1,-1).map(s=>s.trim()))

function put(map,key,value){
  assert(!map.has(key),'Duplicate audio declaration '+key)
  map.set(key,value)
}

function credits(text,folder=''){
  assert(text.includes(cc0),'Missing CC0 link in audio credits')
  const result=new Map()
  for(const [link,...fields] of rows(text)){
    if(!link.startsWith('['))continue
    const filename=link.match(/^\[([\w-]+\.mp3)\]/)?.[1]
    assert(filename&&link==='['+filename+']('+folder+filename+')','Invalid audio link '+link)
    put(result,filename,fields)
  }
  assert(result.size,'Missing recording credits')
  return result
}

function verify(read,path,digest,min,max){
  const data=read(path)
  assert(data.length>min&&data.length<max,path)
  assert(data.toString('ascii',0,3)==='ID3'||(data.readUInt16BE(0)&0xffe0)===0xffe0,path)
  assert.equal(createHash('sha256').update(data).digest('hex'),digest,'SHA-256 mismatch '+path)
}

function radioHashes(text,heading){
  const sections=text.split(/^## +/m).filter(section=>section.startsWith(heading))
  assert.equal(sections.length,1,'Expected one '+heading+' section')
  const blocks=[...sections[0].matchAll(/^```(?:text)?\r?\n([\s\S]*?)^```\r?$/gm)]
  assert.equal(blocks.length,1,'Expected one checksum block in '+heading)
  const hashes=new Map()
  for(const line of blocks[0][1].trim().split(/\r?\n/)){
    const entry=line.match(/^([a-f0-9]{64}) +(.+)$/)
    assert(entry,'Malformed SHA-256 in '+heading)
    put(hashes,entry[2].trim(),entry[1])
  }
  assert.equal(new Set(hashes.values()).size,hashes.size,'Repeated digest in '+heading)
  return hashes
}

export function auditRadio(read,playlist=songs){
  const root='audio/radio/'
  const text=read(root+'CREDITS.md').toString()
  const table=credits(text)
  const originals=radioHashes(text,'SHA-256 of original audio')
  const releases=radioHashes(text,'发行 MP3 的 SHA-256')
  const paths=new Set([root+'CREDITS.md'])
  for(const {id,title,artist,src} of playlist){
    assert.match(id,/^[\w-]{1,72}$/)
    assert.equal(src,root+id+'.mp3','Radio ID and path '+id)
    const name=id+'.mp3'
    assert(table.has(name),'Missing or duplicate radio entry '+name)
    const [credit,source,original]=table.get(name)
    // The source title uses [Remake], the controls display (Remake).
    assert(title?.trim()&&artist?.trim(),src)
    assert.equal(credit.replace('[Remake]','(Remake)'),title+' · '+artist,'Radio title or artist '+name)
    assert.match(source,/^\[.+ · .+\]\(https:\/\/opengameart\.org\/content\/[\w-]+\)$/,name)
    // Originals are not distributed. Check their inventory, never hash an
    // encoded release against the original or claim to verify its licence.
    const file=original?.split(' / ').at(-1)
    assert(originals.delete(file),'Missing or duplicate original SHA-256 '+name)
    verify(read,src,releases.get(name),12000,4*1024*1024)
    releases.delete(name)
    table.delete(name)
    paths.add(src)
  }
  assert.deepEqual([...table.keys(),...originals.keys(),...releases.keys()],[],'Unlisted radio credits or hashes')
  return paths
}

// The short credits use "&" for coauthors and include the original filename
// inline. The detailed table puts it in the adjacent source column.
const attribution=s=>s.replace(/ 与 /g,' & ').replace(/原件 `[^`]+` 署名/,'原件署名')

export function auditField(read,docs){
  const root='audio/field/'
  docs=docs.split(/^## 环境与交互实录\s*$/m)[1]?.split(/^## /m)[0]
  assert(docs,'Missing field recording section in docs/audio-credits.md')
  const table=credits(read(root+'CREDITS.md').toString())
  const sources=credits(docs,'../public/'+root)
  const hashes=new Map()
  const previews=new Map()
  for(const [file,value,preview] of rows(docs)){
    if(!file.endsWith('.mp3'))continue
    assert.match(value,/^`[a-f0-9]{64}`$/,file)
    put(hashes,file,value.slice(1,-1))
    if(preview)put(previews,file,preview)
  }
  const paths=new Set([root+'CREDITS.md'])
  for(const [name,[credit]] of table){
    const [author,original]=sources.get(name)??[]
    if(name==='car-horn.mp3'||name==='car-start.mp3'){
      const [artist,id,account,title]=name==='car-horn.mp3'
        ?['DeVern','349922','2866779','Car Horn Honk.wav']
        :['GiocoSound','401554','5820033','SFX_Car_Engine_Inside_Start.wav']
      assert.equal(credit,artist+' · ['+title+'](https://freesound.org/people/'+artist+'/sounds/'+id+'/)',name)
      const file=id+'_'+account+'-hq.mp3'
      assert.equal(original,'['+file+'](https://cdn.freesound.org/previews/'+id.slice(0,-3)+'/'+file+')',name)
      assert.match(previews.get(name),/^`[a-f0-9]{64}`$/,name)
      previews.delete(name)
    }else assert.match(credit,/^.+ · \[.+\]\(https:\/\/(?:opengameart\.org\/content|bigsoundbank\.com)\/[^)]+\)$/,name)
    assert(author&&original?.includes('](https://'),'Missing source '+name)
    assert.equal(attribution(credit),attribution(author),'Field author or source '+name)
    const filename=credit.match(/原件 `([^`]+)`/)?.[1]
    if(filename)assert(original.includes(filename),'Field original '+name)
    verify(read,root+name,hashes.get(name),1000,512*1024)
    sources.delete(name)
    hashes.delete(name)
    paths.add(root+name)
  }
  assert.deepEqual([...sources.keys(),...hashes.keys(),...previews.keys()],[],'Unlisted field credits or hashes')
  return paths
}

// Radio stores relative URLs, field playback prefixes its bare filenames.
// Scan only JS already loaded by the release pass, including lazy chunks.
export function collectAudioReferences(js,references){
  for(const [,,path] of js.matchAll(/(["'`])((?:audio\/radio\/)?[\w-]+\.mp3)\1/g)){
    references.add(path.includes('/')?path:'audio/field/'+path)
  }
}

export function engineAssets(read,models){
  const root='audio/engine/'
  const text=read(root+'CREDITS.md').toString()
  assert.match(text,/合成/)
  assert.match(text,/tools\/synth_engine\.py/)
  const loops=new Map([['pops',['pop1','pop2','pop3']]])
  for(const sound of new Set(models.map(model=>model.sound))){
    const profile=getEngineProfile(sound)
    assert(profile?.synth&&['ice','ev'].includes(profile.kind),'Unknown engine profile '+sound)
    const {kind,loopDir,revHz}=profile
    assert.match(loopDir,/^[a-z0-9-]+$/)
    put(loops,loopDir,kind==='ev'?['avas',...revHz.map((_,i)=>'run_'+i)]:
      revHz.flatMap((_,i)=>[i+'_on',i+'_off']))
  }
  const paths=new Set([root+'CREDITS.md'])
  assert(text.includes('https://creativecommons.org/licenses/by/4.0/') &&
    text.includes('https://creativecommons.org/publicdomain/zero/1.0/'), 'Missing engine recording licenses')
  for(const [person,id] of [['mmplisskin',90404],['ikbenraar',415276],['TheLittleCrow',669622],
    ['justVova',761685],['evsecrets',324119],['EvanBoyerman',754775],['enginemusic',43483]]){
    assert(text.includes('https://freesound.org/people/'+person+'/sounds/'+id+'/'), 'Missing engine source '+id)
  }
  assert(text.includes('https://creativecommons.org/licenses/by/3.0/'), 'Missing V12 license')
  for(const dir of ['m4-f82','fit-spoon','gt3-arrow','964-flat6','modely-ev','evija-ev','emira-v6','revuelto','svj']){
    const digest=createHash('sha256')
    for(const file of loops.get(dir))digest.update(read(root+'loops/'+dir+'/'+file+'.ogg'))
    const proof=rows(text).filter(row=>row[0]===dir)
    assert.equal(proof.length,1,'Missing or duplicate mix '+dir)
    assert.equal(proof[0][1],'`'+digest.digest('hex')+'`','Unreviewed engine mix '+dir)
  }
  for(const [label,,count] of rows(text)){
    if(!label.startsWith('`'))continue
    let total=0
    for(const [,dir] of label.matchAll(/`([\w-]+)`/g)){
      assert(loops.has(dir),'Unexpected engine credit '+dir)
      for(const clip of loops.get(dir))paths.add(root+'loops/'+dir+'/'+clip+'.ogg')
      total+=loops.get(dir).length
      loops.delete(dir)
    }
    assert.equal(total,Number(count),'Engine sample count '+label)
  }
  assert.deepEqual([...loops.keys()],[],'Missing engine credits')
  assert.equal(Number(text.match(/(\d+) 个 Ogg Vorbis/)?.[1]),paths.size-1,'Engine credit total')
  return paths
}

// The phone dialog inlines its own tiny voice pack. Hash the bytes emitted by
// the bundler as well as the source clips, so a newly added voice needs credits.
export function voiceAssets(read) {
  const section = read('docs/audio-credits.md').toString().split('## 街坊普通话录音')[1]?.split('\n## ')[0]
  assert(section?.includes('© 2006 Wei Gao, Vion Nicolas') &&
    section.includes('https://creativecommons.org/licenses/by/2.0/fr/'), 'Missing spoken word credits')
  const originals = new Map(), clips = new Map()
  for (const row of rows(section)) {
    if (!row[0].endsWith('.mp3')) continue
    const [file, attribution] = row
    assert.match(file, /^[a-z-]+\.mp3$/)
    const value = row.at(-1)
    assert.match(value, /^`[0-9a-f]{64}`$/)
    if (row.length === 5) {
      assert(attribution.includes('(https://commons.wikimedia.org/wiki/File:Zh-'), file)
      put(originals, file, value.slice(1,-1))
    } else {
      assert.equal(row.length, 2, file)
      const bytes = read('src/npc-lab/voices/' + file)
      const hash = createHash('sha256').update(bytes).digest('hex')
      assert.equal(hash, value.slice(1,-1), file)
      put(clips, file, hash)
    }
  }
  assert.deepEqual(new Set(clips.keys()), new Set(originals.keys()))
  assert.equal(new Set(clips.values()).size, 4)
  return new Set(clips.values())
}

export function collectVoiceClips(js, digests) {
  for (const [, data] of js.matchAll(/data:audio\/(?:mp3|mpeg);base64,([a-zA-Z0-9+/]+=*)/g)) {
    const bytes = Buffer.from(data, 'base64')
    assert.equal(bytes.toString('base64'), data)
    digests.add(createHash('sha256').update(bytes).digest('hex'))
  }
}
