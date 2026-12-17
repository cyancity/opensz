import test from 'node:test'
import assert from 'node:assert/strict'
import {File} from 'node:buffer'
import * as T from 'three'
import {FILE_LIMIT,LIBRARY_KEY,WORK_LIMIT,exportWork,installWork,parseWork,
  readLibrary,readWorkFile,removeWork,validatedWork} from './library.js'
import {getPreview,preview,project,testDriveModel} from './session.js'
import {prepareTrial} from './trial.js'
import demo from './demo-mod.json' with {type:'json'}
import garden from './examples/garden.json' with {type:'json'}
import port from './examples/port.json' with {type:'json'}

const grant={consent:true}
const anchor={x:20,z:11,yaw:0}
const findSpace=()=>({x:10,z:12,yaw:0})
const trial={...grant,anchor,findSpace}
const asFile=(data,name='sample.json')=>new File([data],name,{type:'application/json'})
const save='opensz-save-v1',role=save+':player'
const snapshot=JSON.stringify({money:200,carId:'kept',task:{id:'task',index:2},layout:['studio']})

function storage(){
  const records=new Map([[save,snapshot],[role,snapshot]])
  const touched=[]
  return {
    getItem(k){touched.push(k);return records.get(k)??null},
    setItem(k,value){touched.push(k);records.set(k,value)},
    removeItem(k){touched.push(k);records.delete(k)},
    verify(){
      assert.ok(touched.length)
      assert.ok(touched.every(k=>k===LIBRARY_KEY))
      assert.equal(records.get(save),snapshot)
      assert.equal(records.get(role),snapshot)
    }
  }
}

test('API 1 examples roundtrip through UTF-8 files with all permissions and versions intact',async()=>{
  for(const work of [demo,garden,port]){
    const text=exportWork(work)
    assert.ok(Buffer.byteLength(text)<=FILE_LIMIT)
    assert.deepEqual(await readWorkFile(asFile(text)),validatedWork(work))
    assert.deepEqual(await readWorkFile(asFile('\uFEFF'+text,'工作坊.JSON')),validatedWork(work))
  }
  assert.deepEqual(garden.permissions,['scene','missions'])
  assert.ok(port.vehicles.length>1)
  assert.ok(port.missions.length>1)
})

test('reject unreadable files before installation and never parse a file over the UTF-8 limit',async()=>{
  let read=false
  await assert.rejects(readWorkFile({name:'large.json',size:FILE_LIMIT+1,
    async arrayBuffer(){read=true;return new ArrayBuffer(0)}}),/128 KiB/)
  assert.equal(read,false)
  await assert.rejects(readWorkFile(asFile(exportWork(demo),'example.js')),/\.json/)
  await assert.rejects(readWorkFile(asFile(new Uint8Array([255]))),/UTF-8/)
  assert.throws(()=>parseWork('字'.repeat(44000)),/128 KiB/)
  assert.throws(()=>parseWork('[]'),/普通对象/)
  assert.throws(()=>parseWork('not json'),/JSON/)
})

test('only separate explicit consent commits installation, restoration never starts a trial',()=>{
  const db=storage()
  for(const consent of [false,'yes',1,undefined]){
    assert.throws(()=>installWork(db,demo,{consent}),/同意/)
    assert.throws(()=>prepareTrial(demo,{...trial,consent}),/授权/)
  }
  assert.equal(db.getItem(LIBRARY_KEY),null)
  const item=installWork(db,garden,grant).items[0]
  assert.equal(getPreview(),null)
  assert.deepEqual(Object.keys(JSON.parse(db.getItem(LIBRARY_KEY))),['version','items'])
  const restored=readLibrary(db)
  assert.deepEqual(restored.items,[item])
  assert.notEqual(restored.items[0],item)
  assert.equal(getPreview(),null)
  const t=prepareTrial(restored.items[0],trial)
  assert.equal(t.vehicle,undefined)
  assert.equal(t.step,0)
  preview(t)
  try{
    getPreview().step++
    assert.deepEqual(readLibrary(db).items,[item])
    assert.deepEqual(project(t.mission.steps[0],t.anchor),{x:20-.91/5,z:11-5.53/5})
  }finally{preview(null)}
  assert.deepEqual(readLibrary(db).items,[item])
  assert.throws(()=>removeWork(db,item),/确认/)
  removeWork(db,item,grant)
  assert.equal(db.getItem(LIBRARY_KEY),null)
  db.verify()
})

test('replacement requires the original consent snapshot and stale removal cannot delete a newer copy',()=>{
  const db=storage()
  const old=installWork(db,demo,grant).items[0]
  installWork(db,garden,grant)
  const changed={...port,id:demo.id}
  assert.throws(()=>installWork(db,changed,grant),/变更/)
  const next=installWork(db,changed,{...grant,replace:old})
  assert.deepEqual(next.items,[validatedWork(changed),validatedWork(garden)])
  assert.throws(()=>removeWork(db,old,grant),/变更/)
  assert.throws(()=>installWork(db,demo,{...grant,replace:old}),/变更/)
  assert.equal(removeWork(db,changed,grant).items[0].id,garden.id)
  assert.throws(()=>installWork(db,demo,{...grant,replace:old}),/变更/)
  db.verify()
})

