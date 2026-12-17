import test from 'node:test'
import assert from 'node:assert/strict'
import {audioBus,resetAudioSettings,setAudioSettings} from '../mixer.js'
import {createSkidPlayer} from './index.js'
import {skidMix} from './voice.js'
import {material} from './material.js'

function context(){
  const param=()=>({value:0,setTargetAtTime(value,time,decay){
    assert.ok(Number.isFinite(value)&&time>=0&&decay>0)
    this.value=value
  }})
  const nodes=[]
  function node(kind){
    const n={kind,gain:param(),frequency:param(),Q:param(),playbackRate:param(),
      outputs:new Set(),connect(dest){this.outputs.add(dest)},disconnect(){this.outputs.clear()},
      start(){this.playing=true},stop(){this.playing=false}}
    nodes.push(n)
    return n
  }
  return Object.assign(new EventTarget(),{
    state:'running',currentTime:0,destination:{},nodes,
    createGain:()=>node('gain'),createBiquadFilter:()=>node('band'),
    createBufferSource:()=>node('source'),
    createBuffer(channels,size,rate){
      assert.equal(channels,1)
      const pcm=new Float32Array(size)
      return {duration:size/rate,getChannelData:()=>pcm}
    },
  })
}

function fixture(t){
  const ctx=context(),tab=new EventTarget(),surface=new EventTarget()
  let opens=0
  const player=createSkidPlayer({tab,surface,open(){opens++;return ctx}})
  const car={driving:true,condition:100,speed:20,skidIntensity:.75,rearLock:0,handbrake:false}
  const active=()=>ctx.nodes.filter(n=>n.playing)
  const tick=(patch={},dt=.04)=>{
    ctx.currentTime+=dt
    player.update(Object.assign(car,patch))
  }
  t.after(()=>{
    player.dispose()
    ctx.state='closed'
    ctx.dispatchEvent(new Event('statechange'))
    resetAudioSettings()
  })
  return {ctx,tab,surface,player,car,active,tick,opens:()=>opens}
}

test('静止及正常滚动无胎叫，倒车按速率处理，区分直线抱死和转向漂移',()=>{
  const v={speed:18,handbrake:true,skidIntensity:0}
  assert.equal(skidMix(v),null)
  assert.equal(skidMix({...v,speed:0,rearLock:1,skidIntensity:1}),null)
  assert.equal(skidMix({...v,rearLock:1}),null)
  assert.equal(skidMix({...v,speed:NaN,skidIntensity:1}),null)
  assert.equal(skidMix({...v,skidIntensity:Infinity,rearLock:-1}),null)
  const locked=skidMix({...v,rearLock:1,skidIntensity:.72})
  const slip=skidMix({...v,skidIntensity:.72})
  const drift=skidMix({...v,handbrake:false,skidIntensity:.72,drifting:true})
  assert.deepEqual(skidMix({...v,speed:-18,rearLock:2,skidIntensity:.72}),locked)
  assert.ok(locked.grit>slip.grit&&locked.hz<slip.hz)
  assert.ok(drift.whine>slip.whine&&drift.focus>slip.focus&&drift.hz>slip.hz)
  for(const key of ['hz','rate','whine','grit','roadHz']){
    assert.ok(skidMix({...v,speed:32,skidIntensity:.72})[key]>slip[key])
    assert.ok(skidMix({...v,skidIntensity:.3})[key]<slip[key])
  }
})

test('噪声独立、缓冲复用，机械声短促且尾部归零',()=>{
  const ctx=context()
  for(const name of ['rubber','road','pull','release']){
    const clip=material(ctx,name),pcm=clip.getChannelData(0)
    assert.equal(material(ctx,name),clip)
    let energy=0,peak=0,mean=0
    for(const sample of pcm){
      energy+=sample*sample
      peak=Math.max(peak,Math.abs(sample))
      mean+=sample
    }
    assert.ok(peak<=1&&energy/pcm.length>.0002&&Math.abs(mean/pcm.length)<.02)
    if(name==='pull'||name==='release'){
      assert.ok(clip.duration<.16)
      assert.ok(pcm.at(-1)===0)
    }else assert.ok(clip.duration>1)
  }
  assert.notDeepEqual(material(ctx,'rubber').getChannelData(0).slice(0,40),
    material(ctx,'road').getChannelData(0).slice(0,40))
})

test('手刹按下和松开各作动一次，快速反复输入保持单声部',t=>{
  const {tick,active,ctx,opens}=fixture(t)
  tick({skidIntensity:0,speed:0})
  assert.equal(opens(),0)
  tick({handbrake:true})
  const [first]=active()
  assert.equal(first.buffer,material(ctx,'pull'))
  tick()
  assert.deepEqual(active(),[first])
  tick({handbrake:false},.01)
  assert.equal(first.outputs.size,0)
  assert.equal(active().length,1)
  const [second]=active()
  assert.equal(second.buffer,material(ctx,'release'))
  assert.ok(second.outputs.has(audioBus(ctx,'engine')))
  second.onended()
  tick()
  assert.equal(active().length,0)
  assert.equal(second.outputs.size,0)
  assert.equal(opens(),1)
})

