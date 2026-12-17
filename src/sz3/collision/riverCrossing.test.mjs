import test from 'node:test'
import assert from 'node:assert/strict'
import {walkable,streetTerrain,cellWidth,cellDepth,XMIN,ZMIN} from '../../maps/streetGrid.js'
import {parapet,riverBridges} from '../geo/riverBridges.js'
import {solidAt,routeClear} from './world.js'
import {streetFurniture} from './streetLayout.js'
import {advanceWalker} from './move.js'
import {motion,resetMotion} from '../contact.js'
import {playerFloorAt} from '../geo/streetFloor.js'

const point=(b,u,v)=>[b.x+u*b.c+v*b.s,b.z-u*b.s+v*b.c]
const cell=(x,z)=>[Math.floor((x-XMIN)/cellWidth),Math.floor((z-ZMIN)/cellDepth)]
const center=([i,j])=>[XMIN+(i+.5)*cellWidth,ZMIN+(j+.5)*cellDepth]
const bridges=riverBridges.filter(b=>b.river==='新洲河')
const cross=name=>bridges.find(b=>b.road===name)

test('斜桥伸进水域格的七个窄角可走，格中心、栏杆和栏外水域保持原样',()=>{
  const wet=[
    ['兴融三路西延',-1.595,-.53],
    ['兴融二路西延',-.945,1.42],
    ['兴融二路西延',1.305,-2.23],
    ['福华三路西延',-1.595,2.57],
    ['福华三路西延',1.705,-2.98],
    ['新洲路西延',-1.745,.02],
    ['新洲路西延',1.855,4.22],
  ]
  for(const [road,u,v] of wet){
    const b=cross(road)
    const p=point(b,u,v),c=center(cell(...p))
    assert.ok(walkable(...p)&&streetTerrain(...p))
    assert.ok(!walkable(...c)&&!streetTerrain(...c))
    assert.equal(routeClear(...p,...c,.071),false)
    const side=Math.sign(u)
    assert.ok(solidAt(...point(b,side*(b.w/2-parapet.inset),v),.071))
    assert.ok(!routeClear(...point(b,0,v),...point(b,side*(b.w/2+.1),v),.071))
  }
  // A whole water cell is never a short cut outside an angled parapet.
  const b=cross('兴融二路西延')
  const inside=point(b,-1.2,1.35),outside=point(b,-1.87,1.35)
  assert.deepEqual(cell(...inside),cell(...outside))
  assert.equal(streetTerrain(...inside),true)
  assert.equal(streetTerrain(...outside),false)
  assert.equal(streetTerrain(-217.5,-121),false)
  assert.equal(walkable(-217.5,-121),false)
})

test('直线导航以实际投影穿越斜桥，两个方向均不能从陆地格借道划过水面',()=>{
  for(const b of riverBridges){
    const h=b.half-.015
    for(let u=.25-b.w/2;u<=b.w/2-.249;u+=.05){
      const a=point(b,u,-h),c=point(b,u,h)
      assert.ok(routeClear(...a,...c,.071),b.road+' '+u)
      assert.ok(routeClear(...c,...a,.071),b.road+' '+u)
    }
    const a=point(b,0,-h),c=point(b,0,h)
    assert.ok(routeClear(...a,...c,.092))
  }
  for(const d of [-1,1]){
    const a=[-217.5+d*5,-121],b=[-217.5-d*5,-121]
    assert.ok(streetTerrain(...a)&&streetTerrain(...b))
    assert.ok(!routeClear(...a,...b,.071))
  }
})

test('桥面无采样树杆穿插，真实步行穿两端，沿法线走向栏杆时不得穿透',()=>{
  const {lamps,trees}=streetFurniture()
  for(const b of riverBridges){
    for(const f of [...lamps,...trees]){
      const dx=f.x-b.x,dz=f.z-b.z
      const u=dx*b.c-dz*b.s,v=dx*b.s+dz*b.c
      assert.ok(Math.abs(u)>b.w/2||Math.abs(v)>b.half)
    }
    for(const d of [-1,1]){
      resetMotion()
      const h=b.half+.5,step=d*2*h/600
      const pos=point(b,0,-d*h)
      let last=playerFloorAt(...pos,b.yaw)
      for(let i=0;i<600;i++){
        advanceWalker(pos,step*b.s,step*b.c,1/30)
        const next=playerFloorAt(...pos,b.yaw)
        assert.ok(Math.abs(next-last)*5<.02,b.road)
        assert.equal(motion.air,false)
        last=next
      }
      const end=point(b,0,d*h)
      assert.ok(Math.hypot(pos[0]-end[0],pos[1]-end[1])<.00001)
      const side=point(b,0,0)
      for(let i=0;i<180;i++)advanceWalker(side,.03*b.c*d,-.03*b.s*d,1/30)
      const lateral=Math.abs((side[0]-b.x)*b.c-(side[1]-b.z)*b.s)
      assert.ok(lateral<=b.inside-.068,b.road)
      assert.ok(lateral>b.inside-.13,b.road)
    }
  }
})