test('reject forged permission, script, external model, reward and future version at every boundary',()=>{
  const db=storage()
  const rejected=[
    {...demo,permissions:['vehicles','scene','missions','network']},
    {...demo,permissions:['vehicles']},{...demo,script:'alert(1)'},{...demo,api:2},
    {...demo,vehicles:[{...demo.vehicles[0],model:'private.glb'}]},
    {...demo,missions:[{...demo.missions[0],reward:30000}]},
    {...demo,objects:[{...demo.objects[0],src:'file.js'}]},
    {api:1,id:'empty',permissions:[],title:'空白'},
  ]
  for(const item of rejected){
    assert.throws(()=>parseWork(JSON.stringify(item)))
    assert.throws(()=>exportWork(item))
    assert.throws(()=>installWork(db,item,grant))
    assert.throws(()=>prepareTrial(item,trial))
  }
  const raw=JSON.stringify({version:1,items:[...rejected,garden,garden]})
  db.setItem(LIBRARY_KEY,raw)
  const lib=readLibrary(db)
  assert.deepEqual(lib.items,[validatedWork(garden)])
  assert.ok(lib.warning)
  assert.equal(db.getItem(LIBRARY_KEY),raw)
  assert.equal(getPreview(),null)
  db.verify()
})

test('corrupt, unsupported, quota-limited and disabled storage keep old data and allow one-off use',()=>{
  const db=storage()
  for(const raw of ['{','null','{"version":2,"items":[]}','{"version":1,"items":[],"run":true}']){
    db.setItem(LIBRARY_KEY,raw)
    assert.ok(readLibrary(db).error)
    assert.throws(()=>installWork(db,demo,grant),/保留原数据/)
    assert.equal(db.getItem(LIBRARY_KEY),raw)
  }
  db.removeItem(LIBRARY_KEY)
  installWork(db,garden,grant)
  const old=db.getItem(LIBRARY_KEY)
  db.setItem=()=>{throw Error('quota')}
  assert.throws(()=>installWork(db,demo,grant),/存储/)
  assert.equal(db.getItem(LIBRARY_KEY),old)
  assert.ok(readLibrary(null).error)
  assert.throws(()=>installWork(null,demo,grant),/存储/)
  assert.equal(prepareTrial(garden,trial).mod.id,garden.id)
  db.verify()
})

test('the work count and the aggregate storage budget are independently bounded',()=>{
  const db=storage()
  for(let i=0;i<WORK_LIMIT;i++)installWork(db,{...garden,id:'garden-'+i},grant)
  assert.throws(()=>installWork(db,port,grant),/最多/)
  assert.equal(readLibrary(db).items.length,WORK_LIMIT)
  db.removeItem(LIBRARY_KEY)
  const steps=Array(16).fill({x:0,z:-4,text:'路'.repeat(120)})
  const missions=Array(8).fill({title:'测试',steps})
  const big={api:1,title:'容量',permissions:['missions'],missions}
  let i=0
  assert.throws(()=>{
    for(;i<WORK_LIMIT;i++)installWork(db,{...big,id:'work-'+i},grant)
  },/512 KiB/)
  assert.ok(i>0&&i<WORK_LIMIT)
  assert.equal(readLibrary(db).items.length,i)
  db.verify()
})

test('vehicle trials use only public sources, render the selected paint and expose no private metadata',()=>{
  for(const work of [demo,port])for(const [i,row] of work.vehicles.entries()){
    const t=prepareTrial(work,{...trial,car:i,mission:i})
    const {model}=t.vehicle
    assert.equal(model.id,'mod-'+row.id)
    assert.equal(model.owner,null)
    assert.equal(model.invincible,false)
    assert.equal(model.hero,false)
    if(row.model==='suv')assert.equal(model.brand,'城市系列')
    assert.equal(t.mission.title,work.missions[i].title)
    const paint=new T.Color(row.paint)
    const mesh=model.build(T)
    let matches=0
    mesh.traverse(o=>{
      if(o.material?.color?.equals(paint))matches++
      o.geometry?.dispose()
      for(const mat of [o.material].flat())mat?.dispose()
    })
    assert.ok(matches>0)
  }
  const privateSource={id:'gpt-992-gt3',owner:'private'}
  assert.throws(()=>testDriveModel(demo.vehicles[0],[privateSource]),/车型槽/)
  assert.throws(()=>prepareTrial(port,{...trial,car:49}),/重新选择/)
  assert.throws(()=>prepareTrial(port,{...trial,findSpace:()=>null}),/空车位/)
  const custom={...port,vehicles:[{...port.vehicles[1],model:'custom-1'}]}
  assert.throws(()=>prepareTrial(custom,trial),/车型槽/)
  assert.equal(getPreview(),null)
})
