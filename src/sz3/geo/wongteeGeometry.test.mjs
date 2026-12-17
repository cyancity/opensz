import test from 'node:test'
import assert from 'node:assert/strict'
import { DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { CX0, CZ0, HX, HZ, streetTerrain } from '../../maps/streetGrid.js'
import { routeAround, routeClear, solidAt, sweepAt } from '../collision/world.js'
import { PLAZA_BRIDGES, PLAZA_V } from './centralPlazaLayout.js'
import { packPlazaAttributes } from './mallMesh.js'
import { wongteeGeometry, tree } from './wongteeGeometry.js'
import { fourSeasonsGeometry } from './fourSeasonsGeometry.js'
import { streetGround } from './wongteeGround.js'
import { hotelColumns, hotelMonument, mallGround, mallPath } from './wongteeLayout.js'
import { courts, bridgeSpan, COURT_LEVEL, southArc } from './wongteeSurvey.js'

const mall=wongteeGeometry(),hotel=fourSeasonsGeometry({},tree)
const radius=.071
const close=(a,b,eps=1e-4)=>assert.ok(Math.abs(a-b)<eps,`${a} vs ${b}`)
const mat=new MeshBasicMaterial({side:DoubleSide})
const meshes=Object.values(mall).map(g=>new Mesh(g,mat))
const cast=(x,y,z,distance,group=meshes)=>new Raycaster(new Vector3(x,y,z),
  new Vector3(0,-1,0),0,distance).intersectObjects(group,false)
const area=ring=>Math.abs(ring.reduce((sum,[x,z],i)=>{
  const [a,b]=ring[(i+1)%ring.length]
  return sum+x*b-z*a
},0))*.5
const units=p=>p.map(n=>n/5)

test('the city ground and mall paving open over both courts and preserve their UV scales',()=>{
  const g=streetGround(CX0,CZ0,HX,HZ)
  const {position:p,uv,normal}=g.attributes
  for(let i=0;i<p.count;i++){
    close(uv.getX(i),.5+p.getX(i)/(2*HX),1e-6)
    close(uv.getY(i),.5+p.getY(i)/(2*HZ),1e-6)
    close(normal.getZ(i),1)
  }
  let a=0
  for(let i=0;i<g.index.count;i+=3){
    a+=area([0,1,2].map(k=>{
      const j=g.index.getX(i+k)
      return [p.getX(j),p.getY(j)]
    }))
  }
  close(a,4*HX*HZ-courts.reduce((s,c)=>s+area(c.wall)/25,0),.003)
  const pavement=mall.ground.attributes
  for(let i=0;i<pavement.position.count;i++){
    close(pavement.uv.getX(i),pavement.position.getX(i)/4)
    close(pavement.uv.getY(i),-pavement.position.getZ(i)/4)
    close(pavement.normal.getY(i),1)
  }
  const city=new Mesh(g,mat)
  city.rotation.x=-Math.PI/2
  city.position.set(CX0,-.02,CZ0)
  city.updateMatrixWorld()
  const outer=new Mesh(streetGround(CX0,CZ0,HX+350,HZ+350),mat)
  outer.rotation.x=-Math.PI/2
  outer.position.set(CX0,-.05,CZ0)
  outer.updateMatrixWorld()
  for(const [x,z] of [[-104,-326],[90,-300]]){
    assert.equal(cast(x/5,1,z/5,3,[city,outer]).length,0)
    close(cast(x,5,z,11,[new Mesh(mall.ground,mat)])[0].point.y,COURT_LEVEL)
  }
  close(cast(CX0+HX+5,1,CZ0,3,[outer])[0].point.y,-.05)
  outer.geometry.dispose()
  close(cast(-5/5,1,-229/5,3,[city])[0].point.y,-.02)
  close(cast(-5,2,-229,3,[new Mesh(mall.ground,mat)])[0].point.y,mallGround)
  g.dispose()
})

test('the diagonal east bridge is cut on both ends. Deck, lip and side rails match collision',()=>{
  const east=courts.find(c=>c.side===1)
  const left=bridgeSpan(east,-2.8),right=bridgeSpan(east,2.8)
  assert.ok(left.every((v,i)=>v-right[i]>4.7))
  for(const c of courts){
    assert.ok(-c.facade.v*c.side>.999)
    for(const d of [-2.08,0,2.08]){
      const [lo,hi]=bridgeSpan(c,d)
      const at=u=>{
        const [x,,z]=c.axis.at(u,0,d)
        return [x/5,z/5]
      }
      const lane=[...at(lo-.2),...at(hi-1.7),radius]
      assert.equal(sweepAt(...lane),1)
      assert.ok(routeClear(...lane))
      for(const u of [lo-.08,lo+.08,(lo+hi)/2,hi-1.2]){
        const [x,,z]=c.axis.at(u,0,d)
        const y=cast(x,1,z,1)[0].point.y
        assert.ok(y>=mallGround-.001&&y<=mallGround+.025)
        assert.ok(streetTerrain(x/5,z/5))
      }
    }
    for(const rail of c.guards){
      const [x,,z]=rail.at(rail.length*.5,0,0)
      assert.ok(solidAt(x/5,z/5,.001))
      assert.ok(cast(x,2,z,.55).length>0)
    }
  }
})

test('ordinary jumps, planter jumps and maximum road knockback cannot enter an unsupported lower level',()=>{
  const jump=1.27**2/(2*2.72),thrown=1.62**2/(2*2.72)
  for(const p of [[-104,-326],[90,-300],[-109,-313],[-105,-264]]){
    for(const y of [0,jump,.149+jump,thrown])assert.ok(solidAt(...units(p),radius,y))
  }
  for(const {p:[a,b]} of courts[0].stairs){
    const lerp=t=>a.map((v,i)=>v+t*(b[i]-v))
    const heights=[.08,.5,.92].map(t=>{
      const [x,z]=lerp(t)
      return cast(x,1,z,7)[0].point.y
    })
    assert.ok(heights[0]>heights[1]&&heights[1]>heights[2])
  }
})

test('none of the six V gallery entrances has a parapet across its walking strip',()=>{
  const links=PLAZA_BRIDGES.filter(b=>b.leg!==2)
  assert.equal(links.length,6)
  for(const b of links){
    for(const d of (b.split?[-3.2,3.2]:[-.52,.52])){
      const [x,,z]=b.at(b.split?b.length:0,0,d)
      for(const i of [-.44,-.17,0,.15,.36]){
        assert.equal(cast(x+i*b.u,PLAZA_V+2.1,z+i*b.v,2.065).length,0,b.name)
      }
    }
  }
})

test('south entrance, both side gates, corner sidewalks and flower shop remain reachable',()=>{
  for(const path of [
    [[-5,-224.5],[-6,-247.3]],
    [[-124.9,-227.1],[-119,-227.2],[-5.7,-229.7],[109.8,-231.5],[118,-231.7]],
    [[-124.9,-227.1],[-125.8,-312.6],[-128.3,-334.5],[-129.3,-416.2]],
    [[112.9,-419.8],[114.8,-416.4],[115.7,-373.8],[116.3,-334],[118,-231.7]],
    [[-150.6,-227.1],[-153.7,-415.9]],
    [[-128.3,-334.5],[-118.9,-334.5],[-87.65,-334.9]],
    [[115.7,-373.8],[99,-360.1],[73.8,-337.82]],
    [[-204,-226],[-204.04,-235.7]],
  ]){
    for(let i=1;i<path.length;i++){
      const args=[...units(path[i-1]),...units(path[i]),radius]
      assert.equal(sweepAt(...args),1,JSON.stringify(path))
      assert.ok(routeClear(...args))
    }
  }
  let start=units([-5,-224.5])
  const end=units([-28,-236.15])
  const route=routeAround(...start,...end,radius)
  assert.deepEqual(route.at(-1),end)
  for(const p of route){
    assert.ok(routeClear(...start,...p,radius))
    start=p
  }
  for(const [x,z] of mallPath.slice(7,17)){
    const a=southArc.findIndex(([xx])=>xx>=x-1e-6)
    const [x1,z1]=southArc[a]
    const [x0,z0]=southArc[Math.max(0,a-1)]
    close(x0===x1?z0:z0+(x-x0)*(z1-z0)/(x1-x0),z,1.05)
  }
})

test('hotel southwest canopy leaves headroom, its supports, door and stone sign are solid',()=>{
  for(const [x,z] of [...hotelColumns,[hotelMonument.x,hotelMonument.z],[-204.04,-237.94]]){
    assert.ok(solidAt(x/5,z/5,radius))
  }
  for(const y of [0,.37,1.03,1.27])assert.equal(solidAt(-204/5,-235/5,radius,y),false)
  assert.equal(solidAt(-204/5,-235/5,radius,1.14),true)
  const parts=Object.values(hotel).map(g=>new Mesh(g,mat))
  const roof=cast(-204,8,-235,8,parts)[0].point.y
  assert.ok(roof>5.55&&roof<6.5)
})

test('static geometry packs only safe normalized attributes and keeps textured UVs lossless',()=>{
  const size=g=>Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,g.index.array.byteLength)
  let before=0,after=0
  for(const parts of [mall,hotel])for(const [bucket,reference] of Object.entries(parts)){
    const g=reference.clone()
    const {position,normal,color,uv}=g.attributes
    const index=g.index
    assert.ok(position.array.every(Number.isFinite))
    assert.ok(index.array.every(i=>i<position.count))
    before+=size(g)
    packPlazaAttributes(g,bucket)
    after+=size(g)
    assert.equal(g.attributes.position,position)
    assert.equal(g.index,index)
    if(bucket==='ground'||bucket==='faces')assert.equal(g.attributes.uv,uv)
    assert.ok(g.attributes.normal.normalized&&g.attributes.color.normalized)
    const n=new Vector3(),v=new Vector3()
    let angle=0,difference=0
    for(let i=0;i<position.count;i++){
      n.fromBufferAttribute(normal,i)
      v.fromBufferAttribute(g.attributes.normal,i)
      assert.ok(v.lengthSq()>.9999&&v.lengthSq()<1.0001)
      angle=Math.max(angle,n.angleTo(v))
      for(let k=0;k<3;k++)difference=Math.max(difference,
        Math.abs(color.getComponent(i,k)-g.attributes.color.getComponent(i,k)))
    }
    assert.ok(angle*180/Math.PI<.0016)
    assert.ok(difference<.0000077)
    g.dispose()
  }
  assert.ok(after<before*.65)
  const hdr=mall.lighting.clone()
  const colors=new Float32BufferAttribute([1.001,1,1],3)
  hdr.setAttribute('color',colors)
  packPlazaAttributes(hdr,'lighting')
  assert.equal(hdr.attributes.color,colors)
  hdr.dispose()
})
