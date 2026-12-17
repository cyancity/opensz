import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { MeshBasicMaterial, SRGBColorSpace, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'
import { createTileLoader } from '../../perf/tileGeometry.js'
import { tilingTex, Y } from '../../sz/futianSurface.js'
import { STONE_REPEAT_M, pavingAnisotropy, surfaceTexture } from './surfaceTexture.js'
import { buildPavingGeo } from './sidewalkMesh.js'
import { streetGroundMap } from './wongteeGround.js'

test('街面四张 RGBA 贴图逐字节保留原有颗粒、接缝和轮迹',()=>{
  const before={
    stone:'9c7705d569115f726c1427113e89f9d89b326e1f25a49b772079d3c1810e382a',
    tactile:'67c77d08d301c46348bb245f4c1dddd53e27435dfbf74a5f4575c96133462bf3',
    asphalt:'16a581e607e5a77340bb1fe7aa863c0d89f6c6923ac7d27b8adada853778ca0b',
    arterial:'f80785aeff584871116fef28f2e51f5f28435ddbb4d1511fb26af9b301329ab0',
  }
  for(const [kind,hash] of Object.entries(before)){
    const map=surfaceTexture(kind)
    assert.equal(createHash('sha256').update(map.image.data).digest('hex'),hash,kind)
    map.dispose()
  }
})

test('主路、支路、人行道和底图共享纹理资源，缩放与销毁互不干扰',()=>{
  const stone=surfaceTexture('stone'), ground=streetGroundMap(720,380), walk=tilingTex('sidewalkTexture')
  const road=surfaceTexture('asphalt'), backup=tilingTex('asphaltTexture')
  assert.notEqual(ground,walk)
  assert.equal(stone.source,ground.source)
  assert.equal(walk.source,ground.source)
  assert.equal(road.source,backup.source)
  assert.equal(ground.repeat.x,720*10/STONE_REPEAT_M)
  assert.equal(walk.repeat.x,8/STONE_REPEAT_M)
  assert.equal(walk.repeat.y,10/STONE_REPEAT_M)
  ground.repeat.set(4,5)
  ground.dispose()
  assert.deepEqual(stone.repeat.toArray(),[1,1])
  for(const map of [stone,walk,road,backup,surfaceTexture('tactile'),surfaceTexture('arterial')]){
    assert.equal(map.colorSpace,SRGBColorSpace)
    assert.equal(map.minFilter,LinearMipmapLinearFilter)
    assert.equal(map.magFilter,LinearFilter)
    assert.ok(map.generateMipmaps&&map.anisotropy>=4)
    assert.ok(map.wrapS===RepeatWrapping&&map.wrapT===RepeatWrapping)
    map.dispose()
  }
})

test('米灰石材有板间色差、细缝，盲道宽约四十厘米，沥青保留冷灰颗粒',()=>{
  for(const kind of ['stone','tactile','asphalt','arterial']){
    const map=surfaceTexture(kind)
    const {data,width,height}=map.image
    const pavers=kind==='stone'||kind==='tactile'
    const n=width*height
    let r=0,g=0,b=0,rr=0,seams=0,guide=0
    for(let i=0;i<n;i++){
      const a=data[i*4],c=data[i*4+1],d=data[i*4+2]
      r+=a;g+=c;b+=d;rr+=a*a
      if(a<125)seams++
      if(a-d>65)guide++
      if(data[i*4+3]!==255)assert.fail('铺装应完全不透明')
    }
    const spread=Math.sqrt(rr/n-(r/n)**2)
    if(pavers){
      assert.ok(r>g&&g>b && g/n>139 && g/n<161)
      assert.ok(spread>10 && spread<23)
      assert.ok(seams/n>.02 && seams/n<.061)
    }else{
      assert.ok(r<g&&g<b && g/n>78 && g/n<96)
      assert.ok(spread>6 && spread<12)
    }
    if(kind==='tactile')assert.ok(Math.abs(guide/n*8-.4)<.015)
    else assert.equal(guide,0)
    map.dispose()
  }
})

test('解码后黄线和虚线贴地，斑马线高出主路 1–2.5 cm，三者均低于实铺地砖与路缘',async()=>{
  const base=new URL('../../../public/chunks/manifest.json',import.meta.url)
  const {tiles}=JSON.parse(await readFile(base))
  const file=tiles.find(t=>t.id==='-1_-2').lod0
  const keys=['glass','stone','sig','major','minor','walk','yellow','dash','crown']
  const mats=Object.fromEntries(keys.map(k=>[k,new MeshBasicMaterial()]))
  const load=createTileLoader(base,mats,async url=>new Response(await readFile(url)))
  const tile=await load({file,lod:0},new AbortController().signal)
  const height=key=>tile.meshes.find(m=>m.name===key).userData.tileBounds.max.y
  // 分片不再重复烘焙底层 walk。检查实际街景网格中石材和盲道的最低点。
  assert.ok(!tile.meshes.some(m=>m.name==='walk'))
  const walk=buildPavingGeo()
  walk.computeBoundingBox()
  assert.equal(walk.groups.length,2)
  assert.ok(Math.abs(walk.boundingBox.min.y-Y.paving)<1e-6)
  const pavement=height('major')
  assert.ok(Math.abs(pavement-Y.major)<1e-6)
  for(const [top,mm] of [[height('yellow'),5],[height('dash'),2.5],[Y.zebra+.0005,24]]){
    const clearance=(top-pavement)*5
    // 双幅标线按贴地后的世界顶点校验，精确到 0.01 mm。
    assert.ok(Math.abs(clearance*1000-mm)<.01)
    if(mm===24)assert.ok(clearance>.01 && clearance<.025)
    assert.ok(top<walk.boundingBox.min.y && top<Y.curb)
  }
  walk.dispose()
  tile.dispose()
  for(const m of Object.values(mats))m.dispose()
})

test('pavingAnisotropy 按画质档位与硬件上限安全钳制', () => {
  const cap16 = { capabilities: { getMaxAnisotropy: () => 16 } }
  const cap4 = { capabilities: { getMaxAnisotropy: () => 4 } }
  const cap2 = { capabilities: { getMaxAnisotropy: () => 2 } }
  assert.equal(pavingAnisotropy(cap16, 3), 8)
  assert.equal(pavingAnisotropy(cap16, 2), 8)
  assert.equal(pavingAnisotropy(cap16, 1), 4)
  assert.equal(pavingAnisotropy(cap16, 0), 4)
  assert.equal(pavingAnisotropy(cap4, 3), 4)
  assert.equal(pavingAnisotropy(cap2, 3), 2)
  assert.equal(pavingAnisotropy(null, 3), 4)
})
