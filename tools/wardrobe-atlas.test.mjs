import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import sharp from 'sharp'
import * as T from 'three'
import {makeAvatar} from '../src/sz3/avatar/character.js'
import {normalizeAppearance,avatarScale} from '../src/sz3/avatar/appearance.js'
import {outfits} from '../src/sz3/avatar/lookbook.js'
import {layout,preview,options,sourceFiles,serve,validate} from './wardrobe-atlas.mjs'
import {auditWardrobe} from './review/release.mjs'

const origin='http://127.0.0.1'
const dir='inbox/crew/wardrobe-art/'

test('发布图集必须唯一、与原图逐字节相同、尺寸正确并由缩略图样式引用',async()=>{
  const source=await readFile(new URL('../src/sz3/avatar/looks.webp',import.meta.url))
  const css=await readFile(new URL('../src/sz3/avatar/appearance.css',import.meta.url),'utf8')
  const atlas='assets/looks-a_B-12.webp'
  const file=atlas.slice('assets/'.length)
  const style='assets/editor-123.css'
  const bundled=css.replace('looks.webp',file)
  const minified='.av-panel .av-thumb{background-image:url(./'+file+')}'
  const check=({text=bundled,bytes=source,original=source,images=[atlas]}={})=>
    auditWardrobe(new Set([...images,style]),path=>path===style?text:bytes,original)
  assert.equal(await check(),atlas)
  assert.equal(await check({text:minified}),atlas)
  for(const text of [css,'/*'+minified+'*/',minified.replace('.av-thumb','.other'),
    minified.replace('./','../'),minified+minified.replace(file,'looks-old.webp')]){
    await assert.rejects(check({text}),/thumbnail CSS/)
  }
  await assert.rejects(check({bytes:source.subarray(1)}),/Changed after build/)
  const tiny=await sharp({create:{width:1,height:1,channels:3,background:'white'}}).webp().toBuffer()
  await assert.rejects(check({bytes:tiny,original:tiny}),/792×1450/)
  await assert.rejects(check({images:[]}),/Expected one/)
  await assert.rejects(check({images:[atlas,'assets/looks-old.webp']}),/Expected one/)
  await assert.rejects(check({images:['assets/looks.webp']}),/looks-/)
})

test('仅可生成对照 WebP，拒绝原图地址、任意路径、覆盖选项和浏览器路径',()=>{
  assert.equal(options([]).file,dir+'looks.webp')
  assert.deepEqual(options(['--out','.\\inbox\\crew\\wardrobe-art\\looks-v2.webp'],'chrome'),
    {file:dir+'looks-v2.webp',channel:'chrome'})
  for(const file of ['src/sz3/avatar/looks.webp','../'+dir+'looks.webp','file:///looks.webp',
    dir+'../looks.webp',dir+'a/b.webp',dir+'con.webp',dir+'x:stream.webp',dir+'a.png',dir+'a.webp?x=1']){
    assert.throws(()=>options(['--out',file]))
  }
  assert.throws(()=>options(['--force']))
  assert.throws(()=>options([], 'firefox'))
})

test('本地白名单正好包含角色和 Three 的模块闭包，不加载页面、存档或现有图集',async()=>{
  const files=await sourceFiles()
  const shell=serve(files,'GET',origin+'/')
  assert.match(shell.body,/type="importmap"/)
  assert.match(shell.headers['Content-Security-Policy'],/connect-src 'none'/)
  const found=new Set(['/src/sz3/avatar/character.js'])
  for(const path of found){
    const url=origin+path
    const mod=serve(files,'GET',url)
    assert.ok(mod,path)
    for(const [,dep] of mod.body.matchAll(/^(?:import|export)\s.*?from\s*['"]([^'"]+)['"]/gm)){
      if(dep==='three')found.add('/three/three.module.js')
      else {
        assert.ok(dep.startsWith('./'),dep)
        found.add(new URL(dep,url).pathname)
      }
    }
    assert.equal(serve(files,'POST',url),null)
    assert.equal(serve(files,'GET',url+'?other'),null)
  }
  assert.deepEqual(found,new Set(files.keys()))
  for(const path of ['/src/sz3/store.js','/src/sz3/avatar/looks.webp','/.env','/src/main.jsx']){
    assert.equal(serve(files,'GET',origin+path),null)
  }
  for(const host of ['https://example.invalid','http://127.0.0.1.invalid','http://127.0.0.1:51284']){
    assert.equal(serve(files,'GET',host+'/'),null)
    assert.equal(serve(files,'GET',host+'/three/three.module.js'),null)
  }
})

