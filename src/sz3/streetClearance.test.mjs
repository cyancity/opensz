import test from 'node:test'
import assert from 'node:assert/strict'
import osm from '../sz/futian-osm.json' with { type:'json' }
import { ALL_ROADS, PAVED_WALKS, SIDEWALKS, SIDEWALK_W, carriageways, offsetPolyline } from './streetData.js'
import { indexCarriageways, replacedSidewalk } from './streetClearance.js'
import { streetFurniture } from './collision/streetLayout.js'
import { driveSweep, solidAt } from './collision/world.js'

const names=['福华三路','中心四路','益田路','金田路']

test('步道与道路相交时只裁掉跨入车行道的部分，邻近树带可保留',()=>{
  const index=indexCarriageways([{name:'益田路',w:4,pts:[[0,-9],[0,9]]}])
  const cross=index.split([[-10,1],[10,1]],.8)
  assert.equal(cross.length,2)
  assert.deepEqual(cross[0][0],[-10,1])
  assert.deepEqual(cross[1].at(-1),[10,1])
  assert.ok(cross[0][1][0]<-2 && cross[0][1][0]>-2.1)
  assert.ok(cross[1][0][0]>2 && cross[1][0][0]<2.1)
  assert.equal(index.split([[2.65,-8],[2.65,8]],.8).length,0)
  assert.equal(index.split([[3,-8],[3,8]],.8).length,1)
  assert.equal(index.blocks(2.04,0,.05),true)
  assert.equal(index.blocks(2.20,0,.05),false)
  assert.equal(index.blocks(0,11.04,.05),true)
  assert.equal(replacedSidewalk({p:[[2000,0],[2500,0]],w:28}),false)
  assert.equal(replacedSidewalk({p:[[-1500,-202],[1100,-202]],w:28}),true)
})

test('同一组灯树坐标同时用于画面和碰撞，四条路的整幅沥青内无树干或立杆',()=>{
  const {trees,lamps}=streetFurniture()
  for(const spots of [lamps,trees]){
    let onShoulder=0
    for(const p of spots){
      const radius=p.s ? .065*p.s : .05
      assert.equal(carriageways.blocks(p.x,p.z,radius),false)
      if(carriageways.blocks(p.x,p.z,2.5)){
        onShoulder++
        assert.equal(solidAt(p.x,p.z,.01,.27),true)
      }
    }
    assert.ok(onShoulder>250,'两侧有效的路灯和树木必须保留')
  }
  // Baseline witnesses in metres. Lamp, service-road tree, duplicate
  // opposing lamp and the longitudinal run of poles along Jintian Road.
  for(const [x,z] of [[818.1,-215.8],[-366.3,-651.3],[-360.7,-880.4],
    [358.7,-15.9],[355.2,-195.9],[333.9,-196.4],[321.1,-1333.4]]){
    assert.equal(solidAt(x/5,z/5,.05,.25),false,[x,z].join())
  }
})

test('四路地面上的重复铺砖和路缘石已裁开，斜交与折弯处无回折侵入',()=>{
  assert.ok(SIDEWALKS.some(p=>p.pts.some(([x,z])=>carriageways.blocks(x,z,0))))
  const half=SIDEWALK_W/2
  for(const walk of PAVED_WALKS){
    for(const offset of [-half,0,half,-walk.side*(half-.28)]){
      const pts=offset ? offsetPolyline(walk.pts,offset) : walk.pts
      for(let i=1;i<pts.length;i++){
        const [a,b]=pts[i-1],[x,z]=pts[i]
        const n=Math.ceil(Math.hypot(x-a,z-b))
        assert.ok(n>0)
        for(let j=0;j<=n;j++){
          const u=a+(x-a)*j/n,v=b+(z-b)*j/n
          if(carriageways.blocks(u,v,0))assert.fail([walk.road,u,v,offset].join())
        }
      }
    }
  }
})

test('展馆地下与架空连廊按层处理，四路全部地面折线通过整车连续扫掠',t=>{
  // Same 4.4 × 1.8 m capsule as the independent route sampler. A single
  // continuous sweep over a straight edge includes every 0.5 m substep.
  const half=1.3/5,radius=.9/5,transition=half+radius+.01
  const tunnel=osm.roads.find(p=>p.oid===269974955)
  assert.ok(tunnel?.tunnel && tunnel.layer<0)
  assert.equal(ALL_ROADS.some(r=>r.name===tunnel.n && r.pts.some(([x,z])=>
    Math.hypot(x*5+132.4,z*5-141.9)<.01 && r.pts.some(([a,b])=>Math.hypot(a*5+137.1,b*5+121.2)<.01))),false)
  assert.equal(solidAt(-135/5,0,.04),true,'会展中心仍有地面外墙')
  for(const z of [-194,-208]){
    assert.equal(solidAt(-427/5,z/5,.04,2.99),false)
    assert.equal(solidAt(-427/5,z/5,.04,3.01),true)
  }
  const portal=([x,z])=>tunnel.p.some(([a,b])=>Math.hypot(x*5-a,z*5-b)<.01)
  let count=0,transitions=0
  for(const name of names){
    const roads=ALL_ROADS.filter(r=>r.name===name)
    assert.ok(roads.length)
    for(const {pts} of roads)for(let i=1;i<pts.length;i++){
      const [x,z]=pts[i-1],[u,v]=pts[i]
      const len=Math.hypot(u-x,v-z),dx=(u-x)/len,dz=(v-z)/len
      // A vehicle straddling a tunnel portal has its rear on another layer.
      // Start once the whole car has emerged, with 5 cm rounding allowance.
      const start=portal(pts[i-1])?transition:0,end=portal(pts[i])?transition:0
      if(start || end)transitions++
      const a=start-half,b=half-end
      assert.equal(driveSweep(x+dx*a,z+dz*a,u+dx*b,v+dz*b,radius),1,[name,x,z].join())
      count++
    }
  }
  assert.ok(count>=455 && transitions>0)
  t.diagnostic(`确认 ${count} 条地面直线，${transitions} 个端点按车尾出隧道计算`)
})
