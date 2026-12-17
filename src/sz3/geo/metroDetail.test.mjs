import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {METRO_LAYOUT} from '../collision/metroLayout.js'
import {expoGate} from './expoMetro.js'
import {buildExitDetail,exitPanels,isExpoExit} from './metroDetail.js'

const gate=METRO_LAYOUT.find(isExpoExit)
const up=new T.Vector3(0,1,0)
const start=new T.Vector3(gate.x,gate.ground,gate.z)
const toWorld=(x,y,z)=>new T.Vector3(x,y,z).applyAxisAngle(up,gate.yaw).add(start)
const local=p=>p.clone().sub(start).applyAxisAngle(up,-gate.yaw)
const epsilon=.00002
const near=(a,b)=>assert(Math.abs(a-b)<epsilon,a+' ≠ '+b)

test('D 口独立细节严格落在原站亭、挑檐和立牌碰撞轮廓内',t=>{
  assert.deepEqual(METRO_LAYOUT.filter(isExpoExit),[gate])
  assert.equal(gate.name,expoGate.name)
  assert.equal(gate.boardSide,-1)
  const detail=buildExitDetail(gate)
  t.after(()=>Object.values(detail).forEach(g=>g.dispose()))
  const bases=new Set()
  for(const [key,g] of Object.entries(detail)){
    assert.equal(g.groups.length,0)
    const {position,normal,color}=g.attributes
    if(key!=='glass')assert.equal(position.count,color.count)
    for(let i=0;i<position.count;i++){
      const {x,y,z}=local(new T.Vector3().fromBufferAttribute(position,i))
      near(new T.Vector3().fromBufferAttribute(normal,i).length(),1)
      assert(y>=-epsilon)
      if(x<-.7){
        const pole=Math.hypot(x+.95,z-.5)<=.03+epsilon&&y<=.555+epsilon
        const caseBox=Math.abs(x+.95)<=.025+epsilon&&Math.abs(z-.5)<=.58+epsilon&&
          y>=.555-epsilon&&y<=.935+epsilon
        assert(pole||caseBox)
      }else{
        const high=y>=.417-epsilon
        assert(Math.abs(x)<=(high?.63:.6)+epsilon)
        assert(Math.abs(z)<=(high?.43:.4)+epsilon)
        assert(y<=.62+epsilon)
        if(key==='glass')assert(Math.abs(x)>.55)
        if(key==='shell'&&y<epsilon&&Math.abs(x)>.55){
          bases.add(Math.sign(x)+'/'+Math.round(z/.36))
        }
      }
    }
  }
  assert.equal(bases.size,6)
  assert(detail.shell.index.count/3+detail.lights.index.count/3<2000)
})

test('踏面连续下降，通栏采样无第二层、空缝或立面锯齿',t=>{
  const detail=buildExitDetail(gate)
  const obj=new T.Mesh(detail.shell,new T.MeshBasicMaterial())
  t.after(()=>{obj.material.dispose();Object.values(detail).forEach(g=>g.dispose())})
  for(const x of [-.35,-.24,-.08,.113,.271,.35]){
    let prev=.032
    for(let i=0;i<=97;i++){
      const z=.275-.587*i/97
      const ray=new T.Raycaster(toWorld(x,.06,z),new T.Vector3(0,-1,0),0,.061)
      const hits=ray.intersectObject(obj)
      assert.equal(hits.length,1)
      const y=hits[0].point.y-gate.ground
      assert(y<=prev+epsilon&&y>.006)
      assert(hits[0].face.normal.y>.96)
      prev=y
    }
    assert(prev<.009)
  }
})

test('原有站名立牌双面取景点都在字带内，柱子不再遮住字带',t=>{
  const faces=exitPanels(gate)
  const detail=buildExitDetail(gate)
  const obj=new T.Mesh(detail.shell,new T.MeshBasicMaterial())
  t.after(()=>{obj.material.dispose();Object.values(detail).forEach(g=>g.dispose())})
  assert.equal(faces.length,3)
  const lintel=faces[0]
  assert(lintel.y-lintel.h/2>.41)
  for(const panel of faces.slice(1)){
    const sign=Math.sign(panel.turn)
    near(panel.x,gate.boardSide*.95+sign*.028)
    near(panel.y,.745)
    near(panel.z,.5)
    for(const z of [-.005,.01,.5,.98,.99]){
      assert(Math.abs(z-panel.z)<panel.w/2)
      for(const y of [-.16,0,.16]){
        assert(Math.abs(y)<=panel.h/2)
        const eye=toWorld(panel.x+sign*.1,panel.y+y,z)
        const direction=new T.Vector3(-sign,0,0).applyAxisAngle(up,gate.yaw)
        const hit=new T.Raycaster(eye,direction,0,.2).intersectObject(obj)[0]
        assert(hit&&hit.distance>.1&&hit.distance<.11)
      }
    }
  }
})

test('站亭和灯带各一批，玻璃和双面站名复用实际站口组件的图集与批次',async t=>{
  const {registerHooks}=await import('node:module')
  const {readFileSync}=await import('node:fs')
  const {transformSync}=await import('rolldown/experimental')
  const {createElement,Children}=await import('react')
  const {renderToStaticMarkup}=await import('react-dom/server')
  const hooks=registerHooks({load(url,ctx,next){
    if(!url.endsWith('/sz3/Signs.jsx'))return next(url,ctx)
    const source=transformSync(url,readFileSync(new URL(url),'utf8'),{sourceType:'module'}).code
    return {format:'module',shortCircuit:true,source}
  }})
  t.after(()=>hooks.deregister())
  const {MetroEntrances}=await import('../Signs.jsx')
  const letters=[],canvases=[],gradient=()=>({addColorStop(){}})
  const context=new Proxy({
    fillText:value=>letters.push(value),measureText:value=>({width:String(value).length*26}),
    createLinearGradient:gradient,createRadialGradient:gradient,
  },{get:(o,k)=>o[k]??(()=>{})})
  const prior=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>prior?Object.defineProperty(globalThis,'document',prior):delete globalThis.document)
  globalThis.document={createElement:tag=>{
    assert.equal(tag,'canvas')
    const canvas={getContext:()=>context}
    canvases.push(canvas)
    return canvas
  }}
  let meshes
  function Probe(){
    meshes=Children.toArray(MetroEntrances().props.children).map(child=>child.props.object)
    return null
  }
  renderToStaticMarkup(createElement(Probe))
  t.after(()=>meshes.forEach(m=>{m.geometry.dispose();m.material.map?.dispose();m.material.dispose()}))
  assert.equal(meshes.length,5)
  assert(meshes.every(m=>m.isMesh&&m.geometry.groups.length===0))
  assert.equal(meshes.filter(m=>m.material.transparent).length,1)
  assert.equal(meshes.filter(m=>m.material.vertexColors).length,2)
  assert.equal(meshes.filter(m=>m.material.isMeshBasicMaterial).length,1)
  const signs=meshes.find(m=>m.material.map)
  assert.equal(signs.geometry.index.count,((METRO_LAYOUT.length-1)*9+3)*6)
  assert.equal(canvases.length,1)
  assert.equal(signs.material.map.image,canvases[0])
  assert.equal(signs.material.emissiveMap,signs.material.map)
  assert.equal(letters.filter(s=>s===gate.exit).length,2)
  const uv=signs.geometry.attributes.uv
  const first=METRO_LAYOUT.indexOf(gate)*9*4
  const cell=i=>[uv.getX(first+4*i),uv.getY(first+4*i)]
  assert.notDeepEqual(cell(0),cell(1))
  assert.deepEqual(cell(1),cell(2))
})
