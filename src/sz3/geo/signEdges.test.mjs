import test from 'node:test'
import assert from 'node:assert/strict'
import { createSignEdgeIndex } from './shopSigns.js'

const wall = (wayId, ax, az, bx, bz) => ({ wayId, ax, az, bx, bz, len: Math.hypot(bx-ax,bz-az) })
const vertical = (id,x,z) => wall(id,x,z-4,x,z+4)
const horizontal = (id,x,z) => wall(id,x-4,z,x+4,z)
function indexOf(...edges) {
  const { add, nearest } = createSignEdgeIndex()
  for (const edge of edges) add(edge)
  return nearest
}

test('等距先按旧九格的 x、z 次序，再按同格内的插入顺序', () => {
  for (const offset of [-48,0,24]) {
    const x = offset + 12, z = offset + 12
    const east = vertical(1,x+6,z), west = vertical(2,x-6,z)
    const south = horizontal(3,x,z+6), north = horizontal(4,x,z-6)
    // 东墙从本列起，西墙从前列起。南墙与东墙各领先一个方向，旧循环先按列。
    assert.equal(indexOf(east,west)(x,z).e,west)
    assert.equal(indexOf(south,north)(x,z).e,north)
    assert.equal(indexOf(east,south)(x,z).e,south)
    assert.equal(indexOf(west,north)(x,z).e,west)
    assert.equal(indexOf(north,west)(x,z).e,north)
    assert.equal(indexOf(east,west)(x,z,12,1).e,east)
    assert.equal(indexOf(east,west)(x,z,12,0),null)
  }
})

test('正负格线与四角保留跨格投影，恰等于上限仍排除，超出外扩范围仍可找远墙', () => {
  for (const x of [-48,-24,0,24,48]) for (const z of [-24,0,24]) {
    for (const delta of [-1e-6,0,1e-6]) {
      const a=vertical(1,x-11.99,z), b=horizontal(2,x,z+11.99)
      const query=indexOf(a,b)
      assert.equal(query(x+delta,z+delta,12,1).e,a)
      assert.equal(query(x+delta,z+delta,12,2).e,b)
    }
    const limit=vertical(3,x-12,z), remote=vertical(4,x-34,z)
    const query=indexOf(limit,remote)
    assert.equal(query(x,z),null)
    assert.equal(query(x,z,12.001).e,limit)
    assert.equal(query(x,z,34.001,4).e,remote)
    assert.equal(query(x,z,0),null)
  }
})

test('投影留足招牌两端空间，短墙取中点，方向颠倒不改变落点', () => {
  for (const wallEdge of [wall(1,0,0,12,0),wall(2,12,0,0,0)]) {
    const hit=indexOf(wallEdge)(-.2,.2,4.5)
    assert.ok(Math.abs(hit.px-1.56)<1e-9)
    assert.equal(hit.pz,0)
  }
  const short=wall(3,4,2,6,2)
  assert.deepEqual(indexOf(short)(4,2),{e:short,d:1,t:.5,px:5,pz:2})
})
