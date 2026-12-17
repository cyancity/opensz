import {after,test} from 'node:test'
import assert from 'node:assert/strict'
import osm from '../../../sz/futian-osm.json' with {type:'json'}
import {driveSweep,sweepAt} from '../../collision/world.js'
import {streetGeometry} from './geometry.js'
import {mainPoint,medianZ,laneOffset,ROAD,PAINT,WALK,CURB,HALF,WEST} from './layout.js'

const geometry=streetGeometry()
after(()=>Object.values(geometry).forEach(g=>g.dispose()))

// Probe the triangles actually sent to the GPU, including holes left by
// kerb clipping. Bounding boxes alone would also accept a diagonal gap.
function layer(g,y){
  const p=g.attributes.position,ids=g.index.array,faces=[]
  const cross=(a,b,x,z)=>(b[0]-a[0])*(z-a[1])-(b[1]-a[1])*(x-a[0])
  for(let i=0;i<ids.length;i+=3){
    const a=ids[i],b=ids[i+1],c=ids[i+2]
    if(Math.max(Math.abs(p.getY(a)-y),Math.abs(p.getY(b)-y),Math.abs(p.getY(c)-y))>1e-5)continue
    if(Math.min(p.getX(a),p.getX(b),p.getX(c))>WEST+8)continue
    faces.push([a,b,c].map(k=>[p.getX(k),p.getZ(k)]))
  }
  return (x,z)=>faces.some(([a,b,c])=>
    cross(a,b,x,z)<1e-6 && cross(b,c,x,z)<1e-6 && cross(c,a,x,z)<1e-6)
}
const asphalt=layer(geometry.road,ROAD), paint=layer(geometry.mark,PAINT)
const paving=layer(geometry.walk,WALK), kerb=layer(geometry.mark,CURB)
const at=(x,v)=>mainPoint(x,v).map(u=>u/5)

test('福华三路从民田路东侧经平安连廊与原会展路面连通，双向六车道无实体侵入',()=>{
  assert.equal(Object.keys(geometry).length,4)
  let added=0
  for(const g of Object.values(geometry)){
    const ids=g.index.array,p=g.attributes.position
    for(let i=0;i<ids.length;i+=3)if(p.getX(ids[i])<WEST)added++
  }
  assert.ok(added<2600,'西段沿用原合批并控制新增几何量')
  for(const d of [-1,1])for(let i=0;i<3;i++){
    const v=d*laneOffset(i)
    for(let x=-692;x<=WEST+2;x+=2){
      assert.ok(asphalt(...mainPoint(x,v)),`路面缺口 ${x},${v}`)
      assert.equal(driveSweep(...at(x,v),...at(x+2,v),.18,null,true),1)
    }
  }
})

test('连廊两端与桥下车道线、分隔线、路缘、步道连续，保留人行净空',()=>{
  for(const d of [-1,1]){
    for(let x=-457;x<=-375;x++){
      for(const v of [1.38,12.53])assert.ok(paint(...mainPoint(x,d*v)),`线段缺口 ${x},${d*v}`)
      assert.ok(kerb(...mainPoint(x,d*(HALF+.11))))
      for(const v of [14.4,15.75,16.93])assert.ok(paving(...mainPoint(x,d*v)))
      assert.equal(sweepAt(...at(x,d*15.75),...at(x+1,d*15.75),.09),1)
    }
    for(const i of [.5,1.5]){
      const counts=[false,true].map(want=>{
        let n=0
        for(let x=-452;x<-402;x++)if(paint(...mainPoint(x,d*laneOffset(i)))===want)n++
        return n
      })
      assert.ok(counts.every(n=>n>=14),'桥下车道分隔应有虚线和间隔')
    }
    for(const x of [WEST-.01,WEST+.01,WEST+.27,WEST+.29]){
      assert.ok(paint(...mainPoint(x,d*12.53)))
      assert.ok(paving(...mainPoint(x,d*15)))
      assert.ok(kerb(...mainPoint(x,d*(HALF+.11))))
    }
  }
})

test('铺装、凸缘与边线按资料给益田路、民田路和中心二路四臂让口',()=>{
  const hits=new Set()
  for(const {n,p,w} of osm.roads){
    if(!['中心二路','益田路','民田路'].includes(n))continue
    for(let i=1;i<p.length;i++){
      const [x,z]=p[i-1],[u,t]=p[i],len=Math.hypot(u-x,t-z)
      if(Math.max(z,t)<-239 || Math.min(z,t)>-161 || !len)continue
      for(let s=0;s<=len;s+=.25)for(const h of [-w/2+.08,0,w/2-.08]){
        const a=x+(s*(u-x)+h*(t-z))/len,b=z+(s*(t-z)-h*(u-x))/len
        const v=b-medianZ(a)
        if(a< -711 || a>WEST-3 || Math.abs(v)<12.25 || Math.abs(v)>17.15)continue
        if(n==='中心二路')hits.add(Math.sign(v)+'/'+Math.sign(a+482))
        assert.ok(!paving(a,b)&&!kerb(a,b)&&!paint(a,b),`${n} 接入口被覆盖 ${a},${b}`)
      }
    }
  }
  assert.equal(hits.size,4)
})