test('窄带双峰和宽带路噪随速度起落，短暂回抓复用节点，收尾后全部断开',t=>{
  const {tick,active,ctx}=fixture(t)
  tick({speed:5,skidIntensity:.25})
  const pair=active()
  assert.equal(pair.length,2)
  assert.ok(pair.every(n=>n.loop))
  const filters=ctx.nodes.filter(n=>n.kind==='band')
  assert.equal(filters.length,3)
  assert.ok(filters.every(n=>n.type==='bandpass'))
  assert.ok(filters[0].Q.value>6&&filters[2].Q.value<1)
  const gains=filters.map(n=>[...n.outputs][0])
  assert.ok(gains.every(n=>n.outputs.has(audioBus(ctx,'engine'))))
  const snapshot=()=>[...filters.map(n=>n.frequency.value),...gains.map(n=>n.gain.value),
    ...pair.map(n=>n.playbackRate.value)]
  const low=snapshot()
  tick({speed:32,skidIntensity:1,drifting:true})
  const high=snapshot()
  assert.ok(high.every((value,i)=>value>low[i]))
  tick({speed:4,skidIntensity:.35})
  assert.ok(snapshot().every((value,i)=>value<high[i]))
  tick({skidIntensity:0})
  assert.ok(gains.every(n=>n.gain.value===0))
  tick({skidIntensity:.6})
  assert.deepEqual(active(),pair)
  assert.ok(gains.every(n=>n.gain.value>0))
  tick({speed:0})
  tick({},.2)
  assert.equal(active().length,0)
  assert.ok([...pair,...filters,...gains].every(n=>!n.outputs.size))
})

test('松手后横滑仍持续，滑动消失后即使后轴仍有锁止量也要收声',t=>{
  const {tick,active,ctx}=fixture(t)
  tick({handbrake:true,rearLock:1,drifting:true})
  const pair=active().filter(n=>n.loop)
  assert.equal(pair.length,2)
  tick({handbrake:false,rearLock:.6})
  const click=active().find(n=>!n.loop)
  assert.equal(click.buffer,material(ctx,'release'))
  click.onended()
  tick({},.22)
  assert.deepEqual(active(),pair)
  tick({skidIntensity:0,drifting:false})
  tick({},.22)
  assert.equal(active().length,0)
})

test('驾驶状态、车况、换车与卸载控制声源生命周期',t=>{
  const {player,tick,active,ctx,car,opens}=fixture(t)
  tick({driving:false,handbrake:true})
  tick({driving:true,condition:0})
  tick({condition:30,paused:true})
  assert.equal(opens(),0)
  tick({paused:false,handbrake:false})
  tick({handbrake:true})
  const all=active()
  assert.equal(all.length,3)
  player.update({...car,handbrake:false})
  assert.ok(all.every(n=>!n.outputs.size&&!n.playing))
  assert.equal(active().length,2)
  player.update(null)
  assert.equal(active().length,0)
  for(const patch of [{condition:0},{paused:true},{driving:false}]){
    tick({condition:80,paused:false,driving:true})
    assert.ok(active().length>0)
    tick(patch)
    assert.equal(active().length,0)
  }
  tick({driving:true})
  player.dispose()
  tick()
  assert.equal(active().length,0)
  assert.equal(ctx.state,'running')
  assert.ok(audioBus(ctx,'engine').outputs.size)
})

test('无下一帧时切后台、系统挂起、静音和关闭引擎通道也立即停声',t=>{
  const {tick,active,ctx,tab,surface,opens}=fixture(t)
  setAudioSettings({muted:true})
  tick({handbrake:true})
  assert.equal(opens(),0)
  setAudioSettings({muted:false,engine:.38,master:.64,ambient:0})
  tick()
  const bus=audioBus(ctx,'engine')
  assert.equal(bus.gain.value,.38)
  assert.equal([...bus.outputs][0].gain.value,.64)
  for(const patch of [{engine:0},{master:0},{muted:true}]){
    assert.equal(active().length,2)
    setAudioSettings(patch)
    assert.equal(active().length,0)
    resetAudioSettings()
    tick()
  }
  tick({handbrake:false})
  tab.hidden=true
  tab.dispatchEvent(new Event('visibilitychange'))
  assert.equal(active().length,0)
  tab.hidden=false
  tick({handbrake:true})
  assert.equal(active().length,2)
  surface.dispatchEvent(new Event('pagehide'))
  tick()
  assert.equal(active().length,0)
  surface.dispatchEvent(new Event('pageshow'))
  tick()
  assert.equal(active().length,2)
  ctx.state='suspended'
  ctx.dispatchEvent(new Event('statechange'))
  assert.equal(active().length,0)
  tick()
  assert.equal(opens(),1)
  ctx.state='running'
  tick()
  assert.equal(active().length,2)
})

test('音频节点初始化失败时清理半成品并限制重试',t=>{
  const {ctx,tick,active}=fixture(t)
  ctx.createBiquadFilter=()=>{throw Error('unavailable')}
  tick({handbrake:true})
  const count=ctx.nodes.length
  tick()
  assert.equal(ctx.nodes.length,count)
  assert.equal(active().length,0)
  assert.ok(ctx.nodes.filter(n=>n.kind==='source').every(n=>!n.outputs.size))
})
