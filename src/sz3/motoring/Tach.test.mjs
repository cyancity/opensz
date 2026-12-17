import test from 'node:test'
import assert from 'node:assert/strict'
import {VEHICLE_SPECS,specFor} from '../../drive/powertrain.js'
import {drive} from '../../drive/store.js'
import {impactVehicle,serviceVehicle} from '../carCondition.js'
import {gearLabel,readTach,slideLabel,watchInstruments} from './Tach.js'

test('每款街车和摩托各用自身红线，电车只显示驱动请求',()=>{
  const reading={}
  for(const spec of Object.values(VEHICLE_SPECS)){
    const v={spec,condition:100,throttle:.43,gear:1,engineRpm:spec.idle}
    assert.equal(gearLabel(v),spec.electric?'D':'D1')
    v.manual=true
    assert.equal(gearLabel(v),spec.electric?'D':'M1')
    for(const level of [0,.28,.919,.92,.999,1,1.4]){
      v.engineRpm=level*spec.redline
      assert.equal(readTach(v,reading),reading)
      if(spec.electric){
        assert.deepEqual(reading,{value:'43%',tenths:430,red:false,launch:''})
      }else{
        assert.equal(reading.value,String(Math.round(v.engineRpm/10)*10))
        assert.equal(reading.tenths,Math.round(Math.min(1,level)*1000))
        assert.equal(reading.red,level>=.92,spec.id)
      }
    }
    v.condition=0
    assert.equal(readTach(v,reading).value,spec.electric?'0%':'0')
    assert.equal(reading.red,false)
    v.gear=-1
    assert.equal(gearLabel(v),'R')
    v.gear=0
    assert.equal(gearLabel(v),'N')
  }
})

test('电车不显示发动机转速，弹射提示不和换挡或漂移状态混用',()=>{
  const v={spec:specFor({id:'city-crossover'}),engineRpm:8600}
  const read=()=>readTach(v,{})
  for(const [throttle,value] of [[1.3,'100%'],[-.1,'0%'],[NaN,'0%'],[.956,'96%']]){
    v.throttle=throttle
    assert.equal(read().value,value)
    assert.equal(read().red,false)
  }
  assert.equal(read().launch,'')
  v.launchHold=.1
  assert.equal(read().launch,'hold')
  v.launchReady=true
  assert.equal(read().launch,'ready')
  Object.assign(v,{launchReady:false,launchHold:0,launchDrive:.4})
  assert.equal(read().launch,'go')
  v.paused=true
  assert.equal(read().launch,'')
  assert.equal(slideLabel(v),'')
  Object.assign(v,{paused:false,launchDrive:0,powerSlide:.15})
  assert.equal(slideLabel(v),'起漂')
  v.throttle=0
  assert.equal(slideLabel(v),'')
  v.handbrake=true
  assert.equal(slideLabel(v),'手刹')
  v.drifting=true
  assert.equal(slideLabel(v),'手刹漂移')
  v.handbrake=false
  assert.equal(slideLabel(v),'漂移')
})

