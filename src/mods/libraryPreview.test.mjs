import test from 'node:test'
import assert from 'node:assert/strict'
import {getEventListeners} from 'node:events'
import {drive,emitDrive} from '../drive/store.js'
import {LIBRARY_KEY,installWork,removeWork,readLibrary} from './library.js'
import {getPreview,preview,streetTrialVehicle} from './session.js'
import {prepareTrial,watchLibraryPreview} from './trial.js'
import demo from './demo-mod.json' with {type:'json'}
import garden from './examples/garden.json' with {type:'json'}

const consent={consent:true}
const options={...consent,anchor:{x:4,z:1,yaw:0},findSpace:()=>({x:5,z:2,yaw:0})}
const revision=work=>({...work,objects:work.objects.map((o,i)=>i?o:{...o,x:o.x+1})})

function page(t,work=garden,source='library'){
  const target=new EventTarget(),messages=[],keys=[],cleanups=[]
  let raw=null,writes=0
  const storage={
    getItem(key){keys.push(key);return raw},
    setItem(key,value){keys.push(key);writes++;raw=value},
    removeItem(key){this.setItem(key,null)}
  }
  const [original]=installWork(storage,work,consent).items
  const trial=prepareTrial(original,{...options,source})
  const before={mode:drive.mode,vehicle:drive.vehicle}
  preview(trial)
  t.after(()=>{
    for(const cleanup of cleanups)cleanup()
    preview(null)
    Object.assign(drive,before)
    assert.ok(keys.every(key=>key===LIBRARY_KEY))
  })
  function mount(){
    const cleanup=watchLibraryPreview(getPreview(),{storage,target,notify:text=>messages.push(text)})
    if(cleanup)cleanups.push(cleanup)
    return cleanup
  }
  function changed(key=LIBRARY_KEY,storageArea=storage){
    target.dispatchEvent(Object.assign(new Event('storage'),{key,storageArea}))
  }
  function unbound(){
    for(const name of ['storage','pageshow'])assert.equal(getEventListeners(target,name).length,0)
  }
  return {target,storage,trial,messages,mount,changed,unbound,writes:()=>writes,reads:()=>keys.length-writes,
    replace:()=>installWork(storage,revision(original),{...consent,replace:original}),
    remove:()=>removeWork(storage,original,consent)}
}

test('关闭编辑器后移除共享库作品，旧预览结束一次，重新安装也不启动',t=>{
  const p=page(t)
  p.mount()
  p.trial.step++
  p.remove()
  p.changed()
  assert.equal(getPreview(),null)
  assert.match(p.messages[0],/已移除.*停用/)
  p.unbound()
  installWork(p.storage,garden,consent)
  p.changed()
  assert.equal(getPreview(),null)
  assert.equal(p.messages.length,1)
  assert.equal(p.writes(),3)
})

test('同编号同标题首次替换只改坐标，也立即停用，不授权新版',t=>{
  const p=page(t)
  p.mount()
  p.replace()
  p.changed()
  assert.equal(getPreview(),null)
  assert.match(p.messages[0],/已更新.*停用/)
  assert.deepEqual(readLibrary(p.storage).items,[revision(p.trial.mod)])
  assert.equal(p.writes(),2)
})

test('首次监听前已经替换，挂载即复查',t=>{
  const p=page(t)
  p.replace()
  p.mount()
  assert.equal(getPreview(),null)
  p.unbound()
})

test('只授权场景和任务时保留完整比对依据，车辆改色也要重新确认',t=>{
  const p=page(t,demo)
  const mod=p.trial.mod
  const scene=prepareTrial({...mod,vehicles:[],permissions:['scene','missions']},{...options,source:'library'})
  preview({...scene,mod})
  p.mount()
  assert.equal(getPreview().vehicle,undefined)
  installWork(p.storage,{...mod,vehicles:[{...mod.vehicles[0],paint:'#432100'}]},{...consent,replace:mod})
  p.changed()
  assert.equal(getPreview(),null)
  assert.match(p.messages[0],/已更新/)
})

