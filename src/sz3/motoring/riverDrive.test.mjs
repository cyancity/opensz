import test from 'node:test'
import assert from 'node:assert/strict'
import {riverBridges,bridgeHeightAt} from '../geo/riverBridges.js'
import {streetFloorAt,playerFloorAt} from '../geo/streetFloor.js'
import {METERS_PER_U as M} from '../geo/scale.js'
import {resolveVehicle} from '../collision/vehicleContact.js'
import {vehicleFloor} from './streetSupport.js'
import {trafficNetwork} from '../avenue/trafficNetwork.js'
import {pedestrianPaths} from '../avenue/walkSafety.js'
import {safety} from '../avatar/crowdGround.js'
import {Y} from '../geo/surfaceLevels.js'

const location=(b,side,along)=>[(b.x+side*b.c+along*b.s)*M,(b.z-side*b.s+along*b.c)*M]
const spec={length:4.8,width:1.95,height:1.72}
const close=(a,b)=>assert.ok(Math.abs(a-b)<.00001,a+' vs '+b)

test('11 座桥双向 66 条实车扫掠，不因车道树杆、粗网格或桥头高度变化急停',()=>{
  for(const b of riverBridges)for(const d of [-1,1])for(const u of [-b.w/4,0,b.w/4]){
    const h=b.half+.5,yaw=b.yaw+(d<0?Math.PI:0)
    const [x,z]=location(b,u,-d*h)
    const v={x,z,yaw,_px:x,_pz:z,_pyaw:yaw,kind:'car',spec,speed:8,vx:b.s*8*d,vz:b.c*8*d}
    const steps=Math.ceil(2*h*M/.25)
    let previous=vehicleFloor(v,true)
    for(let i=1;i<=steps;i++){
      const along=d*h*(2*i/steps-1),[a,c]=location(b,u,along)
      v.x=a;v.z=c
      assert.equal(resolveVehicle(v,2*h*M/steps/8),0,b.road)
      close(v.x,a)
      close(v.z,c)
      close(v.speed,8)
      const y=vehicleFloor(v,true)
      assert.ok(Math.abs(y-previous)*M<.004,b.road)
      assert.ok(y<.32)
      if(Math.abs(along)<=b.half+.15){
        close(y,streetFloorAt(a/M,c/M))
        close(y,playerFloorAt(a/M,c/M,yaw))
        close(y,vehicleFloor(v,false))
      }
      previous=y
    }
  }
})

test('深南大道公交和福华路两条既有车流不跨到河桥坡上，避免平面车队穿进缓坡',()=>{
  const {lanes}=trafficNetwork()
  let buses=0
  for(const lane of lanes){
    const {road}=lane
    const rear=Math.max(...lane.cars.map(c=>c.half))
    buses+=lane.cars.filter(c=>c.kind==='bus').length
    const p={}
    for(let x=road.west-rear;x<road.east+rear+.001;x+=.25){
      road.laneAt(x,lane.dir,lane.lane,p)
      assert.equal(bridgeHeightAt(p.x,p.z),0,road.id)
    }
  }
  assert.ok(buses>0)
  assert.ok(lanes.some(l=>l.road.id==='fuhua-road'))
})

test('既有 NPC 路径保留禁行筛选，经过桥面和接坡时按实际支持面贴地',()=>{
  let onDeck=0,onRamp=0
  for(const path of pedestrianPaths){
    for(let i=1;i<path.pts.length;i++){
      const a=path.pts[i-1],b=path.pts[i]
      const near=riverBridges.some(p=>Math.abs(p.x-(a[0]+b[0])/2)<Math.abs(a[0]-b[0])*.5+p.bound&&
        Math.abs(p.z-(a[1]+b[1])/2)<Math.abs(a[1]-b[1])*.5+p.bound)
      if(!near)continue
      for(let s=path.cum[i-1];s<path.cum[i];s+=.25){
        const n={s,dir:1,lat:0}
        if(!safety.place(n,path,true)||!bridgeHeightAt(n.x,n.z))continue
        close(n.y,streetFloorAt(n.x,n.z))
        if(n.y>Y.curb)onDeck++
        else onRamp++
      }
    }
  }
  assert.ok(onDeck>0&&onRamp>0)
})
