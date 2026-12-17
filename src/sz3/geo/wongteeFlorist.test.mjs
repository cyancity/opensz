import test from 'node:test'
import assert from 'node:assert/strict'
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { walkable } from '../../maps/streetGrid.js'
import { LOCS, LOC_MAP, nearestLocation } from '../locations.js'
import { routeClear, solidAt, sweepAt } from '../collision/world.js'
import { plazaAxis } from './metricAxis.js'
import { mallPath } from './wongteeLayout.js'
import { wongteeGeometry } from './wongteeGeometry.js'
import { SHOP_LAYOUT } from './shopSigns.js'

const shop=LOC_MAP.shop_wongtee
const axis=plazaAxis(mallPath[14],mallPath[13])
const bay=axis.length/2
const at=(along,out)=>{
  const [x,,z]=axis.at(1.5*bay+along,0,.012+out)
  return [x/5,z/5]
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-4,`${a} vs ${b}`)

test('皇庭南门花店的交互圈对准花间橱窗，西邻自然里保留服装陈列',t=>{
  // Distinct UV ranges tag the existing shop2 (flowers) and shop1
  // (apparel) atlas tiles. Raycast the built mesh, without a browser.
  const model=wongteeGeometry({shop2:[.6,.7,.8,.9],shop1:[.1,.2,.3,.4]})
  const mat=new MeshBasicMaterial(),faces=new Mesh(model.faces,mat)
  t.after(()=>{mat.dispose();for(const g of Object.values(model))g.dispose()})
  const aim=new Vector3(axis.v,0,-axis.u)
  for(const [point,u,v] of [[shop.pos,.7,.8],[at(-bay,1),.2,.3]]){
    const [x,z]=point
    const [hit]=new Raycaster(new Vector3(x*5,2.62,z*5),aim,0,2).intersectObject(faces)
    assert.ok(hit)
    near(hit.distance,1)
    near(hit.uv.x,u)
    near(hit.uv.y,v)
  }
  assert.equal(LOCS.filter(l=>l.id===shop.id).length,1)
  assert.equal(SHOP_LAYOUT.some(s=>s.locId===shop.id),false)
  assert.ok(walkable(...shop.pos))
  assert.ok(!solidAt(...shop.pos,.20))
  for(const start of [[-1,-44.9],[-1.2,-49.34]]){
    assert.ok(routeClear(...start,...shop.pos,.071))
    assert.equal(sweepAt(...start,...shop.pos,.071),1)
  }
})

test('花店只在斜窗正面、窗宽内、交互点 3.25m 范围内可用',()=>{
  const selected=pos=>nearestLocation(...pos,3.5**2)===shop.id
  const edge=(bay-.013)/2
  assert.ok(selected(shop.pos))
  assert.ok(selected(at(0,4.24)))
  assert.ok(!selected(at(0,4.26)))
  for(const sign of [-1,1]){
    assert.ok(selected(at(sign*(edge-.01),1)))
    const outside=at(sign*(edge+.01),1)
    assert.ok(!solidAt(...outside,.071))
    assert.ok(!selected(outside))
  }
  for(const point of [at(0,-.1),at(-bay,1),[-4.55,-47.23],[-4,-46.7],[-4,-43]])
    assert.ok(!selected(point),String(point))
})