function mount(t,{seat=false,restricted=false,damage=false}={}){
  const v={spec:specFor({id:'gpt-992-gt3'}),condition:100,driving:true,gear:1,speed:0,engineRpm:835,vx:0,vz:0}
  const doc=new EventTarget(),oldDoc=globalThis.document
  const original={mode:drive.mode,vehicle:drive.vehicle}
  Object.assign(drive,{mode:'drive',vehicle:v})
  globalThis.document=doc
  let now=85,callback=null,period,changes=0,levels=0
  const fields=new Map()
  const find=selector=>{
    if((seat||restricted)&&['.sz-drive-tach','.sz-tach-value'].includes(selector))return null
    if(!fields.has(selector))fields.set(selector,{
      dataset:{},style:{setProperty(name,value){levels++;this[name]=value}},
      set textContent(s){changes++;this.text=s},get textContent(){return this.text},
    })
    return fields.get(selector)
  }
  const root={dataset:{},querySelector:find}
  t.mock.method(performance,'now',()=>now)
  t.mock.method(globalThis,'setInterval',(fn,ms)=>{
    assert.equal(callback,null,'reused one timer')
    callback=fn
    period=ms
    return fn
  })
  t.mock.method(globalThis,'clearInterval',id=>{if(callback===id)callback=null})
  if(damage)impactVehicle(v,13)
  const off=watchInstruments(root,v,false,restricted)
  t.after(()=>{
    off()
    if(oldDoc===undefined)delete globalThis.document
    else globalThis.document=oldDoc
    Object.assign(drive,original)
  })
  return {v,root,find,off,advance:ms=>{now+=ms;serviceVehicle(v);callback?.()},
    hide:hidden=>{doc.hidden=hidden;doc.dispatchEvent(new Event('visibilitychange'))},
    timer:()=>callback&&period,writes:()=>[changes,levels]}
}

test('同一计时器刷新速度转速和车损秒数，恢复时不刷新多余节点',t=>{
  const {v,root,find,advance,timer,writes,hide,off}=mount(t)
  const value=selector=>find(selector).textContent
  const dial=find('.sz-drive-tach')
  assert.equal(timer(),1000/18)
  assert.equal(value('.sz-drive-condition'),'100%')
  assert.equal(value('.sz-drive-repair'),'')
  assert.equal(value('.sz-drive-gear'),'D1')
  assert.equal(value('.sz-tach-value'),'840')
  assert.equal(root.dataset.idle,'true')
  const first=writes()
  advance(60)
  assert.deepEqual(writes(),first)
  Object.assign(v,{engineRpm:v.spec.redline,speed:35/3.6,manual:true,gear:2,drifting:true,handbrake:true})
  impactVehicle(v,13)
  advance(50)
  assert.equal(dial.dataset.red,'true')
  assert.equal(dial.style['--tach-level'],'100%')
  assert.equal(root.dataset.idle,'false')
  assert.equal(value('.sz-drive-gear'),'M2')
  assert.equal(value('.sz-drive-kph b'),'35')
  assert.equal(value('.sz-drive-slip'),'手刹漂移')
  assert.equal(value('.sz-drive-repair'),' 30s')
  assert.equal(value('.sz-drive-condition'),v.condition+'%')
  advance(1070)
  assert.equal(value('.sz-drive-repair'),' 29s')
  hide(true)
  assert.equal(timer(),null)
  advance(11500)
  assert.equal(value('.sz-drive-repair'),' 29s')
  hide(false)
  assert.equal(value('.sz-drive-repair'),' 18s')
  advance(17400)
  assert.equal(value('.sz-drive-repair'),'')
  assert.equal(value('.sz-drive-condition'),'100%')
  off()
  hide(false)
  assert.equal(timer(),null)
})

test('座舱没有第二条转速条，仍能看到车况、故障和修复',t=>{
  const {v,find,advance}=mount(t,{seat:true})
  v.condition=0
  advance(1)
  assert.equal(find('.sz-drive-tach'),null)
  assert.match(find('.sz-drive-warning').textContent,/下车/)
  assert.equal(find('.sz-drive-repair').textContent,' 30s')
  advance(30000)
  assert.equal(find('.sz-drive-condition').textContent,'100%')
  assert.equal(find('.sz-drive-warning').textContent,'')
})

test('停驾只低频更新倒计时，修好后仍保留下车提示并关闭定时器',t=>{
  const {find,advance,timer}=mount(t,{restricted:true,damage:true})
  assert.equal(timer(),250)
  advance(22000)
  assert.equal(find('.sz-drive-repair').textContent,' 8s')
  advance(8000)
  assert.equal(find('.sz-drive-repair').textContent,'')
  assert.equal(find('.sz-drive-warning').textContent,'已停驾，可下车')
  assert.equal(timer(),null)
})
