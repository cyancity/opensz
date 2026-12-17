import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector4} from 'three'
import {targets,boardingCar,carPoint,arrivalText,bearing} from './targets.js'
import {markerFrame,placeMarker,projectMarker} from './layout.js'
import {bindPedestrians,nearestPedestrian} from '../avatar/crowdMotion.js'

const floorAt=()=>.06
const pos=[10,-4]
const frame=markerFrame(800,400,{left:0,top:0,right:0,bottom:0})
const close=(n,expected)=>assert.ok(Math.abs(n-expected)<1e-8,n+' ≠ '+expected)

test('8 m inclusive for metres, scene u and live nearestPedestrian records',t=>{
  const person={placed:true,x:10,z:-2.4}
  t.after(bindPedestrians({active:1,walkers:[person]}))
  const car={x:58,z:-20,y:.5,groundY:.02}
  const loc={pos:[10,-5.6]}
  const find=()=>targets(pos,car,null,loc,nearestPedestrian(...pos,1.6),floorAt)
  assert.deepEqual(find().map(p=>[p.kind,p.action,p.metres]),[
    ['car','上车',8],['place','交互',8],['person','挥手',8]
  ])
  close(carPoint(car).y,.55)
  close(find()[1].y,.5)
  close(find()[2].y,.5)
  car.x+=.001
  loc.pos[1]-=.0002
  person.z+=.0002
  assert.deepEqual(find(),[])
})

test('only F target, no broken car label or duplicate, strict 20 m entry',()=>{
  const near={x:52,z:-20}, trial={x:50,z:-8}
  assert.equal(boardingCar(pos,[near,trial],trial),trial)
  assert.equal(boardingCar(pos,[near,trial],null),near)
  assert.deepEqual(targets(pos,trial,null,null,null,floorAt),[])
  const [tag]=targets(pos,trial,trial,null,null,floorAt)
  assert.equal(tag.metres,12)
  assert.equal(tag.action,'上车')
  trial.condition=0
  assert.deepEqual(targets(pos,trial,trial,null,null,floorAt),[])
  trial.condition=100
  trial.z=0
  assert.equal(boardingCar(pos,[trial],trial),null)
  assert.equal(targets(pos,null,trial,null,null,floorAt)[0].action,'找车')
})

test('arrival uses live yaw and positions, including after completing boarding',()=>{
  const v={x:50,z:-8}
  assert.equal(arrivalText(pos,0,v,'跑车',true,false),'跑车已到你身后 12m，点「上车」开走')
  assert.equal(arrivalText(pos,Math.PI,v,'跑车',false,false),'跑车已到你前方 12m，按 F 上车')
  assert.equal(arrivalText(pos,Math.PI/2,v,'跑车',true,true),'跑车已到你左侧 12m')
  assert.equal(arrivalText(pos,-Math.PI/2,v,'跑车',true,true),'跑车已到你右侧 12m')
})

test('one marker per active action, including the live seat and talk controls',()=>{
  const seat={x:10,z:-4.2,floor:.04,height:.09}
  const person={x:11,z:-4,y:.055}
  const result=targets(pos,null,null,null,person,floorAt,seat,'对话')
  assert.deepEqual(result.map(p=>[p.kind,p.action,p.metres]),[['person','对话',5],['seat','坐下',1]])
  close(result[0].y,.495)
  close(result[1].y,.27)
})

test('street marker follows the input device and the live dialogue button',async t=>{
  const {nearby}=await import('./nearby.js')
  const original=globalThis.document
  t.after(()=>{
    if(original===undefined) delete globalThis.document
    else globalThis.document=original
  })
  t.after(bindPedestrians({active:1,walkers:[{placed:true,x:11,z:-4,y:.055}]}))
  let touch=false,button=false
  globalThis.document={
    documentElement:{classList:{contains:name=>touch&&name==='city-touch'}},
    querySelector:selector=>button&&selector==='.sz-touch [data-slot="talk"]:enabled'
  }
  const label=()=>nearby(pos,{},null,null).find(p=>p.kind==='person')?.action
  assert.equal(label(),'E 交谈')
  touch=true
  assert.equal(label(),'点街坊')
  button=true
  assert.equal(label(),'对话')
})

test('real perspective clip w rejects rear, sides stay correct after Player YXZ turns',()=>{
  const camera=new PerspectiveCamera(90,2,.045,480)
  function project(x,z,y=0,yaw=0) {
    camera.rotation.set(0,yaw,0,'YXZ')
    camera.updateMatrixWorld()
    const clip=new Vector4(x,y,z,1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix)
    return projectMarker(clip,bearing([0,0],yaw,{x,z}),800,400,frame)
  }
  assert.deepEqual(project(0,-2),{x:400,y:182,angle:null})
  close(project(1,-2).x,500)
  const back=project(0,2)
  close(back.x,400); close(back.y,382); close(Math.abs(back.angle),180)
  close(project(4,-1).x,751); close(project(4,-1).angle,90)
  close(project(-4,-1).x,49); close(project(-4,-1).angle,-90)
  close(project(0,-1,3).y,18); close(project(0,-1,3).angle,0)
  close(project(-2,0,0,Math.PI/2).x,400)
  close(project(-1,-4,0,Math.PI/2).angle,90)
  assert.equal(project(2,-2).angle,null)
  close(project(2,2).angle,135)
})

test('edge arrows avoid touch keys and each other in both reference viewports',()=>{
  for (const [w,h,side] of [[375,812,0],[844,390,44]]) {
    const safe=markerFrame(w,h,{left:side,right:side,top:0,bottom:21})
    const occupied=[{left:w-180,right:w,top:h-220,bottom:h}]
    const p={x:w,y:h-130,angle:110}
    const a=placeMarker(p,safe,occupied), b=placeMarker(p,safe,occupied)
    assert.ok(a && b)
    for (const mark of [a,b]) {
      assert.ok(mark.x+46<=w-side && mark.y+16<=h-21)
      assert.ok(mark.x+46<=w-180 || mark.y+16<=h-220)
    }
    assert.ok(Math.abs(a.y-b.y)>=32 || Math.abs(a.x-b.x)>=92)
  }
})
