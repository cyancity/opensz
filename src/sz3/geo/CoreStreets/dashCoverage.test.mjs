import assert from 'node:assert/strict'
import {after,test} from 'node:test'
import {MeshStandardMaterial,ShaderLib,Texture} from 'three'
import {installDashCoverage,dashSpec} from './dashCoverage.js'
import {streetGeometry} from './geometry.js'
import {arms,armPoint,branchStopDepth,depth,PAINT} from './layout.js'

const original=streetGeometry(),filtered=streetGeometry({filterDashes:true})
const caps={isWebGL2:true,precision:'highp'}
const eligible=[-1,1].flatMap(d=>arms(d).filter(j=>j.through).map(j=>{
  const start=branchStopDepth(j,d)+(j.direction===-d?16:0)
  const len=depth(j,d),end=len-4
  return {j,d,start,len,end,tag:Math.fround(start-end)}
}))
after(()=>{
  for(const group of [original,filtered])for(const g of Object.values(group))g.dispose()
})

test('无高精度 WebGL2、插画材质、关闭对照和非目标纹理均保留原始几何路径',()=>{
  const source=ShaderLib.standard.fragmentShader
  const texture=new Texture()
  texture.name='street-asphalt'
  for(const [cap,style,enabled,map,vertexColors] of [
    [null], [{...caps,isWebGL2:false}], [{...caps,precision:'mediump'}],[caps,'toon'],
    [caps,'toonpbr',false],[caps,'wet',true,null],[caps,'pbr',true,texture,false],
  ]){
    const m=new MeshStandardMaterial({map:map===undefined?texture:map,vertexColors:vertexColors??true})
    const before=m.onBeforeCompile,key=m.customProgramCacheKey()
    assert.equal(installDashCoverage(m,cap,style,enabled),false)
    assert.equal(m.onBeforeCompile,before)
    assert.equal(m.customProgramCacheKey(),key)
    m.dispose()
  }
  for(const style of [undefined,'pbr','wet','toonpbr']){
    const m=new MeshStandardMaterial({map:texture,vertexColors:true})
    const shader={fragmentShader:source},key=m.customProgramCacheKey()
    assert.equal(installDashCoverage(m,caps,style),true)
    assert.equal(installDashCoverage(m,caps,style),false)
    m.onBeforeCompile(shader)
    const text=shader.fragmentShader
    assert.notEqual(m.customProgramCacheKey(),key)
    assert.equal(text.match(/#include <map_fragment>/g)?.length,1)
    assert.equal(text.match(/\btexture\w*\s*\(/g)?.length??0,source.match(/\btexture\w*\s*\(/g)?.length??0)
    assert.ok(text.includes('dFdx(vColor.rg)')&&text.includes('dFdy(vColor.rg)'))
    assert.ok(text.indexOf('dFdy(vColor.rg)')<text.indexOf('if(vColor.b<0.0)'))
    assert.ok(text.includes('floor(szBounds*0.125)')&&text.includes('szCycle*8.0'))
    assert.ok(text.includes('szLength*szCross')&&text.includes('min(szSpan.x,0.15)'))
    assert.equal(m.map,texture)
    m.dispose()
  }
  texture.dispose()
})

function eachDash(callback){
  for(const arm of eligible){
    for(let a=arm.start;a<arm.end;a+=8)
      for(const side of [-1,1])callback(arm,a,Math.min(arm.end,a+3.3),side*arm.j.half/3)
  }
}
const key=([x,z])=>Math.fround(x)+','+Math.fround(z)

test('只撤掉四臂的 100 段虚线，保留所有其它标线、路缘和四批网格',()=>{
  const removed=new Set()
  eachDash(({j,d},a,b,m)=>{
    for(const t of [a,b])for(const w of [-.075,.075])removed.add(key(armPoint(j,d,t,m+w)))
  })
  assert.equal(removed.size,400)
  assert.deepEqual(Object.keys(filtered),['road','walk','mark','detail'])
  for(const group of ['road','walk','detail']){
    const a=original[group],b=filtered[group]
    assert.deepEqual(a.index.array,b.index.array)
    assert.deepEqual(Object.keys(a.attributes),Object.keys(b.attributes))
    for(const field of Object.keys(a.attributes)){
      if(group==='road'&&field==='color')continue
      assert.deepEqual(a.attributes[field].array,b.attributes[field].array)
    }
  }
  const a=original.mark,b=filtered.mark
  assert.equal(a.index.count-b.index.count,200*3)
  const p=a.attributes.position
  let n=0
  for(let i=0;i<p.count;i++){
    if(p.getY(i)===Math.fround(PAINT)&&removed.delete(key([p.getX(i),p.getZ(i)])))continue
    for(const field of Object.keys(a.attributes)){
      const from=a.attributes[field],to=b.attributes[field]
      for(let h=0;h<from.itemSize;h++)assert.equal(from.array[i*from.itemSize+h],to.array[n*to.itemSize+h])
    }
    n++
  }
  assert.equal(n,b.attributes.position.count)
  assert.equal(removed.size,0)
})

test('在真实沥青三角形上插值得到左右虚线，保留收尾、方向和贴地宽度',()=>{
  const {position:p,color:c}=filtered.road.attributes
  const strips=new Map(eligible.map(arm=>[arm.tag,[]]))
  const base=original.road.attributes.color
  for(let i=0;i<c.count;i++){
    if(c.getZ(i)>=0){
      for(let a=0;a<3;a++)assert.equal(c.array[i*3+a],base.array[i*3+a])
      continue
    }
    if(i%4!==0)continue
    const tag=c.getZ(i)
    for(let k=0;k<4;k++){
      assert.equal(c.getZ(i+k),tag)
      assert.equal(c.getX(i+k),k===0||k===3?-7:7)
    }
    strips.get(tag).push(i)
  }
  assert.equal(strips.size,4)
  assert.equal([...strips.values()].flat().length,166)
  for(const {tag,len} of eligible)assert.equal(strips.get(tag).length,Math.ceil(len/3))
  let checked=0
  eachDash(({tag,len,start,j,d},a,b,m)=>{
    const rows=strips.get(tag)
    for(let k=0;k<=10;k++)for(const w of [-.075,0,.075]){
      const t=a+(b-a)*k/10,i=rows[Math.floor(t/len*rows.length)]
      const u=(t-start-c.getY(i))/(c.getY(i+3)-c.getY(i))
      const v=(m+w-c.getX(i))/(c.getX(i+1)-c.getX(i))
      assert.ok(u>=-1e-5&&u<=1.00001)
      // Batch.quad 以 0→2 为对角线。根据真正的顶点色反算两三角形上的位置。
      const interp=(a,b,c,d)=>u<=v?a+(b-a)*v+(c-b)*u:a+(d-a)*u+(c-d)*v
      const [x,z]=[0,2].map(axis=>interp(...[0,1,2,3].map(n=>p.array[(i+n)*3+axis])))
      const from=armPoint(j,d,a,m+w),to=armPoint(j,d,b,m+w)
      const [refX,refZ]=from.map((q,l)=>q+(to[l]-q)*k/10)
      assert.ok(Math.abs(x-refX)<.002&&Math.abs(z-refZ)<.011,j.name)
      checked++
    }
  })
  assert.equal(checked,3300)
})

test('解析盒覆盖保留亚像素线宽、停止区留白和不足整段的收尾',()=>{
  assert.deepEqual(dashSpec,{half:7,width:.15,paint:3.3,period:8,color:'#f1f2ec'})
  const span=(v,s,total)=>{
    const integral=t=>{
      const x=Math.min(total,Math.max(0,t)),n=Math.floor(x*.125)
      return n*3.3+Math.min(x-n*8,3.3)
    }
    return (integral(v+s/2)-integral(v-s/2))/s
  }
  const cross=(v,s)=>Math.max(0,Math.min(s,.15,.5*s+.075-Math.abs(v)))/s
  for(const {start,end} of eligible){
    const total=end-start
    for(const w of [.001,.09,.45,1,5,13,44])for(let n=-3;n<total+3;n+=.137){
      let length=0
      for(let a=0;a<total;a+=8)length+=Math.max(0,Math.min(n+w/2,a+3.3,total)-Math.max(n-w/2,a))
      assert.ok(Math.abs(length/w-span(n,w,total))<1e-9)
    }
  }
  for(const w of [.001,.02,.1,.34,.7,1.3])for(let k=0;k<=100;k++){
    let weight=0
    for(let i=-80;i<80;i++)weight+=cross((i+k/100)*w,w)
    assert.ok(Math.abs(weight*w-.15)<1e-8)
  }
})
