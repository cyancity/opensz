import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createDriverCabin} from './fit.js'
import {makeVehicle,carFor} from '../../social/visual/vehicle.js'
import {bindPassenger,hasPassenger} from './sharing.js'

function pane(root){
  let found
  root.traverseVisible(o=>{
    if(o.material?.transparent&&o.material.color.getHex()===0x142033)found=o.material
  })
  return found
}
const front=car=>car.getObjectByName('座舱 · 前排')

test('seat occupancy is local, even with a shared shell cache and repeated swaps',()=>{
  const pool=new Map()
  const a=makeVehicle(pool,carFor(1),.2)
  const b=makeVehicle(pool,carFor(1),.2)
  const glass=pane(a.root)
  assert.equal(glass,pane(b.root))
  a.occupy(2)
  assert.ok(front(a.root))
  const window=pane(a.root)
  assert.notEqual(window,glass)
  assert.equal(pane(b.root),glass)
  assert(window.opacity<.5&&glass.opacity>.7)
  const full=front(a.root).geometry.drawRange.count
  a.occupy(1)
  assert.equal(pane(a.root),window)
  assert(front(a.root).geometry.drawRange.count<full)
  b.occupy(1)
  assert.notEqual(pane(b.root),window)
  let disposed=0
  for(const item of [window,front(a.root).geometry,front(a.root).material])item.addEventListener('dispose',()=>disposed++)
  a.dispose()
  assert.equal(disposed,3)
  assert.equal(pane(a.root),glass)
  assert.equal(pool.size,1)
  b.dispose()
  assert.equal(pool.size,0)
})

test('leaving the car restores the original tint and passenger has no state when offline',()=>{
  const driver=createDriverCabin()
  const v={group:carFor(1).build(T),id:'city-hatch'}
  const glass=pane(v.group)
  assert.equal(hasPassenger(),false)
  driver.update(v)
  const rider=front(v.group),n=rider.geometry.drawRange.count
  const off=bindPassenger(()=>true)
  driver.update(v,hasPassenger())
  assert.equal(front(v.group),rider)
  assert(rider.geometry.drawRange.count>n)
  off()
  driver.update(v,hasPassenger())
  assert.equal(rider.geometry.drawRange.count,n)
  driver.update(null)
  assert.equal(pane(v.group),glass)
  assert(!front(v.group))
  driver.update({group:new T.Group(),id:'unknown'})
  driver.dispose()
})
