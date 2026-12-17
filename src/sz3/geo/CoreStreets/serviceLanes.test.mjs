import {after,test} from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,MeshBasicMaterial,DoubleSide,Raycaster,Vector3} from 'three'
import {streetGeometry} from './geometry.js'
import {dropLanes,mainPoint,medianZ,HALF,ROAD,WALK,PAINT,CURB,SERVICE,
  arms,armPoint,crossings} from './layout.js'
import {serviceHeight} from './serviceLanes.js'

const mat=new MeshBasicMaterial({side:DoubleSide})
const layers=Object.fromEntries(Object.entries(streetGeometry()).map(([k,g])=>[k,new Mesh(g,mat)]))
after(()=>{
  for(const m of Object.values(layers))m.geometry.dispose()
  mat.dispose()
})
const near=(a,b)=>Math.abs(a-b)<.00002
function hits(layer,[x,z]){
  const ray=new Raycaster(new Vector3(x,1,z),new Vector3(0,-1,0))
  return ray.intersectObject(layers[layer]).map(hit=>hit.point.y)
}
const painted=(p,y)=>hits('mark',p).some(h=>near(h,y))

// 由实际边缘重求各横断面，不依赖生成网格时的开口列表。
const mouths=dropLanes.flatMap(({rim},i)=>i===2?[rim]:[rim,rim.slice().reverse()])
function section(rim,d){
  const delta=([x,z])=>z-medianZ(x)-HALF-d
  return [-1,1].map(s=>{
    const i=rim.findIndex(at=>delta(at(s))>0)
    const a=rim[i-1](s),b=rim[i](s)
    return a[0]+(b[0]-a[0])*delta(a)/(delta(a)-delta(b))
  }).sort((a,b)=>a-b)
}

test('三条接驳道五个斜口均从主路齐平起坡，坡面无重复面、步道穿插或路缘横挡',()=>{
  for(const rim of mouths){
    for(const d of [-.16,-.002,.002,.11,.29,.63,1.06,1.249,1.251,1.32]){
      const [l,r]=section(rim,d)
      for(const t of [.02,.5,.98]){
        const p=mainPoint(l+(r-l)*t,HALF+d)
        const y=ROAD+(SERVICE-ROAD)*Math.max(0,Math.min(1,d/1.25))
        const road=hits('road',p)
        assert.ok(road.length===1 && near(road[0],y),p+' 路面 '+road+' 预期 '+y)
        assert.ok(near(serviceHeight(...p),y))
        if(d<1.25)assert.deepEqual(hits('walk',p),[])
        if(d<.3)for(const layer of ['mark','detail'])assert.deepEqual(hits(layer,p),[])
      }
      if(d>0 && d<1.25)for(const x of [l-.06,r+.06])
        assert.ok(hits('walk',mainPoint(x,HALF+d)).some(h=>near(h,WALK)))
    }
  }
})

test('坡面低于和高于步道时，两侧均由常驻立面封底',()=>{
  for(const rim of mouths){
    for(const d of [.32,.99,1.31]){
      const [l,r]=section(rim,d)
      for(const [x,s] of [[l,-1],[r,1]]){
        const [,z]=mainPoint(x,HALF+d)
        const y=(WALK+serviceHeight(x,z))/2
        const ray=new Raycaster(new Vector3(x-s*.1,y,z),new Vector3(s,0,0),0,.11)
        const [hit]=ray.intersectObject(layers.mark)
        assert.ok(hit && near(hit.point.x,x),[x,y,z].join(','))
      }
    }
  }
})

test('接驳口仅切南侧白边和路缘，石材与排水带在口外恢复',()=>{
  for(const rim of mouths){
    const [l,r]=section(rim,12.53-HALF)
    for(const x of [l+.04,(l+r)/2,r-.04]){
      assert.equal(painted(mainPoint(x,12.53),PAINT),false)
      assert.ok(painted(mainPoint(x,-12.53),PAINT))
    }
    for(const x of [l-.05,r+.05])assert.ok(painted(mainPoint(x,12.53),PAINT))
    const [a,b]=section(rim,0)
    for(const x of [a-1,b+1]){
      assert.ok(painted(mainPoint(x,HALF+.11),CURB))
      assert.ok(painted(mainPoint(x,HALF-.15),ROAD+.009))
    }
  }
})

test('四处接驳横道的两端仍落在原高程平台上，东端转弯不降坡',()=>{
  for(const c of crossings){
    const z=c.points.at(-2)[1],x=c.xAt(z)
    for(const dx of [-2.38,2.38])for(const k of [-3,0,3]){
      const p=[x+dx,z+k*.79]
      assert.ok(painted(p,SERVICE+.019))
      assert.ok(hits('road',p).some(h=>near(h,SERVICE)))
    }
  }
  const p=dropLanes.at(-1).path.at(-2)
  assert.ok(hits('road',p).some(h=>near(h,SERVICE)))
})

test('中心六路北口白线与两侧支臂铺装对齐，南侧保持连续',()=>{
  const j=arms(-1).find(arm=>arm.name==='中心六路')
  const [x]=armPoint(j,-1,0)
  assert.equal(painted(mainPoint(x,-12.53),PAINT),false)
  assert.ok(painted(mainPoint(x,12.53),PAINT))
  for(const s of [-1,1]){
    const [u]=armPoint(j,-1,0,s*j.half)
    for(const d of [-.05,.05]){
      assert.equal(painted(mainPoint(u+s*d,-12.53),PAINT),d>0)
      assert.ok(painted(mainPoint(u+s*d,12.53),PAINT))
    }
  }
})
