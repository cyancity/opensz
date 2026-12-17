import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { compileFunction } from 'node:vm'
import { transformSync } from 'rolldown/utils'
import * as THREE from 'three'
import { WebGLPrograms } from 'three/src/renderers/webgl/WebGLPrograms.js'
import { WebGLUniforms } from 'three/src/renderers/webgl/WebGLUniforms.js'

// Exercise the actual factory without mounting a map or WebGL canvas.
const source=readFileSync(new URL('./FutianDistrict.jsx',import.meta.url),'utf8')
function factory(dev=false,search=''){
  const {code,errors}=transformSync('FutianDistrict.jsx',source,{
    jsx:{runtime:'classic'},define:{'import.meta.env.DEV':String(dev)},
  })
  assert.deepEqual(errors,[])
  const moduleBody=code.replace(/^import .*$/gm,'').replace(/^export /gm,'')
  return compileFunction(
    moduleBody+'\nreturn {useBuildingMaterials,writeFacadeAttr}',['THREE','useMemo','location']
  )(THREE,make=>make(),{search})
}
const {useBuildingMaterials,writeFacadeAttr}=factory()

// Use the installed Three revision's cache key and uniform uploader. Only
// the render context, WebGL calls and lighting counts are simulated.
function facadePass(materials,post,shadows) {
  const renderer={
    getRenderTarget:()=>post?{}:null, outputColorSpace:THREE.SRGBColorSpace,
    toneMapping:THREE.ACESFilmicToneMapping, shadowMap:{enabled:shadows,type:THREE.PCFShadowMap},
    state:{buffers:{depth:{getReversed:()=>false}}},
  }
  const programs=WebGLPrograms(renderer,{get:()=>null},new Set(),{precision:'highp'},{},{numPlanes:0,numIntersection:0})
  const lights={
    sun:[],directional:[{}],point:[],spot:[],spotLightMap:[],rectArea:[],hemi:[{}],
    sunShadowMap:[],directionalShadowMap:shadows?[{}]:[],pointShadowMap:[],spotShadowMap:[],
    numSpotLightShadowsWithMaps:0,numLightProbes:0,
  }
  const scene=new THREE.Scene()
  const rows={}
  for(const [kind,material] of Object.entries(materials)){
    const geo=new THREE.PlaneGeometry()
    writeFacadeAttr(geo,kind==='stone'?0:1,.27,.11)
    const mesh=new THREE.Mesh(geo,material)
    const p=programs.getParameters(material,lights,lights.directionalShadowMap,scene,mesh,[])
    const key=programs.getProgramCacheKey(p)
    p.uniforms=programs.getUniforms(material)
    material.onBeforeCompile(p,renderer)
    rows[kind]={key,shader:p.fragmentShader,vertex:p.vertexShader,uniforms:p.uniforms}
    geo.dispose()
  }
  programs.dispose()
  return rows
}

test('任一类外墙先入镜均只需一份程序，渲染目标和阴影变体仍独立',()=>{
  const materials=useBuildingMaterials({value:0})
  const keys=new Set()
  for(const post of [true,false])for(const shadows of [false,true]){
    const rows=facadePass(materials,post,shadows)
    for(const {key,shader,vertex} of Object.values(rows)){
      assert.equal(key,rows.glass.key)
      assert.equal(shader,rows.glass.shader)
      assert.equal(vertex,rows.glass.vertex)
      assert.match(shader,/uniform float uWinGain;/)
      assert.match(shader,/0\.55 \* uWinGain/)
      assert.match(shader,/mullion\) \* uWinGain;/)
      assert.match(shader,/0\.8 \* uWinGain/)
      keys.add(key)
    }
  }
  assert.equal(keys.size,4)
})

test('玻璃、石材与地标切换绘制时保留各自明暗，日夜进度仍可实时更新',()=>{
  const night={value:0}, materials=useBuildingMaterials(night)
  const expected={glass:[.22,.42,.34,1],stone:[.78,.06,.42,.9],sig:[.16,.5,.55,1.3]}
  assert.equal(new Set(Object.values(materials).map(m=>m.id)).size,3)
  const props=['uNight','uLitRatio','uWinGain']
  for(const post of [false,true]){
    const rows=facadePass(materials,post,true)
    const active={}
    const gl={
      getProgramParameter:()=>props.length,
      getActiveUniform:(_,i)=>({name:props[i],type:0x1406,size:1}), // FLOAT
      getUniformLocation:(_,name)=>name,
      uniform1f:(name,value)=>{active[name]=value},
    }
    const program=new WebGLUniforms(gl,{})
    for(const first of Object.keys(rows)){
      for(const phase of [0,.51,1,0]){
        night.value=phase
        for(const kind of [first,'stone','sig','glass',first]){
          const {uniforms}=rows[kind]
          const {roughness,metalness}=materials[kind]
          WebGLUniforms.upload(gl,program.seq,uniforms)
          assert.equal(active.uNight,phase)
          assert.deepEqual([roughness,metalness,active.uLitRatio,active.uWinGain],expected[kind])
        }
      }
    }
  }
})

