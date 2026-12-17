// Offline acceptance checks for the street hall. The non-street roof insert
// has separate coverage in landmarkHeights.test.mjs. No WebGL context, live
// player state, external tiles or network requests are needed here.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Box3, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import osm from '../../sz/futian-osm.json' with { type:'json' }
import { CollisionGrid } from '../collision/grid.js'
import {
  EXPO, EXPO_APPROACH, EXPO_DOOR, EXPO_FLIGHTS, EXPO_FLOOR, EXPO_HALF, EXPO_NORTH,
  EXPO_PLAN, EXPO_RAILS, addExpoColliders,
} from './expoLayout.js'
import {
  EXPO_LINKS, EXPO_SIDE_STEPS, PLAZA_BRIDGES, addCentralPlazaColliders, expoGround,
  plazaBridgeSupport, stairSegments,
} from './centralPlazaLayout.js'

const data=await readFile(new URL('./expo-street.glb',import.meta.url))
const {scene}=await new GLTFLoader().parseAsync(
  data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
scene.updateMatrixWorld()
const grid=new CollisionGrid()
addExpoColliders(grid)
addCentralPlazaColliders(grid)
const near=(a,b,epsilon=1e-5)=>assert.ok(Math.abs(a-b)<=epsilon,a+' versus '+b)
const solid=(x,z,y=0)=>grid.at(x/5,z/5,0.071,y/5)
const floorM=(x,z)=>expoGround(x/5,z/5)*5
function firstBelow(x,z,from=65) {
  const hit=new Raycaster(new Vector3(x,from,z),new Vector3(0,-1,0)).intersectObject(scene,true)[0]
  return hit?.point.y ?? -Infinity
}

test('SZCEC north door and the five recesses agree in the loaded GLB and collision outline',()=>{
  assert.equal(EXPO.p.length,36)
  assert.equal(EXPO.h,35)
  near(new Box3().setFromObject(scene).max.y,60)
  const [x,,z]=EXPO_NORTH.at(EXPO_DOOR,0,0)
  near(x,-1.3,0.11)
  near(z,-56.5,0.11)
  // North central forecourt, then the two smaller recesses on each side.
  for(const [u,v] of [[0,-126],[44,-89],[-138,-130],[132,-138],[-136,143],[139,138]]) {
    assert.equal(solid(u,v),false)
    assert.ok(firstBelow(u,v)<0.5,'unexpected roof over '+[u,v])
  }
  for(const [u,v] of [[0,0],[65,-103],[-88,-120],[181,-125],[-155,134],[96,128]]) {
    assert.equal(solid(u,v),true)
    assert.ok(firstBelow(u,v)>25,'missing hall roof at '+[u,v])
  }
  assert.equal(solid(-1.3,-58,7.5),false)
  assert.equal(solid(-1.3,-56.6,7.5),true)
  assert.equal(solid(-1.3,-56.6,0),true)
})

test('three measured stair runs rise continuously to the published 7.5 m platform',()=>{
  // OSM 692087637..642, including the landings. Individual heights between
  // the two ends are interpolation, not survey elevations.
  for(const [x,z,h] of [
    [-1.9,-115.4,0],[-1.8,-108.2,2.5],[-1.7,-94.5,2.5],
    [-1.6,-86.4,5],[-1.5,-72.4,5],[-1.4,-64.2,7.5],[-1.3,-58.2,7.5],
  ]) near(floorM(x,z),h,0.002)
  for(const [x,z] of [[-2.6,-180],[0,-130],[41,-87],[-34,-88],[0,0]]) {
    assert.equal(floorM(x,z),0)
  }
  let height=0
  for(let i=0;i<575;i++) {
    const [x,,z]=EXPO_APPROACH.at(i/10,0,0)
    const next=floorM(x,z)
    assert.ok(next>=height-1e-6 && next-height<0.04)
    assert.equal(solid(x,z,next),false,'blocked along central approach '+[x,z])
    height=next
  }
  near(height,7.5)
  assert.equal(EXPO_FLIGHTS.length,3)
  for(const {start,end,landing,low,high,steps} of EXPO_FLIGHTS) {
    const [u,,v]=EXPO_APPROACH.at((end+landing)/2,0,0)
    near(firstBelow(u,v,20),EXPO_FLOOR+high,0.02)
    for(const offset of [-18,0,18]) {
      const [x,,z]=EXPO_APPROACH.at((start+end)/2,0,offset)
      assert.equal(solid(x,z,floorM(x,z)),false)
      near(firstBelow(x,z,20),EXPO_FLOOR+floorM(x,z),(high-low)/steps+0.02)
    }
    for(const offset of [...EXPO_RAILS,-EXPO_HALF-1,EXPO_HALF+1]) {
      const [x,,z]=EXPO_APPROACH.at((start+end)/2,0,offset)
      assert.equal(solid(x,z,low),true)
    }
  }
})

test('the two glazed LED faces measure 12 by 8.4 metres on the north elevation',()=>{
  const glass=scene.getObjectByName('RidgeGlass')
  const pos=glass.geometry.attributes.position
  const faces=[[],[]]
  for(let i=0;i<pos.count;i++) {
    const x=pos.getX(i)-EXPO_NORTH.a[0],z=pos.getZ(i)-EXPO_NORTH.a[1]
    const d=z*EXPO_NORTH.u-x*EXPO_NORTH.v
    const u=x*EXPO_NORTH.u+z*EXPO_NORTH.v-EXPO_DOOR
    if(Math.abs(d-1.86)>0.01 || Math.abs(Math.abs(u)-21.2)>6.01) continue
    faces[Number(u>0)].push([u,pos.getY(i)])
  }
  for (const points of faces) {
    assert.ok(points.length>=4)
    for (const [i,size] of [[0,12],[1,8.4]]) {
      const values=points.map(p=>p[i])
      near(Math.max(...values)-Math.min(...values),size,0.01)
    }
  }
})

test('the forecourt stops short of Fuhua 3rd Road and both lawns follow every flight',()=>{
  function level(x,z) {
    const [u,,v]=EXPO_APPROACH.at(x,0,z)
    return firstBelow(u,v,20)-EXPO_FLOOR
  }
  for(const offset of [-30,0,30]) {
    near(level(-64.45,offset),0,0.03)
    assert.equal(level(-65,offset),-Infinity)
    assert.equal(level(-85,offset),-Infinity)
  }
  for(const {start,end,landing,low,high} of EXPO_FLIGHTS) {
    for(const z of [-26,26]) {
      // A tall box used to hide the gardens from the foot of the stairs.
      for(const k of [0.12,0.45,0.9]) {
        near(level(start+(end-start)*k,z),low+(high-low)*k+0.5,0.025)
      }
      near(level((end+landing)/2,z),high+0.5,0.025)
      near(level(landing-0.53,z),high+0.34,0.015)
    }
  }
})

test('the canopy, planting and steelwork preserve eye-level views of both screens',()=>{
  for(const station of [-61,-4,15]) for(const d of [-1,1]) {
    const start=EXPO_APPROACH.at(station,0,0)
    start[1]=EXPO_FLOOR+1.65+floorM(start[0],start[2])
    const eye=new Vector3(...start)
    const centre=new Vector3(...EXPO_NORTH.at(EXPO_DOOR+d*21.2,19.32,1.86))
    const dir=centre.clone().sub(eye).normalize()
    const first=new Raycaster(eye,dir).intersectObject(scene,true)[0]
    assert.equal(first?.object.name,'RidgeGlass')
    near(first.point.distanceTo(centre),0,0.002)
  }
})

test('the mapped water polygons under the photographed lawns and paving stay below solid surfaces',()=>{
  const water=osm.water.filter(({p})=>p.every(([x,z])=>Math.abs(x)<45&&z>-135&&z<-55))
  assert.equal(water.length,2)
  // Four edges and interior stations cover each trapezoid, including the
  // narrow outer strip between the raised planting wall and the gallery.
  for(const {p} of water) for(const i of [0,0.5,1]) for(const j of [0,0.5,0.8,1]) {
    const [x,z]=[0,1].map(k=>(1-i)*(p[0][k]*(1-j)+p[1][k]*j)+i*(p[3][k]*(1-j)+p[2][k]*j))
    assert.ok(firstBelow(x,z,20)>0.32,'uncovered area at '+[x,z])
  }
})

test('transverse roof lights align across the two wings and both service notches',()=>{
  for(const x of [-221,-136,-84,85,136,220]) {
    for(const [z,name] of [[-108,'RidgeGlass'],[-99,'RidgeShell']]) {
      const from=new Vector3(...EXPO_PLAN.at(x,70,z))
      const first=new Raycaster(from,new Vector3(0,-1,0)).intersectObject(scene,true)[0]
      assert.equal(first?.object.name,name,'wrong roof surface at '+[x,z])
    }
  }
})

test('the street meshes take the scene environment and provide opaque depth and usable normals for AO',()=>{
  let draws=0,triangles=0
  for(const name of ['RidgeShell','RidgeGlass','RidgeLamps']) assert.ok(scene.getObjectByName(name)?.isMesh)
  const shell=scene.getObjectByName('RidgeShell').material
  const glass=scene.getObjectByName('RidgeGlass').material
  assert.ok(glass.roughness<shell.roughness)
  const a=new Vector3(),b=new Vector3(),c=new Vector3()
  scene.traverse(mesh=>{
    if(!mesh.isMesh) return
    const mat=mesh.material, g=mesh.geometry
    draws++
    triangles+=g.index.count/3
    assert.ok(mat.isMeshStandardMaterial && mat.toneMapped && mat.vertexColors)
    assert.ok(mat.depthTest && mat.depthWrite && !mat.transparent)
    assert.equal(mat.envMap,null,'a local probe would override the shared environment')
    for(const n of [mat.roughness,mat.metalness]) assert.ok(n>=0 && n<=1)
    const {position:p,normal:n,color}=g.attributes
    assert.equal(n.count,p.count)
    assert.equal(color.count,p.count)
    assert.ok(color.normalized && color.itemSize===4 && color.array instanceof Uint8Array)
    assert.ok(color.array.every((v,i)=>i%4!==3||v===255),'vertex alpha should stay opaque')
    assert.ok(p.array.every(Number.isFinite))
    assert.ok(color.array.every(value=>value>=0&&Number.isFinite(value)))
    if(mat.aoMap) {
      const channel=mat.aoMap.channel
      assert.ok(g.attributes[channel?'uv'+channel:'uv'],'AO map needs a matching UV set')
    }
    for(let j=0;j<n.count;j++) near(a.fromBufferAttribute(n,j).length(),1,0.0001)
    const index=g.index.array
    assert.equal(index.length%3,0)
    for(let j=0;j<index.length;j+=3) {
      a.fromBufferAttribute(p,index[j])
      b.fromBufferAttribute(p,index[j+1]).sub(a)
      c.fromBufferAttribute(p,index[j+2]).sub(a)
      b.cross(c)
      assert.ok(b.lengthSq()>1e-12,'degenerate face in '+mesh.name)
      assert.ok(b.dot(a.fromBufferAttribute(n,index[j]))>0,'inverted normal in '+mesh.name)
    }
  })
  assert.equal(draws,3)
  assert.ok(triangles<=25000)
  assert.ok(data.byteLength<=1566332,'keep the street asset within the previous byte budget')
})


test('the mapped south links meet both side stairs and close at the recessed wall',()=>{
  const expected=[
    [241493911,269978212,[-55.6,-241.1],[-55.2,-178.4],[-52.2,-57.4],[-86.4,-178]],
    [241493912,269978204,[45.7,-241.8],[46.9,-179.9],[47.1,-58.9],[79.5,-180.5]],
  ]
  assert.equal(EXPO_LINKS.length,expected.length)
  for (const [way,stair,a,b,c,exit] of expected) {
    const [first,second]=PLAZA_BRIDGES.filter(link=>link.ways[0]===way)
    const side=EXPO_SIDE_STEPS.find(link=>link.way===stair)
    assert.deepEqual([first.a,first.b,second.a,second.b,side.a,side.b],[a,b,b,c,b,exit])
    near(first.clear,3)
    near(second.clear,3)
    near(first.deckAt(first.length),second.deck)
    near(side.height,second.deck)
    near(second.deckAt(second.length),7.5)
    near(stairSegments(side).at(-1).low,0)
    const u=(c[0]-EXPO_NORTH.a[0])/EXPO_NORTH.u
    const gap=EXPO_NORTH.at(u,0,0)[2]-c[1]
    assert.ok(gap>0 && second.lip*second.v>=gap,'open threshold at '+way)
    for(const segment of [first,second]) {
      const t=segment.length/2
      const [x,,z]=segment.at(t,0,0)
      const h=segment.deckAt(t)
      assert.equal(solid(x,z,0),false)
      assert.equal(solid(x,z,5),false)
      assert.equal(solid(x,z,h-0.5),true)
      assert.equal(plazaBridgeSupport(x/5,z/5,0.071,0.3),0)
      near(plazaBridgeSupport(x/5,z/5,0.071,h/5+0.001),h/5)
    }
  }
})
