import test from 'node:test'
import assert from 'node:assert/strict'
import { frameTerraceWalk, cafeAccess, cafeTables, gardens, guide, roofView, terraceAction, terraceMove, terraceSpawn, terraceCountdown, terraceKey } from './terrace.js'
import { parseRoofLayout, openRoofBundle } from './roofLayout.js'
import { makeRoofObjects, disposeRoof } from './roof.js'

const free={paid:false}, paid={paid:true}
const sample=()=>({
  kind:'roof-layout', version:1, slots:[[6,2,0]], panel:null, lift:null,
  boxes:[['frame',4,1,1,1,2,.1,0]], discs:[], rings:[], pools:[],
  signs:[['Example','Test','#223344',4,1,1.1,1,.5]]
})

test('old stage links cannot auto-open an exhibit or a local package',()=>{
  for(const view of [null,'','stage','lift','inside','detail','local','unknown'])
    assert.equal(roofView(view),'walk')
  for(const view of ['walk','plot','city'])assert.equal(roofView(view),view)
  assert.equal(terraceAction(terraceSpawn(),free).type,'city')
})

test('暂停驾驶只显示倒计时，天台正常行走、复位、点单、入座和起身',()=>{
  const now=1_800_000_000_000,until=now+300000
  const state={law:{lockedUntil:until,reason:'pedestrian'},appearance:{height:180}}
  assert.equal(terraceCountdown(state,now),'撞到行人 · 暂停驾驶 05:00')
  assert.match(terraceCountdown(state,until-1),/00:01/)
  assert.equal(terraceCountdown(state,until),'')
  const p=terraceSpawn(),start=p.z
  terraceKey(p,'KeyW',state)
  const camera={position:{set(){}}},look={set(){}}
  frameTerraceWalk(camera,look,{walk:p},{x:0,y:0},.1,state,free,assert.fail)
  assert.ok(p.z<start)
  assert.ok(p.keys.has('KeyW'))
  terraceKey(p,'KeyA',{...state,panel:'display'})
  assert.equal(p.keys.size,0)
  assert.equal(terraceAction({x:15.6,z:-1},free).type,'coffee')
  const [x,z]=cafeTables[0]
  Object.assign(p,{x,z:z-1.95})
  assert.notEqual(terraceAction(p,free).type,'sit')
  const action=terraceAction(p,paid)
  assert.equal(action.type,'sit')
  p.seat=action.seat
  terraceKey(p,'KeyW',state)
  assert.equal(p.keys.size,0)
  assert.equal(terraceAction(p,paid).type,'stand')
  assert.equal(terraceSpawn().seat,null)
  assert.equal(terraceSpawn().z,start)
})

test('the initial walk reaches the glass rail and cannot leave the roof',()=>{
  const p=terraceSpawn()
  const message=terraceMove(p,26*Math.sin(p.yaw),-26*Math.cos(p.yaw),free)
  assert.equal(message,'')
  assert.ok(p.z< -15.2 && p.z>= -15.48)
  const edge={x:0,z:-14}
  terraceMove(edge,-32,0,free)
  assert.ok(edge.x< -21.2 && edge.x>=-21.45)
  terraceMove(edge,0,42,free)
  assert.ok(edge.z>15.2 && edge.z<=15.48)
})

test('the guide and every flowerbed collide, and both seats on each bench are free',()=>{
  const atBoard={x:guide.x,z:guide.z+2}
  terraceMove(atBoard,0,-4,free)
  assert.ok(atBoard.z>guide.z && atBoard.z<guide.z+1)
  for(const [x,z,width,side=-1] of gardens) {
    for(const direction of [-1,1]){
      const p={x:x+direction*width*.21,z:z+side*3}
      terraceMove(p,0,-side*5,free)
      assert.ok((p.z-z)*side>1.45)
      const result=terraceAction(p,free)
      assert.equal(result.type,'sit')
      assert.equal(result.seat.x,p.x)
      assert.equal(terraceAction({...p,seat:result.seat},free).type,'stand')
    }
    const behind={x,z:z-side*1.2}
    terraceMove(behind,0,side*2,free)
    assert.ok((behind.z-z)*side<0)
    assert.notEqual(terraceAction(behind,free).type,'sit')
  }
})

