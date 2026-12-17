import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,ShaderLib} from 'three'
import {makeCrowd,walkerStyle} from '../crowd.js'
import {walkerGeometry} from '../walker.js'

const camera=new PerspectiveCamera(68,16/9,.014,380)
camera.position.set(0,.352,0)
const normal={traffic:3,effects:3,distance:3}
const passer=(carry,mode=0)=>({
  placed:true,x:0,z:-1,y:.075,yaw:0,speed:.3,style:walkerStyle(1,()=>.28,'developer'),
  routine:{carry,mode,start:7.65,jog:false},paused:mode>0,
})
const near=(x,y,tol=.00001)=>assert.ok(Math.abs(x-y)<tol)

test('三件道具近景 64 面、中景 48 面，远景关闭，手腕和杯身在握持范围内',t=>{
  const standalone=walkerGeometry(2,false,false)
  assert.equal(standalone.userData.triangles,4430)
  assert.ok(standalone.attributes.aSlot.array.every(id=>id<13))
  standalone.dispose()
  for(const female of [false,true])for(let level=0;level<3;level++){
    const g=walkerGeometry(level,female)
    const {aPart,aSlot,position}=g.attributes
    const x=(female?.9:1)*23.63
    const counts=[0,0,0],nearest=[1e3,1e3,1e3]
    for(let i=0;i<g.index.count;i+=3){
      const slot=aSlot.getX(g.index.getX(i))
      if(slot<13)continue
      counts[slot-13]++
      for(let k=0;k<3;k++){
        const j=g.index.getX(i+k)
        assert.equal(aSlot.getX(j),slot)
        assert.equal(aPart.getX(j),slot===15?6:5)
        const d=Math.hypot(position.getX(j)*500+(slot===15?-x:x),position.getY(j)*500-78,position.getZ(j)*500-4)
        nearest[slot-13]=Math.min(nearest[slot-13],d)
      }
    }
    assert.deepEqual(counts,level===2?[14,32,18]:level===1?[12,20,16]:[0,0,0])
    if(level>0){
      assert.ok(nearest[0]<7.8&&nearest[1]<8.6&&nearest[2]<1.7)
      t.diagnostic((female?'女':'男')+(level===2?'近景 ':'中景 ')+g.userData.triangles+' 面，属性顶点 '+position.count)
    }
    assert.equal(g.userData.triangles,(female?[348,1092,4798]:[312,1056,4494])[level])
    g.dispose()
  }
})

test('近身人物用原手提包和步态属性，站定看屏时不每帧重传，回礼/对话/复原优先',t=>{
  const crowd=makeCrowd(1)
  t.after(()=>crowd.dispose())
  const n=passer(1,1)
  const next=time=>crowd.update([n],1,camera,normal,time)
  next(7.65)
  const mesh=crowd.group.children[4],gait=mesh.geometry.attributes.iGait
  const base=n.style.bag
  assert.equal(mesh.count,1)
  near(gait.getX(0),7.65)
  assert.equal(gait.getY(0),0)
  assert.equal(gait.getZ(0),base+2*5)
  const initial=gait.version
  for(let i=1;i<42;i++)next(7.65+i/20)
  assert.equal(gait.version,initial)
  n.answer=1;n.wave=.58
  next(10)
  assert.equal(gait.getZ(0),base)
  near(gait.getY(0),-1.58)
  n.answer=0;n.chat=.8
  next(10.3)
  assert.equal(gait.getZ(0),base)
  n.chat=0;n.down=1;n.fall=.63
  next(10.8)
  near(gait.getY(0),-3.63)
  assert.equal(gait.getZ(0),base)
  n.down=n.fall=0
  n.routine.mode=2
  n.routine.carry=3
  n.routine.start=13
  next(13)
  assert.equal(gait.getZ(0),base+2*11)
  n.routine={jog:true,carry:0,mode:0}
  n.speed=.5
  n.paused=false
  next(20)
  near(gait.getY(0),9.25)
  assert.equal(gait.getZ(0),base+2*12)
  n.residentId='8573003'
  next(21)
  assert.equal(gait.getZ(0),base)
})

test('低配和高配仍为六个角色批及一批接触阴影，远景原轮廓，无额外实例属性',t=>{
  const crowd=makeCrowd(260)
  t.after(()=>crowd.dispose())
  const walkers=Array.from({length:260},(_,i)=>({...passer(i%4,i%3),z:-1-i*.2}))
  for(const traffic of [0,1,2,3]){
    crowd.update(walkers,walkers.length,camera,{traffic,distance:traffic,effects:traffic},10)
    const meshes=crowd.group.children
    assert.equal(meshes.length,7)
    assert.equal(meshes[4].count+meshes[5].count,[2,4,7,10][traffic])
    for(const mesh of meshes.slice(0,6)){
      const attrs=mesh.geometry.attributes
      assert.ok(Object.keys(attrs).length+4<=15)
      const far=mesh===meshes[0]||mesh===meshes[1]
      assert.equal(!!mesh.material.defines?.SZ_COMMUTER,!far)
      const sample={...ShaderLib[mesh.material.isMeshStandardMaterial?'standard':'lambert'],uniforms:{}}
      mesh.material.onBeforeCompile(sample)
      assert.match(sample.vertexShader,/if\(aSlot==13\.\)/)
      assert.match(sample.vertexShader,/if\(aSlot==14\.\)/)
      assert.match(sample.vertexShader,/12\.\+item/)
      if(far)for(let k=0;k<mesh.count;k++)assert.ok(attrs.iGait.getZ(k)<=1)
    }
  }
})
