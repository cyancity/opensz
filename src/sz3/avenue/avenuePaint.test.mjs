import test from 'node:test'
import assert from 'node:assert/strict'
import { Color, FrontSide, Group } from 'three'
import { addAvenuePaint } from './avenuePaint.js'
import { LANE, ROAD_Y, STOPS, TURN_LINKS, hasArm, laneAt, roadZ } from './axis.js'
import { crosswalkBars } from './crosswalks.js'
import { avenuePoles } from './trafficSignals.js'
import { stopLine } from './signalTiming.js'

const group=new Group()
const update=addAvenuePaint(group,()=>{},()=>{})
const mesh=group.children.find(o=>o.isMesh && !o.isInstancedMesh)
const {geometry,material}=mesh
const {position,normal}=geometry.attributes
const indices=geometry.index.array
const points=Array.from({length:position.count},(_,i)=>[position.getX(i),position.getZ(i)])
const key=(x,z)=>[Math.fround(x),Math.fround(z)].join(',')
const vertices=new Set(points.map(([x,z])=>key(x,z)))
const side=([x,z],[u,v],[p,q])=>(v-z)*(p-x)-(u-x)*(q-z)
const triangles=[]
for(let i=0;i<indices.length;i+=3){
  triangles.push([points[indices[i]],points[indices[i+1]],points[indices[i+2]]])
}
function layersAt(list,p){
  return list.filter(([a,b,c])=>side(a,b,p)>0 && side(b,c,p)>0 && side(c,a,p)>0).length
}

test('深南漆面仅有朝上的沥青同高三角形，保留遮挡且不污染描边深度',()=>{
  assert.equal(typeof update,'function')
  assert.equal(material.side,FrontSide)
  assert.ok(material.depthTest && !material.depthWrite && !material.transparent)
  assert.ok(mesh.renderOrder>0 && material.polygonOffset)
  assert.ok(material.polygonOffsetFactor<=0 && material.polygonOffsetFactor>=-1)
  assert.ok(material.polygonOffsetUnits<0 && material.polygonOffsetUnits>=-4)
  for(let i=0;i<position.count;i++){
    assert.equal(position.getY(i),Math.fround(ROAD_Y))
    assert.equal(normal.getY(i),1)
  }
  for(const [a,b,c] of triangles) assert.ok(side(a,b,c)>0)
})

test('横道四角、主辅停止线两端与原信号布局一致',()=>{
  function rectangle(x,z,w,h,a=0){
    const c=Math.cos(a),s=Math.sin(a)
    for(const u of [-w/2,w/2]) for(const v of [-h/2,h/2]){
      assert.ok(vertices.has(key(x+c*u+s*v,z-s*u+c*v)),[x,z,w,h].join(','))
    }
  }
  for(const {x,z,w,h,yaw} of crosswalkBars()) rectangle(x,z,w,h,yaw)
  for(const {stop,dir,arm} of avenuePoles){
    const x=stopLine(stop,dir)
    rectangle(x,roadZ(x,dir),.074,2.96)
    if(arm) rectangle(arm.x+arm.ux*arm.length/2,arm.z+arm.uz*arm.length/2,
      arm.length,.074,-Math.atan2(arm.uz,arm.ux))
  }
})

test('56 个直行箭尖和 24 个支箭在实际网格中只有一层，朝向和车道不变',()=>{
  let main=0,turns=0
  for(const stop of STOPS) for(const d of [-1,1]) for(let lane=0;lane<4;lane++){
    const {x,z,yaw}=laneAt(stopLine(stop,d)-d*2.8,d,lane)
    const c=Math.sin(yaw),s=-Math.cos(yaw)
    const at=(u,v)=>[x+c*u+s*v,z-s*u+c*v]
    const local=triangles.filter(t=>t.every(([p,q])=>Math.abs(p-x)<.7 && Math.abs(q-z)<.7))
    const layers=p=>layersAt(local,p)
    assert.ok(vertices.has(key(...at(.4,0))))
    assert.equal(layers(at(.38,0)),1)
    main++
    for(const dir of [-1,1]){
      const turn=lane===(dir<0?0:3) && hasArm(stop,d*dir)
      assert.equal(vertices.has(key(...at(-.18,.267*dir))),turn)
      assert.equal(layers(at(-.18,.25*dir)),turn?1:0)
      assert.equal(layers(at(-.18,.01*dir)),1)
      assert.equal(layers(at(.12,dir*LANE/2)),0)
      if(turn) turns++
    }
  }
  assert.deepEqual([main,turns],[56,24])
})

