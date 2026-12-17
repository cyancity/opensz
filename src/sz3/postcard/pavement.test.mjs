import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Triangle,Vector3} from 'three'
import {streetGeometry} from '../geo/CoreStreets/geometry.js'
import {dropLanes,SERVICE,WALK} from '../geo/CoreStreets/layout.js'
import {AXES,EDGE,WALK_Y,roadZ,turnAt} from '../avenue/axis.js'
import {spots,spotFor,approach} from './places.js'
import {nearPickupLane,streetFrame} from './street.js'

// Independent of pedestrianGround and nearPickupLane. Project the rendered
// asphalt triangles onto XZ, scaling each camera zone to a unit disk. A
// uniform extra factor of margin/min(rx,rz) guarantees at least that much
// clearance in *every* direction, even along the flatter side of the ellipse.
function touches(road,[x,z,rx,rz],margin){
  const scale=1+margin/Math.min(rx*5,rz*5)
  const origin=new Vector3(),closest=new Vector3(),tri=new Triangle()
  const p=road.attributes.position,index=road.index
  function set(out,i){
    const id=index?index.getX(i):i
    out.set((p.getX(id)/5-x)/(rx*scale),0,(p.getZ(id)/5-z)/(rz*scale))
  }
  for(let i=0;i<(index?.count??p.count);i+=3){
    set(tri.a,i)
    set(tri.b,i+1)
    set(tri.c,i+2)
    tri.closestPointToPoint(origin,closest)
    if(closest.lengthSq()<=1)return true
  }
  return false
}

test('福华三路实绘主路、支路、接驳道与五处完整机位至少留出 0.9 米',()=>{
  const mesh=streetGeometry()
  try{
    // Regression: the old Four Seasons position stood right on a white arrow.
    assert.equal(touches(mesh.road,[-38.5,-37.19,.02,.02],0),true)
    for(const p of spots)assert.equal(touches(mesh.road,p.zone,.9),false,p.id)
    assert.equal(touches(mesh.walk,spotFor('hotel').zone,0),true)
  }finally{for(const part of Object.values(mesh))part.dispose()}
})

test('三条落客道与入口全部排除在取景地坪之外，酒店机位移到车道以南',()=>{
  const camera=new PerspectiveCamera()
  const old=streetFrame({x:-38.5,z:-37.19,camera})
  assert.equal(old.floor,SERVICE/5)
  assert.equal(old.safe,false)
  const hotel=spotFor('hotel')
  assert.equal(approach(hotel,old.x,old.z).here,false)
  const [x,z,,,y]=hotel.zone
  assert.equal(y,WALK/5)
  assert.equal(streetFrame({x,z,camera}).safe,true)
  assert.ok(z>old.z)
  for(const {rim} of dropLanes){
    for(let i=1;i<rim.length;i++)for(const u of [-1,0,1]){
      const [ax,az]=rim[i-1](u),[bx,bz]=rim[i](u)
      for(const f of [0,.5,1]){
        const x=(ax+(bx-ax)*f)/5,z=(az+(bz-az)*f)/5
        assert.ok(nearPickupLane(x,z))
        assert.equal(streetFrame({x,z,camera}).safe,false)
      }
    }
  }
})

test('深南大道两处机位留在路缘与铺装边界内，让出黄色盲道及转向车道',()=>{
  const camera=new PerspectiveCamera()
  for(const id of ['station','exchange']){
    const [x,z,w,h]=spotFor(id).zone
    // Avenue.jsx uses the eastbound, piecewise linear roadZ profile. Test a
    // bounding rectangle at both ends and every vertex, not just the centre.
    const knots=AXES[1].map(p=>p[0]).filter(a=>a>x-w&&a<x+w)
    for(const a of [x-w,...knots,x+w]){
      const curb=roadZ(a,1)+EDGE
      assert.ok(z-h>curb+.18&&z+h<curb+2-.06)
      assert.ok(z+h<curb+1.09-.06||z-h>curb+1.16+.06)
    }
    for(let i=0;i<180;i++){
      const t=i*Math.PI/90,u=x+w*Math.sin(t),v=z+h*Math.cos(t)
      assert.equal(turnAt(u,v,.18),false)
      const frame=streetFrame({x:u,z:v,camera})
      assert.equal(frame.floor,WALK_Y)
      assert.equal(frame.safe,true)
    }
  }
})
