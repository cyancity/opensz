import test from 'node:test'
import assert from 'node:assert/strict'
import {cabinSides} from './cockpitCabin.js'
import {interior} from './cockpitTrim.js'

test('GT3 左右 A 柱分别接上顶梁，三角窗底座共用柱脚与门板顶点', () => {
  // 保留实际 mesh 使用的浮点精度。贴合的顶点要在转头后依然共位。
  const grids = []
  cabinSides({grid(w,h,point) {
    grids.push({w,h,at:(i,j)=>point(i,j).slice(0,3).map(Math.fround)})
  }},interior('gpt-992-gt3'))
  for (const side of [-1,1]) {
    function panel(w,h) {
      return grids.find(g=>g.w===w && g.h===h && Math.sign(g.at(0,0)[0])===side)
    }
    const pillar = panel(8,9), ledge = panel(2,2), door = panel(4,11), roof = panel(4,3)
    for (const [j,row] of [7,4,0].entries()) {
      assert.deepEqual(ledge.at(0,j),pillar.at(8,j))
      assert.deepEqual(ledge.at(2,j),door.at(1,row))
    }
    assert.deepEqual(pillar.at(0,9),roof.at(0,0))
    const base = roof.at(0,0), end = roof.at(1,0)
    for (let i=1;i<=8;i++) {
      const p = pillar.at(i,9), t = (p[0]-base[0])/(end[0]-base[0])
      assert.ok(t>0 && t<1)
      for (const axis of [1,2]) {
        assert.ok(Math.abs(p[axis]-base[axis]-t*(end[axis]-base[axis]))<1e-7)
      }
    }
  }
})
