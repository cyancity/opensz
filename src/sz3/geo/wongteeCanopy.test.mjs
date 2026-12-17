import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Triangle,Vector3} from 'three'
import {Batch} from './mallMesh.js'
import {fourSeasonsGeometry} from './fourSeasonsGeometry.js'
import {tree} from './wongteeGeometry.js'
import {hotelCanopy,hotelTrees} from './wongteeLayout.js'

test('四季酒店树木三角面与主雨棚及其外扩 12 cm 的范围均不相交',()=>{
  const hotel=fourSeasonsGeometry({},tree)
  const {x,z,w,d}=hotelCanopy
  const roof=new Box3().setFromCenterAndSize(new Vector3(x,5.877,z),new Vector3(w,.65,d))
  const clearance=roof.clone().expandByScalar(.12)
  const {index,attributes:{position}}=hotel.greens
  const face=new Triangle()
  let hits=0,near=0
  for(let i=0;i<index.count;i+=3){
    face.setFromAttributeAndIndices(position,index.getX(i),index.getX(i+1),index.getX(i+2))
    if(clearance.intersectsTriangle(face)){
      near++
      if(roof.intersectsTriangle(face))hits++
    }
  }
  for(const g of Object.values(hotel))g.dispose()
  assert.deepEqual({hits,near},{hits:0,near:0})
})

test('仅修剪雨棚西北角树的南侧枝叶，保留树干、相邻树及合批属性',()=>{
  const row=new Batch(),reference=new Batch()
  for(const [i,[x,z]] of hotelTrees.slice(0,3).entries()){
    const start=row.p.length
    const h=7.65+.6*Math.sin(z),args=[.4,z,h,x+z,true]
    tree(row,x,...args)
    // 同种子横移一米生成未经修剪的对照树。
    tree(reference,x+1,...args)
    let shorter=0
    for(let k=start;k<row.p.length;k+=3){
      const y=reference.p[k+1],south=reference.p[k+2]-z
      assert.ok(Math.abs(row.p[k]+1-reference.p[k])<1e-9)
      assert.equal(row.p[k+1],y)
      if(i===1 && y>2 && y!==.4+h*.78 && south>0){
        assert.ok(row.p[k+2]>z && row.p[k+2]<reference.p[k+2])
        shorter++
      }else assert.equal(row.p[k+2],reference.p[k+2])
    }
    assert.equal(shorter>0,i===1)
  }
  for(const key of ['i','c','uv'])assert.deepEqual(row[key],reference[key])
})
