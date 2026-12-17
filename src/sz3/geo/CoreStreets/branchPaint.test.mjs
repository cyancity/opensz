import {after,test} from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {streetGeometry} from './geometry.js'
import {PAINT,arms,armPoint,branchStopDepth,mainPoint} from './layout.js'

const geometry=streetGeometry()
const paint=new Mesh(geometry.mark,new MeshBasicMaterial())
after(()=>{
  paint.material.dispose()
  for(const g of Object.values(geometry))g.dispose()
})

function painted([x,z],height=PAINT){
  const ray=new Raycaster(new Vector3(x,1,z),new Vector3(0,-1,0))
  return ray.intersectObject(paint).some(hit=>Math.abs(hit.point.y-height)<1e-5)
}

const third=arms(-1).find(j=>j.name==='中心三路')
test('中心三路北臂只保留向北离开丁字口的直箭',()=>{
  const center=branchStopDepth(third,-1)+7.4
  const probe=(u,v)=>painted(armPoint(third,-1,center+u,v))
  for(const u of [-2.25,0,2.25])assert.equal(probe(u,-1.96),false)
  assert.ok(probe(0,1.96))
  assert.ok(probe(2.25,1.96))
  assert.equal(probe(-2.25,1.96),false)
})

test('北侧白边线在中心三路两侧路缘处断开，南侧连续',()=>{
  const edge=(x,d)=>painted(mainPoint(x,d*12.53))
  for(const side of [-1,1]){
    const [x]=armPoint(third,-1,0,side*third.half)
    assert.ok(edge(x+side*.06,-1))
    assert.equal(edge(x-side*.06,-1),false)
    assert.ok(edge(x,1))
  }
  const [middle]=armPoint(third,-1,0)
  assert.equal(edge(middle,-1),false)
  assert.ok(edge(middle,1))
})

test('中心四路北行、五路南行、六路北行，单行停止线只在入向',()=>{
  const directions={'中心四路':-1,'中心五路':1,'中心六路':-1}
  for(const d of [-1,1])for(const j of arms(d)){
    if(j===third)continue
    const forward=d*directions[j.name],stop=branchStopDepth(j,d)
    assert.equal(painted(armPoint(j,d,stop,1),PAINT+.004),forward<0,j.name)
    for(const v of j.half>5?[-4.35,0,4.35]:[-1.83,1.83]){
      for(const s of [-1,1]){
        const tip=armPoint(j,d,stop+7.4+s*2.25,v)
        assert.equal(painted(tip),s===forward,j.name)
      }
    }
  }
})
