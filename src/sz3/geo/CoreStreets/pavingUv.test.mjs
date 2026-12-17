import assert from 'node:assert/strict'
import test from 'node:test'
import {DoubleSide,Mesh,MeshStandardMaterial,Raycaster,ShaderLib,Vector3} from 'three'
import {surfaceTexture,STONE_REPEAT_M} from '../surfaceTexture.js'
import {armPoint,arms,branchStopDepth,junctions,PAINT,ROAD} from './layout.js'
import {streetGeometry} from './geometry.js'
import {varyPaving} from './pavingUv.js'

test('中心五路东侧骑行视角的虚线实际落在沥青上，高差 6 mm，宽度和前后间隔不变',()=>{
  const g=streetGeometry(),material=new MeshStandardMaterial({side:DoubleSide})
  try{
    const road=new Mesh(g.road,material),paint=new Mesh(g.mark,material)
    const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
    const j=junctions.find(site=>site.name==='中心五路')
    const start=branchStopDepth(j,-1)+16+6*8
    function at(d,m){
      const [x,z]=armPoint(j,-1,start+d,j.half/3+m)
      ray.ray.origin.set(x,1,z)
      const top=ray.intersectObject(road)[0]?.point.y
      assert.ok(Math.abs(top-ROAD)<1e-5)
      return ray.intersectObject(paint).some(p=>Math.abs(p.point.y-PAINT)<1e-5)
    }
    assert.ok(Math.abs(PAINT-ROAD-.006)<1e-8)
    for(const d of [.01,1.65,3.29]){
      for(const m of [0,.073,-.073])assert.ok(at(d,m))
      for(const m of [.077,-.077])assert.ok(!at(d,m))
    }
    for(const d of [-.01,3.31,7.91])assert.ok(!at(d,0))
    assert.ok(at(8.1,0))
    assert.deepEqual(Object.keys(g),['road','walk','mark','detail'])
  }finally{
    for(const mesh of Object.values(g))mesh.dispose()
    material.dispose()
  }
})

test('六个支臂外侧白边保持 15 cm 全宽，不与排水带或雨水篦子重叠',()=>{
  const g=streetGeometry(),material=new MeshStandardMaterial({side:DoubleSide})
  try{
    const layers=[g.mark,g.detail].map(geo=>new Mesh(geo,material))
    const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
    for(const side of [-1,1])for(const j of arms(side)){
      const along=.16+1+21*1.22
      const at=(s,off)=>{
        const [x,z]=armPoint(j,side,along,s*(j.half-off))
        ray.ray.origin.set(x,1,z)
        return ray.intersectObjects(layers).map(hit=>hit.point.y)
      }
      for(const s of [-1,1]){
        for(const offset of [.307,.38,.453]){
          const heights=at(s,offset)
          assert.ok(heights.length&&heights.every(y=>Math.abs(y-PAINT)<1e-5),j.name)
        }
        assert.ok(at(s,.15).some(y=>Math.abs(y-ROAD-.009)<1e-5))
        assert.ok(!at(s,.28).some(y=>Math.abs(y-PAINT)<1e-5))
      }
    }
  }finally{
    for(const mesh of Object.values(g))mesh.dispose()
    material.dispose()
  }
})

test('只替换现有高精度 WebGL2 石材颜色采样，低精度、其它图层和无图环境保留标准路径',()=>{
  const map=surfaceTexture('stone',6/STONE_REPEAT_M)
  const material=new MeshStandardMaterial({map}),original=ShaderLib.standard.fragmentShader
  const fallback=new MeshStandardMaterial({map:surfaceTexture('tactile')})
  try{
    const source=map.source,repeat=map.repeat.toArray()
    varyPaving(material)
    const sample=capabilities=>{
      const shader={fragmentShader:original}
      material.onBeforeCompile(shader,{capabilities})
      return shader.fragmentShader
    }
    assert.equal(sample(null),original)
    assert.equal(sample({isWebGL2:false,precision:'highp'}),original)
    assert.equal(sample({isWebGL2:true,precision:'mediump'}),original)
    const glsl=sample({isWebGL2:true,precision:'highp'})
    assert.equal(glsl.includes('#include <map_fragment>'),false)
    assert.equal(glsl.match(/textureGrad\(map,/g)?.length,1)
    assert.ok(glsl.includes('dFdx(vMapUv)')&&glsl.includes('dFdy(vMapUv)'))
    assert.equal(material.map.source,source)
    assert.deepEqual(map.repeat.toArray(),repeat)
    assert.notEqual(material.customProgramCacheKey(),fallback.customProgramCacheKey())
    const fn=fallback.onBeforeCompile
    varyPaving(fallback)
    assert.equal(fn,fallback.onBeforeCompile)
    varyPaving({map:null})
  }finally{
    map.dispose();material.dispose();fallback.map.dispose();fallback.dispose()
  }
})

// 抽样原贴图砖心，检查负坐标、半砖错缝、相邻图块的重复率和平均色。
test('石板仍为 600 × 400 mm，纵横各隔一幅后不再重现同一批颜色',()=>{
  const map=surfaceTexture('stone'),{width,height,data}=map.image
  const mod=(n,d)=>(n%d+d)%d
  const tones=[]
  for(let row=0;row<12;row++){
    const r=[]
    for(let col=0;col<8;col++){
      let sum=0,n=0
      for(let x=4;x<60;x+=3)for(let y=5;y<39;y+=2){
        const i=4*(Math.floor(row*height/12+y)*width+mod(col*64+x-row%2*32,width))
        sum+=(data[i]+2*data[i+1]+data[i+2])/4
        n++
      }
      r.push(sum/n)
    }
    tones.push(r)
  }
  map.dispose()
  assert.ok(Math.abs(STONE_REPEAT_M/8-.6)<1e-9&&Math.abs(STONE_REPEAT_M/12-.4)<1e-9)
  function at(col,row){
    const x=mod(col,37),y=mod(row,41)
    const k=mod(x*(x+13+11*y)+y*(3*y+7),127)
    return tones[mod(row+(Math.floor(k/8)%2)*6,12)][mod(col+k%8,8)]
  }
  for(const [dx,dy] of [[0,12],[8,0]]){
    let count=0,same=0,delta=0,tone=0
    for(let row=-1020;row< -340;row+=3)for(let col=184;col<287;col++){
      const a=at(col,row),b=at(col+dx,row+dy)
      count++
      if(a===b)same++
      delta+=Math.abs(a-b)
      tone+=a-tones[mod(row,12)][mod(col,8)]
    }
    assert.ok(same/count<.08)
    assert.ok(delta/count>4)
    assert.ok(Math.abs(tone/count)<.25)
  }
})