test('coffee seats keep their pass rule without charging visitors on the public deck',()=>{
  const counter={x:15.6,z:1}
  terraceMove(counter,0,-7,free)
  assert.equal(terraceAction(counter,free).type,'coffee')
  assert.ok(counter.z> -2.4)
  assert.notEqual(terraceAction({x:15.6,z:-7},free).type,'coffee')
  assert.ok(cafeAccess(14,6,free))
  assert.equal(cafeAccess(14,6,paid),'')
  assert.equal(cafeAccess(0,6,free),'')
  for(const [x,z] of cafeTables){
    const p={x,z:z-1.95}
    assert.equal(terraceAction(p,paid).type,'sit')
    assert.notEqual(terraceAction(p,free).type,'sit')
  }
})

test('roof data is local to one selection, separated from the vehicle manifest',async()=>{
  const model=new File(['model'],'model.glb'),manifest=new File(['manifest'],'pack.json')
  const local=new File([JSON.stringify(sample())],'roof.json')
  const cars=[{id:'test'}]
  const first=await openRoofBundle([local,model,manifest],async files=>{
    assert.deepEqual(files,[model,manifest])
    return cars
  })
  assert.deepEqual(first,{layout:sample(),cars})
  const second=await openRoofBundle([model],async()=>cars)
  assert.equal(second.layout,null)
  let calls=0
  const read=async()=>{calls++;return cars}
  await assert.rejects(openRoofBundle([local],read))
  await assert.rejects(openRoofBundle([model,local,local],read))
  await assert.rejects(openRoofBundle([model,new File([' '.repeat(32769)],'roof.json')],read))
  await assert.rejects(openRoofBundle([model,new File(['{}'],'roof.json')],read))
  assert.equal(calls,0)
})

test('local geometry is restricted to bounded primitives, plain labels and palette keys',()=>{
  for(const bad of [
    {...sample(),kind:'other'}, {...sample(),version:2}, {...sample(),url:'data:image/png,'},
    {...sample(),slots:[[23,0,0]]}, {...sample(),lift:0}, {...sample(),panel:[0,0,0,0,1]},
    {...sample(),boxes:[['unknown',0,0,0,1,1,1,0]]},
    {...sample(),boxes:Array(257).fill(sample().boxes[0])},
    {...sample(),signs:[['<script>','','#ffffff',1,1,1,1,1]]},
    {...sample(),rings:[['gold',.2,.3,0]]}, {...sample(),discs:[['gold',0,0,0,-1,1,2]]}
  ])assert.throws(()=>parseRoofLayout(JSON.stringify(bad)))
  for(const text of ['null','{','[]',JSON.stringify(sample()).replace('"lift":null','"lift":1e999')])
    assert.throws(()=>parseRoofLayout(text))
})

test('public geometry ignores local decorations, uses few draw calls and frees GPU resources',t=>{
  const labels=[]
  const ctx=new Proxy({fillText:value=>labels.push(value)},{
    get:(obj,key)=>obj[key]||(()=>({addColorStop(){}}))
  })
  const previous=globalThis.document
  t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  for(const [show,layout,title] of [[false,sample(),'福田城市导览'],[true,null,null],[true,sample(),'Example'],[false,null,'福田城市导览']]){
    labels.length=0
    const scene=makeRoofObjects(show,layout)
    assert.equal(labels.includes('Example'),title==='Example')
    assert.equal(labels.includes('福田城市导览'),title==='福田城市导览')
    assert.ok(scene.children.length>0 && scene.children.length<=18)
    let disposed=0,expected=0
    for(const mesh of scene.children){
      const geo=mesh.geometry
      geo.computeBoundingSphere()
      assert.ok(Number.isFinite(geo.boundingSphere.radius))
      for(const resource of [geo,mesh.material,mesh.material.map].filter(Boolean)){
        expected++
        resource.addEventListener('dispose',()=>disposed++)
      }
    }
    disposeRoof(scene)
    assert.equal(disposed,expected)
  }
})
