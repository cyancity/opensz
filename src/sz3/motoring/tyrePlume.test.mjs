import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferAttribute,BufferGeometry,DirectionalLight,Fog,Points,Scene,ShaderMaterial,Vector3} from 'three'
import {firstPuff,makeTrails,sampleTrails,SMOKE_LIFE} from './skidTrail.js'
import {makePlume,smokeFragment,smokeVertex,syncPlume} from './tyrePlume.js'

function rig(ctx){
  const t=makeTrails(),state=makePlume(),scene=new Scene()
  const sun=new DirectionalLight(0xffe8d5,3.4)
  sun.position.set(20,12,13)
  scene.add(sun)
  const g=new BufferGeometry()
  g.setIndex(new BufferAttribute(t.cloudIndex,1))
  g.setAttribute('position',new BufferAttribute(t.fog,3))
  g.setAttribute('parameters',new BufferAttribute(t.mist,4))
  g.setAttribute('outflow',new BufferAttribute(t.outflow,2,true))
  const uniforms=Object.fromEntries(Object.entries(state.uniforms).map(([k,p])=>
    [k,{value:k==='ray'?new Vector3():p.value}]))
  const material=new ShaderMaterial({uniforms,transparent:true,depthWrite:false,
    vertexShader:smokeVertex,fragmentShader:smokeFragment})
  const points=new Points(g,material)
  const v={driving:true,kind:'car',x:0,z:0,yaw:0,speed:12,vx:0,vz:12,
    skidIntensity:1,drifting:true,condition:100}
  let now=0
  const advance=(dt=1/30,level=3,seat=false)=>{
    now+=dt
    v.z+=dt*v.speed
    sampleTrails(t,v,now,level)
    syncPlume(points,state,t,now,720,level,scene,seat)
  }
  ctx.after(()=>{g.dispose();material.dispose();state.dispose()})
  return {t,v,scene,g,state,sun,points,advance,u:uniforms}
}

test('Smoke updates the actual material, reacts to light and restores a hidden cockpit buffer',ctx=>{
  const {t,scene,g,state,sun,points,advance,u}=rig(ctx)
  advance()
  assert.equal(points.visible,false)
  advance()
  assert.equal(points.visible,true)
  assert.equal(g.drawRange.count,2)
  assert.equal(u.day.value,1)
  assert.equal(u.detail.value,1)
  assert.equal(u.screen.value,720)
  assert.ok(u.ray.value.dot(sun.position.clone().normalize())>.999)
  assert.equal(state.uniforms.screen.value,0)
  for(let i=0;i<80;i++)advance(1/30,3,true)
  assert.equal(points.visible,false)
  assert.ok(t.smoke>75)
  sun.intensity=.3
  sun.position.set(-15,3,-4)
  advance()
  assert.ok(points.visible)
  assert.equal(u.day.value,0)
  assert.ok(u.ray.value.x<0&&u.ray.value.z<0)
  assert.deepEqual(g.drawRange,{start:firstPuff(t),count:t.smoke})
  assert.deepEqual(g.attributes.position.updateRanges,[{start:0,count:t.fog.length}])
  assert.deepEqual(g.attributes.parameters.updateRanges,[{start:0,count:t.mist.length}])
  scene.remove(sun)
  scene.fog=new Fog(0x0a1224,0,10)
  advance(1/30,0)
  assert.ok(u.day.value<.1&&u.detail.value===0&&u.cap.value<=80)
  assert.ok(t.smoke<=32)
  sampleTrails(t,null,100,0)
  syncPlume(points,state,t,100,720,0,scene,false)
  assert.equal(points.visible,false)
})

test('A low-rate frame crossing the ring uploads both tyres and all intervening puffs in one draw',ctx=>{
  const {t,g,points,advance}=rig(ctx)
  for(let i=0;i<64;i++)advance()
  assert.equal(t.puff,126)
  advance(.1)
  assert.equal(t.hazeStart,126)
  assert.equal(t.hazeCount,6)
  assert.equal(t.puff,4)
  assert.equal(t.haze,2)
  assert.equal(points.visible,true)
  assert.deepEqual(g.attributes.position.updateRanges,[{start:378,count:6},{start:0,count:12}])
  assert.deepEqual(g.attributes.parameters.updateRanges,[{start:504,count:8},{start:0,count:16}])
  assert.deepEqual(g.drawRange,{start:firstPuff(t),count:t.smoke})
  const index=g.getIndex().array
  assert.ok(t.vapour[126]<t.vapour[0]&&t.vapour[0]<t.vapour[2])
  for(let i=0;i<g.drawRange.count;i++){
    const a=index[g.drawRange.start+i]
    assert.ok(t.lastSmoke-t.vapour[a]<SMOKE_LIFE)
  }
})

test('Procedural density is one reusable, non-uniform single-channel tile with explicit disposal',()=>{
  const state=makePlume()
  const map=state.uniforms.noiseMap.value
  assert.ok(map.isDataTexture)
  const {data,width,height}=map.image
  assert.equal(data.byteLength,width*height)
  assert.ok(data.byteLength<=4096)
  assert.ok(new Set(data).size>160)
  assert.ok(data.some(x=>x<50)&&data.some(x=>x>200))
  let disposed=0
  map.addEventListener('dispose',()=>disposed++)
  state.dispose()
  assert.equal(disposed,1)
})

test('High-DPR mobile portrait scales point-size cap while keeping low-tier pool bounded and single-draw',ctx=>{
  const {t,scene,g,state,points,advance,u}=rig(ctx)
  for(let i=0;i<60;i++)advance(1/30,1)
  syncPlume(points,state,t,3,1688,1,scene,false)
  assert.ok(u.cap.value>200&&u.cap.value<=320)
  assert.ok(g.drawRange.count<=52&&g.drawRange.count===t.smoke)
  // Low quality at 720p degrades pool to <=32 and cap to <=80 in a single draw range.
  syncPlume(points,state,t,3,720,0,scene,false)
  assert.ok(u.cap.value<=80&&u.detail.value===0)
  sampleTrails(t,{driving:true,kind:'car',x:0,z:100,yaw:0,speed:12,vx:0,vz:12,
    skidIntensity:1,drifting:true,condition:100},3.05,0)
  assert.ok(t.smoke<=32)
})
