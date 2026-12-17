import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { inspectionViews } from '../perf/fixedViews.js'
import { GLB_LANDMARKS } from '../sz3/geo/landmarkHeights.js'
import { createSamsRange, samsInspection, SAMS_POS } from './samsRange.js'

const [X,,Z] = SAMS_POS
const central = [-91.55,-195.51]
const east = d => [X+d,Z]
const point = new Vector3(X,2,Z)
function lens(x,z,far=474,aspect=16/9,fov=66) {
  const eye=new PerspectiveCamera(fov,aspect,.045,far)
  eye.position.set(x,2,z)
  eye.updateMatrixWorld()
  return eye
}

test('沿用印力中心的街景基准点，各画质先取模型再挂载，经过边缘和掉头不会重复加载',()=>{
  const landmark=GLB_LANDMARKS.find(s=>s.file==='sams.glb')
  assert.deepEqual([X*5,Z*5],landmark.centerM)
  for(const far of [129,196,302,474]){
    const stage=createSamsRange()
    assert.equal(stage(far,east(far+129)),0)
    assert.equal(stage(far,east(far+127)),1)
    assert.equal(stage(far,central),1)
    assert.equal(stage(far,east(far+81)),1)
    assert.equal(stage(far,east(far+79)),2)
    assert.equal(stage(far,central),2)
  }
})

test('保存点、瞬间换区、乘车目的地及画质提升立即生效',()=>{
  const location=[-975.8,-294.2]
  assert.equal(createSamsRange()(129,location),2)
  const teleport=createSamsRange(), travel=createSamsRange()
  const player=lens(...central)
  assert.equal(teleport(474,central,player),0)
  assert.equal(teleport(474,location,player),2)
  assert.equal(travel(474,central,player,location),2)
  const upgrade=createSamsRange()
  assert.equal(upgrade(129,east(310)),0)
  assert.equal(upgrade(196,east(310)),1)
  assert.equal(upgrade(302,east(310)),2)
})

test('当前街景固定机位均不加载区外印力中心，天台米制坐标不用于街景，近景固定机位直接加载',()=>{
  const player=lens(X,Z)
  for(const [key,value] of Object.entries(inspectionViews)){
    const fixed=samsInspection(new URLSearchParams('perf=1&lookshot='+key))
    if(key==='roof'||key==='showroom'){
      assert.equal(fixed,null)
      continue
    }
    assert.equal(fixed,value)
    assert.equal(createSamsRange(fixed)(474,[X,Z],player,[X,Z]),0,key)
  }
  assert.deepEqual(player.position.toArray(),[X,2,Z])
  assert.equal(samsInspection(new URLSearchParams('lookshot=avenue')),null)
  assert.equal(samsInspection(new URLSearchParams('perf=1&lookshot=__proto__')),null)
  const fixed={pos:[X,22,Z+100],yaw:0,pitch:0,fov:42}
  assert.equal(createSamsRange(fixed)(129,central),2)
})

test('远摄跟随真实镜头，横屏广角能看到远裁面边角时必须挂载',()=>{
  const far=196
  const eye=lens(X+290,Z+180,far,.55,72)
  assert.ok(eye.position.distanceTo(point)>far+128)
  const advance=createSamsRange()
  assert.equal(advance(far,central,eye),0)
  eye.aspect=2.4
  eye.updateProjectionMatrix()
  const ndc=point.clone().project(eye)
  assert.ok(Math.max(Math.abs(ndc.x),Math.abs(ndc.y),Math.abs(ndc.z))<1)
  assert.equal(advance(far,central,eye),2)
  const zoom=lens(X+340,Z,800)
  zoom.zoom=7
  zoom.updateProjectionMatrix()
  zoom.lookAt(point)
  assert.equal(createSamsRange()(129,central,zoom),2)
  const aerial=lens(X,Z,129)
  aerial.position.y=97
  aerial.lookAt(point)
  assert.equal(createSamsRange()(129,central,aerial),2)
})

test('在深南大道水平环视整圈也不会因视锥交角误取远处的印力中心',()=>{
  const eye=lens(...central)
  eye.position.y=.419
  const advance=createSamsRange()
  for (let degree=0;degree<360;degree++) {
    eye.rotation.set(.038, degree*Math.PI/180, 0, 'YXZ')
    assert.equal(advance(474,central,eye),0,'angle '+degree)
  }
})

test('可见建筑角点覆盖不同画幅、远裁面、俯角和镜头缩放',()=>{
  let observed=0
  for(const aspect of [9/19,16/9,24/9])for(const far of [129,474])for(const zoom of [.8,2]){
    for(const offset of [-.95,-.45,0,.45,.95]){
      const eye=lens(X+far*.65,Z+far*.43,far,aspect,72)
      eye.position.y=far*.25
      eye.zoom=zoom
      eye.updateProjectionMatrix()
      eye.lookAt(point)
      eye.rotateY(offset)
      eye.updateMatrixWorld()
      for(const x of [-1014,-976])for(const z of [-324,-286]){
        const q=new Vector3(x,4,z).project(eye)
        if(Math.max(Math.abs(q.x),Math.abs(q.y),Math.abs(q.z))>1)continue
        assert.equal(createSamsRange()(far,central,eye),2)
        observed++
      }
    }
  }
  assert.ok(observed>=60)
})
