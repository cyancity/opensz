import test from 'node:test'
import assert from 'node:assert/strict'
import { laneArrow } from './laneArrows.js'
import { LANE, STOPS, laneAt } from './axis.js'

test('深南大道 56 个箭尖顺向行车，24 个转向支尖分别指向蓝牌所示的真实支路',()=>{
  let strokes=0,turns=0,ahead=0
  for(const stop of STOPS) for(const d of [-1,1]) for(let l=0;l<4;l++){
    const at=laneAt(stop.x-d*(stop.half+2.8),d,l)
    const sin=Math.sin(at.yaw),cos=Math.cos(at.yaw)
    const lines=[]
    laneArrow(stop,d,l,(x,z,length,width,angle)=>{
      // 还原 BoxGeometry 变换后两端的绝对位置，投影到驾驶员的前向和右向。
      const ends=[-1,1].map(k=>{
        const dx=x-at.x+k*length*Math.cos(angle)/2
        const dz=z-at.z-k*length*Math.sin(angle)/2
        const v=dz*sin-dx*cos
        assert.ok(Math.abs(v)+width/2<LANE/2,'箭翼不能压到相邻车道')
        return {u:dx*sin+dz*cos,v,dx,dz}
      })
      lines.push(ends)
      strokes++
    })
    const side=l===0?-1:l===3?1:0
    const expected=side!==0 && !(stop.northOnly && d*side>0)
    const label=stop.name+'/'+d+'/'+l
    assert.equal(lines.length,expected?6:3,label)
    for(const [start,tip] of lines.slice(0,3)) {
      assert.ok(tip.u>start.u && Math.abs(tip.u-.4)<1e-6 && Math.abs(tip.v)<1e-6,label)
    }
    assert.ok(lines[1][0].v<0 && lines[2][0].v>0,label)
    ahead++
    if(!expected) continue
    const [stem,left,right]=lines.slice(3)
    const [origin,end]=stem
    assert.ok(Math.abs(origin.v)<1e-6 && Math.abs(origin.u-end.u)<1e-6,label)
    assert.ok(side*end.v>.24 && (end.dz-origin.dz)*d*side>.22,label)
    assert.ok(left[0].u<end.u-.1 && right[0].u>end.u+.1,label)
    for(const [start,tip] of [left,right]){
      assert.ok(Math.hypot(tip.u-end.u,tip.v-end.v)<1e-6,label)
      assert.ok((tip.v-start.v)*side>.12,label)
    }
    turns++
  }
  assert.deepEqual({ahead,turns,strokes},{ahead:56,turns:24,strokes:240})
})
