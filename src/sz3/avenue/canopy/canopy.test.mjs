import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createCanopy } from './canopy.js'
import { banyanGeometry } from './banyan.js'
import { avenueTrees } from '../../collision/avenueLayout.js'
import { streetFurniture } from '../../collision/streetLayout.js'
import { Y, SPAWN_POINT } from '../../streetData.js'
import { clusters } from '../streetKit.js'

const triangles = g => (g.index ?? g.attributes.position).count/3
const camera = () => {
  const c = new T.PerspectiveCamera(72,16/9,.01,450)
  c.position.y = 1.2
  return c
}
const streetTree = (z,x=0) => ({ x,z,s:1,ry:0,tint:.5 })
const instances = group => group.children.flatMap(mesh =>
  Array.from({length:mesh.count},(_,i)=>{
    const m = new T.Matrix4()
    mesh.getMatrixAt(i,m)
    return { x:m.elements[12], y:m.elements[13], z:m.elements[14], m, level:mesh.name }
  }))
const approx = (a,b) => assert.ok(Math.abs(a-b)<1e-5,`${a} vs ${b}`)

test('indexed opaque crowns fit their sockets, triangle budgets and normals', t=>{
  const oldStreet = new T.IcosahedronGeometry(.72,0)
  const oldAvenue = clusters()
  assert.deepEqual([triangles(oldStreet),triangles(oldAvenue)],[20,140])
  oldAvenue.computeBoundingBox()
  t.diagnostic('original avenue bounds '+JSON.stringify(oldAvenue.boundingBox))
  oldStreet.dispose()
  oldAvenue.dispose()
  for (const [level,max] of [['far',20],['middle',140],['near',1700]]) {
    const g = banyanGeometry(level)
    const {position,normal,color} = g.attributes
    assert.ok(triangles(g)<=max)
    assert.equal(position.count,normal.count)
    assert.equal(position.count,color.count)
    assert.equal(color.normalized,true)
    assert.ok(new Set(color.array).size>12)
    const a=new T.Vector3(), b=a.clone(), c=a.clone()
    for (let i=0; i<position.count; i++) {
      approx(a.fromBufferAttribute(normal,i).length(),1)
      a.fromBufferAttribute(position,i)
      assert.ok(Math.hypot(a.x,a.z)<.88 && a.y>-.51 && a.y<.59)
    }
    for (let i=0; i<g.index.count; i+=3) {
      a.fromBufferAttribute(position,g.index.getX(i))
      b.fromBufferAttribute(position,g.index.getX(i+1))
      c.fromBufferAttribute(position,g.index.getX(i+2))
      assert.ok(b.sub(a).cross(c.sub(a)).lengthSq()>1e-15)
    }
    g.computeBoundingBox()
    assert.ok(g.boundingBox.min.y<-.35 && g.boundingBox.max.y>.48)
    const bytes = [g.index,...Object.values(g.attributes)].reduce((n,a)=>n+a.array.byteLength,0)
    t.diagnostic([level,triangles(g),position.count,bytes,JSON.stringify(g.boundingBox)].join(' '))
    g.dispose()
  }
})

test('both layout conventions retain translation, yaw and vertical scale, excluding palms',()=>{
  const tree = Object.freeze({ ...streetTree(-3,1), ry:1.3, s:1.2 })
  const avenue = Object.freeze({ x:2,z:-4,k:.84,yaw:.23,palm:false,color:'#4c8b40' })
  const scene=createCanopy({street:[tree],pavingY:Y.paving,avenue:[avenue,{palm:true,x:0,z:0}]})
  const c=camera()
  for (const [z,level] of [[0,'near'],[15,'middle'],[50,'far']]) {
    c.position.z=z
    scene.update(c,{tier:3})
    const list=instances(scene.group)
    assert.equal(list.length,2)
    for (const [i,item] of list.entries()) {
      const data = i ? avenue : tree
      assert.equal(item.level,'Banyan/'+level)
      approx(item.x,data.x)
      approx(item.z,data.z)
      approx(item.y,i ? 1.61 : Y.paving+1.12*tree.s)
      approx(item.m.elements[5],i ? 1.38*avenue.k : tree.s)
      approx(Math.atan2(-item.m.elements[2],item.m.elements[0]),i ? avenue.yaw : tree.ry)
    }
  }
  scene.dispose()
})