test('中央掉头箭头按原弧长和方向铺设，箭尖不叠面',()=>{
  let count=0
  for(const {median,points} of TURN_LINKS){
    if(!median) continue
    let distance=0,next=2.7
    for(let i=1;i<points.length;i++){
      const [x,z]=points[i-1],dx=points[i][0]-x,dz=points[i][1]-z
      const length=Math.hypot(dx,dz)
      while(next<distance+length){
        const at=u=>[x+dx*(next-distance+u)/length,z+dz*(next-distance+u)/length]
        assert.equal(layersAt(triangles,at(.34)),1)
        assert.equal(layersAt(triangles,at(.39)),0)
        next+=6.8
        count++
      }
      distance+=length
    }
  }
  assert.ok(count>0)
})

function crossingBatch(night){
  const scene=new Group()
  const tick=addAvenuePaint(scene,()=>{},()=>{},night)
  const meshes=scene.children.filter(o=>o.isMesh&&!o.isInstancedMesh)
  assert.equal(meshes.length,1)
  const g=meshes[0].geometry
  assert.deepEqual(g.attributes.position.array,position.array)
  assert.deepEqual(g.index.array,indices)
  return {color:g.attributes.color,frame:t=>tick(t,{position:{x:-80,z:-198}})}
}

test('夜间只调所有主、辅、匝道横道的白漆，停止线和箭头不变，日间逐字节复原',()=>{
  const night={value:0}
  const {color,frame}=crossingBatch(night)
  const day=geometry.attributes.color.array
  assert.deepEqual(color.array,day)
  frame(0)
  assert.equal(color.version,0)
  night.value=1
  frame(1)
  const bars=crosswalkBars()
  assert.deepEqual(new Set(bars.map(b=>b.kind)),new Set(['main','arm','ramp']))
  assert.equal(color.updateRanges.length,1)
  const [{start,count}]=color.updateRanges
  assert.equal(count,bars.length*4*3)
  assert.ok(start>0&&start+count<day.length)
  assert.deepEqual(color.array.subarray(0,start),day.subarray(0,start))
  assert.deepEqual(color.array.subarray(start+count),day.subarray(start+count))
  const original=new Color('#eaeae3')
  for(let i=0;i<bars.length;i++){
    const {x,z,w,h,yaw}=bars[i]
    const c=Math.cos(yaw),s=Math.sin(yaw)
    let k=start/3+i*4
    for(const [u,v] of [[-1,-1],[-1,1],[1,1],[1,-1]]){
      assert.equal(position.getX(k),Math.fround(x+c*w*u/2+s*h*v/2))
      assert.equal(position.getZ(k),Math.fround(z-s*w*u/2+c*h*v/2))
      assert.equal(color.getX(k),Math.fround(original.r*.48))
      assert.equal(color.getY(k),Math.fround(original.g*.48))
      assert.equal(color.getZ(k),Math.fround(original.b*.48))
      k++
    }
  }
  const version=color.version
  frame(8)
  assert.equal(color.version,version)
  night.value=0
  frame(10)
  assert.deepEqual(color.array,day)
  assert.equal(color.updateRanges.length,1)
  assert.equal(color.version,version+1)
})

test('夜间首帧直接入场，过渡连续且为实测车灯投影预留反光亮度',()=>{
  const night={value:1}
  const {color,frame}=crossingBatch(night)
  const [{start}]=color.updateRanges
  const luma=()=>color.array[start]*.2126+color.array[start+1]*.7152+color.array[start+2]*.0722
  // 车流贴图峰值 alpha 为 176/255，单束线性亮度约 .245。两路叠加仍须有余量。
  const beam=(219*.2126+234*.7152+255*.0722)/255*(176/255)*.39
  let last=luma()
  assert.ok(last>.36&&last+2*beam<.90)
  for(let i=1;i<=32;i++){
    night.value=1-i/32
    frame(i)
    const value=luma()
    assert.ok(value>last&&value-last<.014)
    assert.ok(value+2*beam*night.value<.90)
    last=value
  }
  assert.ok(last>.81&&last<.83)
  for(const v of [NaN,-1,0,1.5,1]){
    night.value=v
    frame(44)
    assert.ok(Number.isFinite(luma())&&luma()>.36&&luma()<.83)
  }
  assert.equal(color.updateRanges.length,1)
})
