import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {streetSignals,SIGNAL} from './signalLayout.js'
import {banyanGeometry} from './canopy/banyan.js'
import {streetFurniture} from '../collision/streetLayout.js'
import {driveSweep,sweepAt,solidAt} from '../collision/world.js'
import {streetFloorAt} from '../geo/streetFloor.js'
import {Y} from '../geo/surfaceLevels.js'
import {responsiveFov} from '../touch/fov.js'
import {createDriveFocus,stepDriveFocus} from '../driveFocus.js'
import {followSweep} from '../motoring/followObstacles.js'

const corners=streetSignals.filter(p=>p.cornerOnly)
const id=p=>p.stop.index+p.stop.axis

// Cylinder bounds alone miss foliage in front of the lamps. Share each LOD's
// geometry, and use the same placement and variation as canopy.js.
function canopies(t){
  const levels=['far','middle','near'].map(banyanGeometry)
  const mat=new T.MeshLambertMaterial()
  t.after(()=>{for(const g of levels)g.dispose();mat.dispose()})
  const detector=new T.Raycaster()
  const candidates=streetFurniture().trees.filter(tree=>
    corners.some(p=>Math.hypot(tree.x-p.stop.x,tree.z-p.stop.z)<30))
  const cover=candidates.map(({x,z,s,ry})=>{
    const spread=Math.sin(x*37.21+z*17.73),center=new T.Vector3(x,Y.paving+1.12*s,z)
    const models=levels.map(g=>{
      const model=new T.Mesh(g,mat)
      model.position.copy(center)
      model.rotation.y=ry
      model.scale.set(s*(1+.069*spread),s,s*(1-.057*spread))
      model.updateMatrixWorld()
      return model
    })
    return {center,models,radius:s*.95}
  })
  return (eye,lamp)=>{
    const distance=eye.distanceTo(lamp)
    detector.set(eye,lamp.clone().sub(eye).normalize())
    detector.far=distance
    for(const tree of cover){
      if(detector.ray.distanceSqToPoint(tree.center)>tree.radius**2 ||
          eye.distanceToSquared(tree.center)>(distance+tree.radius)**2)continue
      for(const model of tree.models)if(detector.intersectObject(model,false).length)return false
    }
    return true
  }
}

test('益田路、福强路、侨香路等九处单面角灯通过近远跟车竖屏、灯杆及三档树冠视线检查',t=>{
  assert.deepEqual(corners.map(id).sort(),['8A','9B','25A','65A','71A','71B','72A','78A','89A'].sort())
  const clear=canopies(t),counts={}
  for(const p of corners){
    const s=p.stop,k=id(p)
    const {fx,fz}=s,side=s.length*2.5-1.5
    assert.ok(!p.secondary&&s.distance(p.x,p.z)<-3&&solidAt(p.x,p.z,.025),k)
    let n=0
    for(const d of [2.4,4.2,8,12,20,31])for(const m of [-side,0,side]){
      const x=s.x-(fx*d+fz*m)/5,z=s.z-(fz*d-fx*m)/5
      if([-.2,0,.2].some(h=>streetFloorAt(x-fz*h,z+fx*h)!==Y.major))continue
      if(driveSweep(x-.5*fx,z-.5*fz,x+.5*fx,z+.5*fz,.21)<1)continue
      const v={kind:'car',x:x*5,z:z*5,yaw:Math.atan2(fx,fz),speed:0,groundY:Y.major}
      for(const far of [false,true]){
        const f=stepDriveFocus(createDriveFocus(),v,.05,far,false,()=>false,followSweep)
        const aspect=390/844
        const cam=new T.PerspectiveCamera(responsiveFov(f.fov,aspect,true),aspect,.01,500)
        cam.position.set(f.x,f.y,f.z)
        cam.lookAt(f.lookX,f.lookY,f.lookZ);cam.updateMatrixWorld()
        for(const dx of [-.103,0,.103]){
          const front=SIGNAL.depth/2+.004
          const lens=new T.Vector3(p.x-fx*front-fz*dx,Y.paving+SIGNAL.motor,p.z-fz*front+fx*dx)
          const point=lens.clone().project(cam)
          assert.ok(Math.abs(point.x)<.94&&Math.abs(point.y)<.8&&Math.abs(point.z)<1,k)
          // The terminal collision box belongs to the supported signal itself.
          const ratio=1-.24/Math.hypot(lens.x-f.x,lens.z-f.z)
          const end=cam.position.clone().lerp(lens,ratio)
          assert.equal(sweepAt(f.x,f.z,end.x,end.z,.03,f.y-Y.major,end.y-Y.major),1,k)
          assert.ok(clear(cam.position,lens),k+' '+d+' '+m)
        }
        n++
      }
    }
    counts[k]=n
  }
  // 旧值 25A:24、71A:10、71B:6、72A:28：这些路口的车道被地砖盖住，停车点落在非沥青面上被跳过。
  // 车道露出后，每处 6 个距离 × 3 个横位 × 近远 2 档共 36 个机位全部可用，上面的视线检查对它们全部成立。
  assert.deepEqual(counts,{'8A':36,'9B':36,'25A':36,'65A':36,'71A':36,'71B':36,'72A':36,'78A':36,'89A':36})
})
