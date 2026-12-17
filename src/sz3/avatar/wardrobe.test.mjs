import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import * as T from 'three'
import { makeAvatar } from './character.js'
import { defaultAppearance, hairCuts, normalizeAppearance, skinTones, eyeHeight } from './appearance.js'
import { categories, outfits, outfitById } from './lookbook.js'
import { makeCrowd, walkerStyle } from './crowd.js'

test('each wardrobe category offers three complete looks per gender',()=>{
  assert.ok(outfits.length>=30)
  assert.equal(new Set(outfits.map(o=>o.id)).size,outfits.length)
  assert.equal(new Set(outfits.map(o=>o.name)).size,outfits.length)
  for(const gender of ['female','male']){
    const choices=outfits.filter(o=>o.gender===gender)
    assert.ok(choices.length>=15)
    for(const category of categories)assert.ok(choices.filter(o=>o.category===category).length>=3)
    assert.ok(new Set(choices.map(o=>o.cut)).size>=12)
  }
  for(const [i,o] of outfits.entries()){
    assert.equal(o.card,i)
    assert.equal(outfitById(o.id),o)
    assert.ok(o.name&&o.caption&&o.cut&&o.bottom&&o.shoe)
    for(const c of [o.top,o.pants,o.accent,o.lining])assert.match(c,/^#[a-f0-9]{6}$/)
    const p=normalizeAppearance({look:o.id})
    for(const key of ['gender','height','build','hair','pants','glasses'])assert.equal(p[key],o[key])
    assert.equal(p.bag,o.carry!=='none')
    assert.ok(skinTones.includes(p.skin)&&hairCuts.some(([id])=>id===p.hair))
    assert.deepEqual(normalizeAppearance(JSON.parse(JSON.stringify(p))),p)
    assert.equal(eyeHeight(p),eyeHeight({height:o.height}))
  }
})

test('legacy appearance, shop dyes and custom edits survive normalisation',()=>{
  const prior={gender:'female',height:161,build:'slim',skin:'#edbd99',hair:'bob',
    hairColor:'#886655',pants:'#726331',bag:false,glasses:true}
  assert.deepEqual(normalizeAppearance(prior),{...defaultAppearance,...prior})
  assert.deepEqual(normalizeAppearance({look:'__proto__'}),defaultAppearance)
  assert.equal(normalizeAppearance({look:'unknown',hair:'unknown'}).hair,'part')
  const edited={...normalizeAppearance({look:'library'}),...prior,details:false}
  assert.deepEqual(normalizeAppearance(edited),edited)
  const actor=makeAvatar(edited,'#d94f3d')
  const normal=makeAvatar(edited)
  assert.deepEqual(actor.mesh.geometry.attributes.position.array,normal.mesh.geometry.attributes.position.array)
  assert.notDeepEqual(actor.mesh.geometry.attributes.color.array,normal.mesh.geometry.attributes.color.array)
  actor.dispose()
  normal.dispose()
})

test('thirty distinct surfaces, each animated as one indexed skinned mesh',()=>{
  const models=new Set()
  for(const look of outfits){
    const actor=makeAvatar({look:look.id})
    try{
      const {geometry:g,skeleton}=actor.mesh
      assert.equal(g.groups.length,0)
      assert.ok(g.index.count/3<65000,look.id)
      assert.equal(actor.mesh.name,look.name)
      for(const attr of Object.values(g.attributes)){
        assert.equal(attr.count,g.attributes.position.count)
        assert.ok(attr.array.every(Number.isFinite),look.id)
      }
      assert.ok(g.attributes.skinIndex.array.every(i=>i<skeleton.bones.length),look.id)
      assert.ok(g.index.array.every(i=>i<g.attributes.position.count),look.id)
      // Position-only hash deliberately excludes every dye, UV and material.
      const vertexBytes=g.attributes.position.array
      models.add(createHash('sha256').update(vertexBytes).digest('hex'))
      const v=new T.Vector3()
      for(const air of [false,true]){
        actor.pose(1/30,5.2,true,{air})
        actor.mesh.updateMatrixWorld(true)
        for(let i=0;i<g.attributes.position.count;i+=83){
          v.fromBufferAttribute(g.attributes.position,i)
          actor.mesh.applyBoneTransform(i,v)
          assert.ok(Number.isFinite(v.lengthSq()),look.id)
        }
      }
    }finally{actor.dispose()}
  }
  assert.equal(models.size,outfits.length)
})

test('all street styles reuse six instanced LOD meshes and a single ground batch',()=>{
  const crowd=makeCrowd(30)
  try{
    const walkers=outfits.map((look,i)=>{
      const style=walkerStyle(look.gender==='female'?0:1,()=>(i%15+.5)/15)
      assert.equal(style.look,look.id)
      return {x:0,y:.075,z:-1-i*.13,yaw:0,speed:.3,style,placed:true}
    })
    const camera=new T.PerspectiveCamera(64,1,.01,400)
    camera.position.set(0,.35,0)
    for(const traffic of [0,3]){
      crowd.update(walkers,30,camera,{traffic,distance:3,effects:3},.5)
      assert.equal(crowd.group.children.length,7)
      const meshes=crowd.group.children.slice(0,6)
      assert.equal(meshes.reduce((n,m)=>n+m.count,0),30)
      for(const mesh of meshes){
        const attrs=mesh.geometry.attributes
        assert.ok(Object.keys(attrs).length+4<=16)
        for(const key of ['iShirt','iPants','iHair','iGait']){
          assert.equal(attrs[key].itemSize,4)
          assert.ok(attrs[key].array.every(Number.isFinite))
        }
      }
    }
  }finally{crowd.dispose()}
})