for(const source of ['file','examples']){
  test(source+' 与已安装作品完全相同，移除或更新不影响独立试玩',t=>{
    const p=page(t,demo,source)
    p.mount()
    p.unbound()
    p.remove()
    p.changed()
    installWork(p.storage,revision(demo),consent)
    p.changed()
    p.changed(null)
    assert.equal(getPreview(),p.trial)
    assert.deepEqual(p.messages,[])
  })
}

test('其他作品、角色键、其他存储区和过期事件不能撤销当前授权',t=>{
  const p=page(t)
  p.mount()
  const reads=p.reads()
  p.changed('opensz-save-v1')
  p.changed(LIBRARY_KEY,{})
  p.changed(null,{})
  assert.equal(p.reads(),reads)
  installWork(p.storage,{...demo,title:garden.title},consent)
  p.changed()
  p.target.dispatchEvent(Object.assign(new Event('storage'),{key:LIBRARY_KEY,newValue:null}))
  assert.equal(getPreview(),p.trial)
  assert.deepEqual(p.messages,[])
  p.storage.removeItem(LIBRARY_KEY)
  p.changed(null)
  assert.equal(getPreview(),null)
})

test('恢复页面复核损坏的库，不回写作品或角色存档',t=>{
  const p=page(t)
  p.mount()
  p.storage.setItem(LIBRARY_KEY,'{')
  p.target.dispatchEvent(new Event('pageshow'))
  assert.equal(getPreview(),null)
  assert.match(p.messages[0],/无法核对/)
  assert.equal(p.storage.getItem(LIBRARY_KEY),'{')
  assert.equal(p.writes(),2)
})

test('驾驶时锁定退出，车队和旧车保留到真正下车，原版恢复也不续玩',t=>{
  const p=page(t,demo)
  const off=p.mount()
  const car={model:p.trial.vehicle.model,speed:17}
  Object.assign(drive,{mode:'drive',vehicle:car})
  p.replace()
  p.changed()
  const pending=getPreview()
  assert.match(pending.ending,/更新/)
  assert.equal(streetTrialVehicle(pending),p.trial.vehicle)
  assert.equal(drive.vehicle,car)
  assert.equal(car.speed,17)
  off()
  p.unbound()
  installWork(p.storage,demo,{...consent,replace:revision(demo)})
  p.mount()
  p.changed()
  car.speed=0
  emitDrive()
  assert.equal(getPreview(),pending)
  drive.mode='walk'
  emitDrive()
  assert.equal(getPreview(),pending)
  drive.mode='drive'
  drive.vehicle=null
  emitDrive()
  assert.equal(getPreview(),pending)
  assert.deepEqual(p.messages,[])
  drive.mode='walk'
  emitDrive()
  emitDrive()
  assert.equal(getPreview(),null)
  assert.equal(p.messages.length,1)
  p.unbound()
})

test('驾驶普通车时卸载监听，下车事件不再处理，重新挂载才结束',t=>{
  const p=page(t,demo)
  const off=p.mount()
  const car=Object.freeze({id:'ordinary',speed:8})
  Object.assign(drive,{mode:'drive',vehicle:car})
  p.remove()
  p.changed()
  const pending=getPreview()
  assert.equal(drive.vehicle,car)
  assert.equal(pending.vehicle,p.trial.vehicle)
  off()
  p.unbound()
  Object.assign(drive,{mode:'walk',vehicle:null})
  emitDrive()
  assert.equal(getPreview(),pending)
  p.mount()
  assert.equal(getPreview(),null)
  assert.equal(p.messages.length,1)
})

test('旧的下车回调和存储事件不能清掉新会话',t=>{
  const p=page(t,demo)
  p.mount()
  Object.assign(drive,{mode:'drive',vehicle:{id:'ordinary'}})
  p.remove()
  p.changed()
  const fresh=prepareTrial(demo,options)
  Object.assign(drive,{mode:'walk',vehicle:null})
  preview(fresh)
  emitDrive()
  p.changed(null)
  assert.equal(getPreview(),fresh)
  assert.deepEqual(p.messages,[])
})
