import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import city from '../../cars/publicModels.js'
import sports from '../../cars/models/gpt.js'
import bikes from '../../cars/models/moto.js'
import dimensions from '../../cars/studio/dimensions.json' with {type:'json'}
import {EngineSound} from './EngineSound.js'
import {fireHzOf} from './highRpmHarmonics.js'
import {getEngineProfile} from './profiles.js'

const vehicles=[...city,...sports,...bikes]
const loops=new URL('../../../public/audio/engine/loops/',import.meta.url)

// Inspect the actual shipped Ogg pages. Decoding, RMS and spectral tests run
// separately in the offline generator, so CI need not install audio tools.
function checkLoop(name){
  const data=readFileSync(new URL(name,loops))
  let page=0,end=false
  while(page<data.length){
    assert.equal(data.toString('ascii',page,page+4),'OggS',name)
    const count=data[page+26],start=page+27+count
    assert.ok(start<=data.length && !end,name)
    if(page===0){
      assert.equal(data[start],1,name)
      assert.equal(data.toString('ascii',start+1,start+7),'vorbis',name)
      assert.equal(data[start+11],1,name)
      assert.equal(data.readUInt32LE(start+12),44100,name)
    }
    end=!!(data[page+5]&4)
    if(end)assert.ok(data.readBigInt64LE(page+6)>0n,name)
    page=start+data.subarray(page+27,start).reduce((a,b)=>a+b,0)
  }
  assert.ok(page===data.length && end,name)
  return data
}

test('展厅所有车型都有对应声浪，依照运行时命名逐一校验各段及共用短音效',()=>{
  assert.deepEqual(vehicles.map(car=>car.id).sort(),Object.keys(dimensions).sort())
  for(const car of vehicles){
    const p=getEngineProfile(car.sound)
    assert.ok(p,car.id+' 缺少声浪档案')
    assert.ok(p.revHz.length>1 && p.revHz.every((rpm,i)=>
      rpm>0 && rpm<=p.rpm.redline && (i===0 || rpm>p.revHz[i-1])),car.id)
    if(p.kind==='ev'){
      checkLoop(p.loopDir+'/avas.ogg')
      p.revHz.forEach((_,i)=>checkLoop(p.loopDir+'/run_'+i+'.ogg'))
    }else{
      assert.equal(p.kind,'ice')
      assert.equal(p.synth.cylinders,p.cylinders)
      assert.equal(p.synth.filterHzByBand.length,p.revHz.length)
      for(const i of p.revHz.keys()){
        const on=checkLoop(p.loopDir+'/'+i+'_on.ogg')
        const off=checkLoop(p.loopDir+'/'+i+'_off.ogg')
        assert.ok(!on.equals(off),car.id+' 开油与收油音档相同')
      }
    }
  }
  for(let i=1;i<=3;i++)checkLoop('pops/pop'+i+'.ogg')
})

test('Revuelto 的 V12 点火基频、四段交叉淡化、收油和高转音高使用独立参数',()=>{
  const car=sports.find(c=>c.id==='gpt-revuelto')
  assert.equal(car.sound,'revuelto')
  const ctx={createGain:()=>({gain:{},connect(){}})}
  const engine=new EngineSound(ctx,car.sound,{positional:false})
  const p=engine.profile
  assert.equal(p.loopDir,'revuelto')
  assert.notDeepEqual(p.revHz,getEngineProfile('svj').revHz)
  assert.equal(p.synth.cycle,4)
  assert.equal(p.cylinders,12)
  assert.deepEqual(p.revHz.map(rpm=>fireHzOf(p,rpm)),[90,205,440,925])
  const param=()=>({value:0,setTargetAtTime(n){this.value=n}})
  for(const idx of p.revHz.keys())for(const kind of ['on','off']){
    engine.slots.set(idx+'_'+kind,{idx,kind,gain:{gain:param()},src:{playbackRate:param()}})
  }
  for(const [i,rpm] of p.revHz.entries()){
    const next=p.revHz[i+1]
    const samples=next?[rpm,(rpm+next)/2]:[rpm,p.rpm.redline]
    for(const sample of samples)for(const throttle of [0,1]){
      engine._updateIce(0,sample,throttle,1,0)
      const active=[...engine.slots.values()].filter(s=>s.gain.gain.value>0)
      assert.deepEqual(active.map(s=>s.idx),next && sample>rpm?[i,i+1]:[i])
      for(const s of active){
        assert.equal(s.kind,throttle?'on':'off')
        assert.equal(s.gain.gain.value,p.volByBand[s.idx]/active.length)
        assert.ok(Math.abs(s.src.playbackRate.value*p.revHz[s.idx]-sample)<1e-6)
      }
    }
  }
})