// A/B on the installed Standard shader. Day panels, the shop strip, stone offices,
// roof, fog and other lighting must stay identical apart from the guarded block.
function shaderPair(dev,search=''){
  const night={value:0}
  const materials=factory(dev,search).useBuildingMaterials(night)
  const rows=facadePass(materials,true,true)
  for(const m of Object.values(materials))m.dispose()
  const {shader,vertex,key,uniforms}=rows.sig
  const a=shader.indexOf('mullion * 0.85);')+'mullion * 0.85);'.length
  const b=shader.indexOf('col = mix(col, col * 0.22, uNight * 0.85);')
  assert.ok(a>100&&b>a)
  assert.equal(uniforms.uNight,night)
  const body=shader.slice(a,b).trim()
  return {key,shader,body,vertex,outside:shader.slice(0,a)+shader.slice(b),names:Object.keys(uniforms)}
}

test('只有开发版地址可切回旧窗，日景、首层、石材与楼顶保持原样',()=>{
  const original=shaderPair(true,'?facadeNight=0')
  const lights=shaderPair(true,'?facadeNight=1')
  const current=shaderPair(false)
  assert.equal(shaderPair(false,'?facadeNight=0').shader,current.shader)
  assert.equal(shaderPair(false,'?facadeNight=1').shader,current.shader)
  assert.equal(shaderPair(true).shader,current.shader)
  assert.equal(shaderPair(true,'?facadeNight=2').shader,current.shader)
  assert.equal(shaderPair(true,'?facadeNight=x').shader,current.shader)
  assert.equal(new Set([original.key,lights.key,current.key]).size,3)
  assert.equal(current.outside,original.outside)
  assert.equal(current.outside,lights.outside)
  assert.equal(current.vertex,original.vertex)
  assert.deepEqual(current.names,original.names)
  assert.match(original.body,/float whash = fhash21\(cellId/)
  assert.match(current.body,/^if \(uNight > 0\.0\) \{[\s\S]*\}$/)
  assert.match(current.shader,/varying vec3 vViewPosition;/)
  assert.equal(lights.body.match(/gEmisAcc \+=/g).length,1)
  assert.equal(current.body.match(/gEmisAcc \+=/g).length,2)
  assert.ok(current.body.startsWith(lights.body.slice(0,lights.body.lastIndexOf('}')).trimEnd()))
  assert.equal(current.body.match(/fhash21\(/g).length,original.body.match(/fhash21\(/g).length)
  assert.doesNotMatch(current.body,/\b(?:texture\w*|fwidth|dFdx|dFdy|discard|uniform)\b/)
  assert.equal(lights.body.match(/vec3\([\d.]+, ?[\d.]+, ?[\d.]+\)/g).join(),
    original.body.match(/vec3\([\d.]+, ?[\d.]+, ?[\d.]+\)/g).join())
})

test('只有近景暗窗得到少量天光，框、侧面和黄昏较暗，320 米外及亚像素处归零',()=>{
  const {body}=shaderPair(false)
  const statements=body.match(/vec3 glassEye = [^;]+;[\s\S]*?float pane = [^;]+;/)?.[0]
  assert.ok(statements)
  const probe=compileFunction([
    'const dot=(a,b)=>a*b', // The scalar eye distance has the same squared norm.
    'const smoothstep=(a,b,s)=>{const t=Math.max(0,Math.min(1,(s-a)/(b-a)));return t*t*(3-2*t)}',
    statements.replace(/\b(?:float|vec3) /g,'const '),
    'return skyAmount * pane',
  ].join('\n'),['vViewPosition','uNight','lit','roomFade','mullion','an'])
  const at=(m,night=1,lit=0,fade=0,bar=0,z=1)=>probe(m/5,night,lit,fade,bar,{z})
  const [expr,r,g,b,scale]=body.match(/gEmisAcc \+= \(vec3\(([\d.]+),([\d.]+),([\d.]+)\) \+ ([\d.]+) \* skyRef\) \* \(skyAmount \* pane\);/)||[]
  assert.ok(expr)
  // The top pane has the strongest pre-existing sky tint and a 1.14 variation ceiling.
  const bound=[r,g,b].map((v,i)=>Number(v)+Number(scale)*[.35,.59,.78][i]*1.14)
  assert.ok(bound[0]>0&&bound[0]<bound[1]&&bound[1]<bound[2]&&bound[2]<.071)
  for(const d of [1,80,160,180,230,270,320,450,2000]){
    assert.equal(at(d,0),0)
    assert.equal(at(d,1,1),0)
    assert.equal(at(d,1,0,1),0)
    if(d<=160)assert.equal(at(d),1)
    if(d>=320)assert.equal(at(d),0)
    if(d<320){
      assert.ok(at(d)>0&&at(d)<=1)
      assert.equal(at(d,.5),.25*at(d))
      assert.equal(at(d,1,0,.5),.5*at(d))
      assert.ok(at(d,1,0,0,1)>0&&at(d,1,0,0,1)<.35*at(d))
      assert.ok(at(d,1,0,0,0,0)<at(d))
    }
  }
  let prev=1
  for(let n=1590;n<=3210;n++){
    const a=at(n/10)
    assert.ok(a<=prev&&prev-a<.0015)
    prev=a
  }
})

// Evaluate the actual scalar GLSL expression strings, without a browser or
// WebGL. Sweep quantiles instead of assuming CPU and GPU sine hashes agree.
function windowProbe(){
  const {body}=shaderPair(false)
  const scalar=name=>{
    const source=body.match(new RegExp('float '+name+' = ([^;]+);'))?.[1]
    assert.ok(source,name)
    return 'const '+name+'='+source
  }
  const office=body.match(/vec2 office = vec2\((floor\(.+\)), cellId.y\);/)?.[1]
  assert.ok(office)
  assert.match(body,/whash = fhash21\(office \+/)
  assert.match(body,/\* wl \* uNight \* \(1.0 - mullion\) \* uWinGain;/)
  return compileFunction([
    'const {floor,max}=Math',
    'const step=(a,b)=>+(b>=a)',
    'const mix=(a,b,t)=>a+(b-a)*t',
    'const smoothstep=(a,b,s)=>{const t=Math.max(0,Math.min(1,(s-a)/(b-a)));return t*t*(3-2*t)}',
    'const farGrid=smoothstep(.38,1.15,max(fw.x,fw.y))',
    'const room='+office,
    ...['lit','roomFade','outputLevel','wl'].map(scalar),
    'return {room,lit,roomFade,energy:wl*uNight*(1-mullion)*uWinGain}',
  ].join('\n'),['cellId','level','whash','fw','pj','uLitRatio','uWinGain','uNight','mullion'])
}

test('同楼层每三窗一间，近景保持点灯比例并限制高光，昼夜平滑切换',()=>{
  const sample=windowProbe()
  const fw={x:.132,y:.054}
  for(const [ratio,gain] of [[.34,1],[.55,1.3]]){
    let lit=0,max=0,total=0
    for(let f=0;f<80;f++)for(let i=0;i<120;i++){
      const level=(f+.5)/80,hash=(i+.5)/120
      const args=[{x:i-60},level,hash,fw,1,ratio,gain]
      const out=sample(...args,1,0)
      assert.equal(out.roomFade,0)
      assert.equal(sample(...args,0,0).energy,0)
      assert.equal(sample(...args,1,1).energy,0)
      assert.ok(Math.abs(sample(...args,.51,0).energy-out.energy*.51)<1e-8)
      assert.equal(out.room,Math.floor((i-60+Math.floor(level*3))/3))
      lit+=out.lit
      max=Math.max(max,out.energy)
      total+=out.energy
    }
    assert.ok(Math.abs(lit/(80*120)-ratio)<.001)
    assert.ok(max<=.54*gain&&max>.53*gain)
    const fraction=total/(80*120*ratio*gain)
    assert.ok(fraction>.44&&fraction<.48)
  }
})

test('斜看、低分辨率和远处窗光收敛，缩放没有硬切或额外频闪源',()=>{
  const sample=windowProbe()
  for(const [width,height] of [[1,0],[0,.5],[.345,.244],[.57,.23]]){
    let lastLit,lastDark
    for(let i=0;i<=1000;i++){
      const fw={x:width*i/1000,y:height*i/1000}
      const read=h=>sample({x:-83},.8,h,fw,.4,.55,1.3,1,.25).energy
      const light=read(.99),dark=read(.001)
      assert.ok(light>=dark&&dark>=0)
      if(i>0){
        assert.ok(Math.abs(light-lastLit)<.002)
        assert.ok(Math.abs(dark-lastDark)<.002)
      }
      lastLit=light
      lastDark=dark
    }
    if(width===1||height===.5){
      assert.ok(Math.abs(lastLit-lastDark)<1e-8)
      assert.ok(Math.abs(lastLit-.55*.32*1.3*.75)<1e-8)
    }else{
      assert.ok(lastLit-lastDark<.32)
      assert.ok(lastDark>0)
    }
  }
})