test('one instance per visible tree, capped detail, idle uploads and deterministic variation',t=>{
  const street=Array.from({length:145},(_,i)=>streetTree(-2-i*.02))
  const scene=createCanopy({street,pavingY:Y.paving})
  const c=camera()
  for (const [tier,counts] of [[3,[33,96,16]],[2,[89,48,8]],[1,[145,0,0]],[0,[145,0,0]]]) {
    scene.update(c,{tier})
    const list=instances(scene.group)
    assert.equal(new Set(list.map(t=>t.z)).size,street.length)
    assert.ok(new Set(list.map(t=>t.m.elements[0])).size>120)
    assert.deepEqual(['far','middle','near'].map(k=>scene.group.getObjectByName('Banyan/'+k)?.count??0),counts)
    const total=scene.group.children.reduce((n,m)=>n+triangles(m.geometry)*m.count,0)
    const overhead=total-street.length*20
    assert.ok(overhead<=[0,0,18720,37440][tier])
    t.diagnostic(`tier ${tier} extra triangles at detail cap: ${overhead}`)
    for (const mesh of scene.group.children) {
      assert.equal(mesh.material.transparent,false)
      assert.equal(mesh.material.map,null)
      assert.ok(mesh.count<=mesh.instanceMatrix.count)
      const version=mesh.instanceMatrix.version
      scene.update(c,{tier})
      assert.equal(mesh.instanceMatrix.version,version)
    }
  }
  scene.dispose()
})

test('near and middle boundaries have hysteresis and reuse only the CPU geometry',()=>{
  const scene=createCanopy({street:[streetTree(-9.8)],pavingY:Y.paving})
  const c=camera()
  function expect(z,level) {
    c.position.z=z
    c.rotation.y+=.1 // refresh selection even on a short move
    scene.update(c,{tier:3})
    assert.equal(scene.group.children.length,1)
    const mesh=scene.group.children[0]
    assert.equal(mesh.name,'Banyan/'+level)
    return mesh
  }
  const first=expect(0,'near')
  expect(.7,'near')
  expect(1.3,'middle')
  expect(.7,'middle')
  const next=expect(0,'near')
  assert.notEqual(first,next)
  assert.equal(first.geometry,next.geometry)
  expect(23,'middle')
  expect(25,'middle')
  expect(26,'far')
  expect(25,'far')
  scene.dispose()
})

test('range, rotation, height, tier and teardown release inactive buffers and materials',()=>{
  const scene=createCanopy({street:[-3,-19,-89,70].map(z=>streetTree(z)),pavingY:Y.paving})
  const c=camera()
  assert.equal(scene.group.children.length,0)
  scene.update(c,{tier:3})
  assert.equal(scene.group.children.length,3)
  const released=[]
  for (const mesh of scene.group.children) {
    for (const res of [mesh,mesh.geometry,mesh.material]) res.addEventListener('dispose',()=>released.push(res))
  }
  c.position.y=70
  scene.update(c,{tier:3})
  assert.equal(released.length,6)
  c.position.y=1.2
  scene.update(c,{tier:0})
  assert.deepEqual(instances(scene.group).map(i=>i.z),[-3,-19])
  c.rotation.y=Math.PI
  scene.update(c,{tier:1})
  assert.deepEqual(instances(scene.group).map(i=>i.z),[-3,-19,70])
  c.position.x=500
  scene.update(c,{tier:3})
  assert.equal(released.length,9)
  assert.equal(scene.group.children.length,0)
  c.position.x=0
  scene.update(c,{tier:3})
  scene.dispose()
  scene.dispose()
  assert.equal(scene.group.children.length,0)
  scene.update(c,{tier:3})
  assert.ok(scene.group.children.length)
  scene.dispose()
})

test('eastbound spawn sample, combined canopy main pass, no trunks or palms',t=>{
  const street=streetFurniture().trees
  const avenue=[...avenueTrees(-1),...avenueTrees(1)]
  const scene=createCanopy({street,avenue,pavingY:Y.paving})
  const c=camera()
  c.position.set(SPAWN_POINT.x,.65,SPAWN_POINT.z)
  c.rotation.y=-Math.PI/2
  for (const tier of [0,1,2,3]) {
    scene.update(c,{tier})
    const list=instances(scene.group)
    const ave=list.filter(i=>Math.abs(i.y-1.61)<1e-5).length
    const other=list.length-ave
    // Independent count with the original trunk filter facing east.
    const cone=Math.cos(Math.atan(Math.tan(Math.PI/5)*16/9)+.25)
    function inView(p) {
      const dx=p.x-c.position.x, dz=p.z-c.position.z, r=Math.hypot(dx,dz)
      return r<=[54,85,133,212][tier] && (r<=25 || dx>=r*cone-12)
    }
    assert.equal(ave,avenue.filter(p=>!p.palm && inView(p)).length)
    assert.equal(other,street.filter(inView).length)
    const original=ave*140+other*20
    const draws=scene.group.children
    const current=draws.reduce((n,m)=>n+triangles(m.geometry)*m.count,0)
    t.diagnostic(`tier ${tier} street ${other} avenue ${ave} tris ${original} -> ${current} | `+
      draws.map(m=>m.name+' '+m.count).join(', '))
    assert.ok(other>0 && ave>0)
    if (tier<2) assert.ok(current<=original && draws.length===1)
    else assert.ok(draws.length<=3)
  }
  scene.dispose()
})
