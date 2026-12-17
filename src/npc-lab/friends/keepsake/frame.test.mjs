import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {responsiveFov} from '../../../sz3/touch/fov.js'
import {streetFloorAt} from '../../../sz3/geo/streetFloor.js'
import {spots} from '../../../sz3/postcard/places.js'
import {drive} from '../../../drive/store.js'
import {personRadius,playerRadius} from '../../../sz3/avatar/crowdMotion.js'
import {nearLandmark} from './places.js'
import {safeStanding,unobstructed} from './subjects.js'
import {findFrame,compose,framing,gap,pairInFrame} from './frame.js'

const screens=[[360,740,true],[844,390,true],[1366,768,false],[300,855,true],[768,1024,true]]
const lens=([w,h,mobile])=>new PerspectiveCamera(responsiveFov(48,w/h,mobile),w/h,.01,2000)
const clear=()=>true
function street(x,z,height=.36){return {x,z,y:streetFloorAt(x,z),height}}
const look=(camera,b)=>Math.atan2(camera.position.x-b.x,camera.position.z-b.z)

test('横竖屏身高、间隔、贴近、坐姿、蹲姿与高差，两人脸和肩线均可入镜，未改原位姿',()=>{
  const heights=[.30,.332,.36,.4]
  let cases=0
  for(const screen of screens){
    const camera=lens(screen)
    for(const height of heights)for(const other of heights){
      const poses=[.19,.35,.5,.89,1.25,1.59].map(d=>[d,0])
      for(const d of [personRadius+playerRadius,.35,1.59]){
        for(const ratio of [0,-.331,-.459])poses.push([d,ratio*height])
      }
      for(const [d,offset] of poses)for(const dy of [0,.035,-.035]){
        const a=Object.freeze({x:1,y:.1,z:1,height,offset})
        const b=Object.freeze({x:1+d,y:.1+dy,z:1,height:other})
        const base=findFrame(camera,a,b,0,clear)
        assert.ok(base)
        compose(camera,base)
        assert.equal(pairInFrame(camera,a,{...b,yaw:look(camera,b)},clear),'')
        cases++
      }
    }
  }
  assert.equal(cases,3600)
})

test('五个街面取景区实测人行道、楼体和车流遮挡，取景不移动人物',()=>{
  for(const place of spots){
    const [x,z]=place.zone,a=street(x,z),b={...street(x+.37,z,.317),id:'0'}
    const test=(eye,p)=>unobstructed(eye,p,[b])
    for(const screen of screens){
      const camera=lens(screen)
      assert.equal(safeStanding(a,b,camera),'',place.id)
      const base=findFrame(camera,a,b,0,test)
      assert.ok(base,place.id)
      assert.equal(nearLandmark(base.x,base.z).label,place.place)
      compose(camera,base)
      assert.equal(pairInFrame(camera,a,{...b,yaw:look(camera,b)},test),'')
    }
  }
})

test('拒绝落客车道、过大台阶高差、站位重合、目光转开和遮挡',()=>{
  const camera=lens(screens[0])
  const a=street(-91.55,-195.76),b=street(a.x+.35,a.z)
  assert.ok(safeStanding(street(-38.5,-37.19),street(-38.17,-37.19),camera))
  for(const p of [null,{...b,y:b.y+.08},{...b,x:a.x+.12},{...b,x:a.x+1.61},{...b,z:NaN}]){
    assert.ok(gap(a,p))
    assert.equal(findFrame(camera,a,p,0,clear),null)
  }
  assert.equal(findFrame(camera,a,b,0,()=>false),null)
  const onlyNorth=e=>e.z<a.z
  const base=findFrame(camera,a,b,0,onlyNorth)
  compose(camera,base)
  assert.ok(onlyNorth(camera.position))
  assert.ok(pairInFrame(camera,a,{...b,yaw:look(camera,b)+Math.PI},clear))
  assert.ok(pairInFrame(camera,a,b,()=>false))
  compose(camera,framing(a,b,0),Math.PI/2)
  assert.ok(pairInFrame(camera,a,b,clear))
})

test('快门前若有另一位行人或停放车辆挡住头肩，不能按合影记录',t=>{
  const camera=lens(screens[1])
  const a=street(-91.55,-195.76),b=street(a.x+.35,a.z)
  compose(camera,framing(a,b,0))
  const eye=camera.position
  assert.ok(unobstructed(eye,a,[]))
  const c={id:'1',x:(eye.x+a.x)/2,z:(eye.z+a.z)/2,y:a.y,height:.4}
  assert.equal(unobstructed(eye,a,[c]),false)
  assert.ok(unobstructed(eye,a,[{...c,x:c.x+1}]))
  const old=drive.vehicles
  t.after(()=>{drive.vehicles=old})
  drive.vehicles=[{x:5*c.x,z:5*c.z,yaw:0,kind:'car'}]
  assert.equal(unobstructed(eye,a,[]),false)
})