test('预览配方与编辑器的灯光、人物朝向和图格尺寸一致',async()=>{
  const editor=await readFile(new URL('../src/sz3/avatar/AppearanceEditor.jsx',import.meta.url),'utf8')
  const css=await readFile(new URL('../src/sz3/avatar/appearance.css',import.meta.url),'utf8')
  const number=n=>String(n).replace(/^0\./,'.')
  const [sky,ground,strength]=preview.sky
  assert.ok(editor.includes("<hemisphereLight args={['"+sky+"','"+ground+"',"+strength+"]}"))
  for(const [color,intensity,...pos] of [preview.sun,preview.rim])
    assert.ok(editor.includes('<directionalLight position={['+pos+']} color="'+color+'" intensity={'+intensity+'}'))
  assert.ok(editor.includes('position:[0,0,'+number(preview.distance)+'],fov:'+preview.fov+
    ',near:'+number(preview.near)+',far:'+preview.far))
  assert.ok(editor.includes('[yaw,turn]=useState('+number(preview.yaw)+')'))
  assert.ok(editor.includes(':-'+number(-preview.ground)+'} rotation-y={yaw}'))
  assert.ok(css.includes('aspect-ratio:'+layout.width+'/'+layout.height))
  assert.ok(css.includes('background-size:'+layout.cols*100+'% '+layout.rows*100+'%'))
  assert.deepEqual([layout.width*layout.cols,layout.height*layout.rows],[792,1450])
})

test('缺格、重复、坐标错位、过小和贴边的人像均不会通过导出检查',()=>{
  const cells=outfits.map(({id,card})=>({card,id,x:card%6*132,y:Math.floor(card/6)*290,
    ink:6500,hash:card,minX:29,minY:16,maxX:103,maxY:277}))
  validate(cells)
  assert.throws(()=>validate(cells.slice(0,-1)))
  for(const invalid of [{id:cells[1].id},{hash:1},{x:132},{y:290},{ink:0},{minX:0},{maxY:289},{maxY:193}]){
    assert.throws(()=>validate([{...cells[0],...invalid},...cells.slice(1)]))
  }
})

test('离线逐套投影真实骨骼顶点，30 套服装完整入格且鞋底对齐',()=>{
  const {width,height,rows,cols}=layout
  assert.equal(outfits.length,rows*cols)
  const camera=new T.PerspectiveCamera(preview.fov,width/height,preview.near,preview.far)
  camera.position.z=preview.distance
  camera.zoom=preview.zoom
  camera.setViewOffset(width,height,0,preview.cropY,width,height)
  camera.updateMatrixWorld(true)
  const group=new T.Group()
  group.rotation.y=preview.yaw
  group.position.y=preview.ground
  const v=new T.Vector3(),foot=[]
  for(const item of outfits){
    const p=normalizeAppearance({look:item.id})
    const actor=makeAvatar(p,item.top)
    try{
      actor.pose(1/60,0,false,{preview:true})
      group.scale.setScalar(avatarScale(p))
      group.add(actor.mesh)
      group.updateMatrixWorld(true)
      const bounds=new T.Box3()
      for(let i=0;i<actor.mesh.geometry.attributes.position.count;i++){
        actor.mesh.getVertexPosition(i,v)
        bounds.expandByPoint(v.applyMatrix4(actor.mesh.matrixWorld).project(camera))
      }
      assert.ok(bounds.min.x>-.94&&bounds.max.x<.94,item.id)
      assert.ok(bounds.min.y>-.97&&bounds.max.y<.97,item.id)
      assert.ok(bounds.max.y-bounds.min.y>1.52,item.id)
      foot.push((1+bounds.min.y)*height/2)
    }finally{
      group.remove(actor.mesh)
      actor.dispose()
    }
  }
  assert.ok(Math.max(...foot)-Math.min(...foot)<5)
})
