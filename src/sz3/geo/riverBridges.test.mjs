import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,CylinderGeometry,Mesh,MeshStandardMaterial,Raycaster,Vector3} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {BRIDGE_LIST,RIVERS} from '../../maps/streetGrid.js'
import {onAvenue} from '../avenue/axis.js'
import {parapet,riverBridges,sectionHeight,bridgeHeightAt} from './riverBridges.js'
import {addRiverBridges} from './riverModel.js'
import {streetFloorAt,playerFloorAt,cameraFloorAt} from './streetFloor.js'
import {Y} from './surfaceLevels.js'

const point=(b,u,v)=>[b.x+b.c*u+b.s*v,b.z-b.s*u+b.c*v]
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b)

test('十一座河桥保留原始投影，排除独立的深南大道，坡面与 22 处桥台共用采样',()=>{
  const list=BRIDGE_LIST.filter(b=>!onAvenue(b.x,b.z,3))
  assert.equal(list.length,11)
  assert.equal(list.length,riverBridges.length)
  for(const [i,b] of riverBridges.entries()){
    for(const key of ['x','z','yaw','w','len','road','river'])assert.equal(b[key],list[i][key])
    const {sections,half}=b
    assert.ok(sections.at(-1).y<Y.ground)
    assert.ok(sections[0].y<.32) // remains in the ordinary passenger height band
    for(let k=1;k<sections.length;k++){
      const a=sections[k-1],c=sections[k]
      const grade=(a.y-c.y)/(c.at-a.at)
      assert.ok(grade>0&&grade<=.0150001)
    }
    for(const side of [-1,1]){
      for(const u of [-b.w/4,0,b.w/4]){
        const at=v=>point(b,u,side*(half+v))
        const inside=playerFloorAt(...at(-.05),b.yaw)
        const outside=playerFloorAt(...at(.05),b.yaw)
        assert.ok(Math.abs(inside-outside)*5<.008)
        close(streetFloorAt(...at(0)),sectionHeight(b,half))
        assert.ok(outside>Y.curb)
        assert.equal(bridgeHeightAt(...at(b.apron+.001)),0)
        for(let k=-30;k<=30;k++){
          const [x,z]=at(k*.005),y=streetFloorAt(x,z)
          close(y,sectionHeight(b,half+k*.005))
          close(playerFloorAt(x,z,b.yaw),y)
          close(cameraFloorAt(x,z,y),y)
        }
      }
    }
  }
})

test('新洲河斜交桥的外边缘抵达河岸前，路面保持高于水位',()=>{
  const river=RIVERS.find(r=>r.name==='新洲河')
  const [[x],[end]]=river.pts
  assert.equal(x,end)
  let oblique=0
  for(const b of riverBridges.filter(b=>b.river===river.name)){
    let overhang=0
    for(const sign of [-1,1])for(const u of [-b.w/2,0,b.w/2]){
      const edge=x+Math.sign(b.s)*sign*river.width/2
      const at=(edge-b.x-u*b.c)/b.s
      overhang=Math.max(overhang,Math.abs(at)-b.half)
      assert.ok(sectionHeight(b,at)>=Y.water+.003999)
    }
    if(overhang>2)oblique++
  }
  assert.equal(oblique,2)
})

test('实际两桶合批网格逐断面射线验证桥面、桥底、水位、护栏和边线不悬空',t=>{
  const box=new BoxGeometry(),pier=new CylinderGeometry(.5,.5,1,10)
  const buckets={solid:[],metal:[]}
  addRiverBridges({add(kind,geo,matrix){buckets[kind].push(geo.clone().applyMatrix4(matrix))}},box,pier)
  const material=new MeshStandardMaterial()
  const meshes=Object.values(buckets).map(gs=>new Mesh(mergeGeometries(gs),material))
  t.after(()=>{
    for(const g of [...buckets.solid,...buckets.metal,box,pier,...meshes.map(m=>m.geometry)])g.dispose()
    material.dispose()
  })
  assert.ok(meshes.every(m=>m.geometry.attributes.position.count>0))
  assert.ok(meshes.reduce((sum,m)=>sum+m.geometry.attributes.position.count,0)<20000)
  const ray=new Raycaster()
  function height(b,u,v,up=false){
    const [x,z]=point(b,u,v)
    ray.set(new Vector3(x,up?Y.water:1,z),new Vector3(0,up?1:-1,0))
    const hit=ray.intersectObjects(meshes)[0]
    assert.ok(hit)
    return hit.point.y
  }
  for(const b of riverBridges){
    for(let i=-8;i<=8;i++){
      const v=(b.half-.001)*i/8,y=sectionHeight(b,v)
      close(height(b,0,v),y)
      // A side section avoids the two supporting piers.
      const under=height(b,.55,v,true)
      assert.ok(under>Y.water&&under<y)
      close(under,y-.024)
      for(const side of [-1,1]){
        const rail=side*(b.w/2-parapet.inset)
        close(height(b,rail,v),y+parapet.height)
        close(height(b,rail+.045*side,v),y+.115)
        close(height(b,rail-.17*side,v),y+.0022)
        close(height(b,side*b.w/4,v),y)
      }
    }
    for(const sign of [-1,1])for(let i=0;i<15;i++){
      const v=(b.half+i*b.apron/15)*sign
      const y=height(b,0,v)
      close(y,sectionHeight(b,v))
      assert.ok(streetFloorAt(...point(b,0,v))>=y-1e-6)
    }
  }
})
