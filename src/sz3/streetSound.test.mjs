import test from 'node:test'
import assert from 'node:assert/strict'
import {createStreetSampler,nearStreetTraffic} from './streetSound.js'
import {trafficNetwork} from './avenue/trafficNetwork.js'
import {SHENNAN,trafficPose} from './avenue/trafficFlow.js'
import {FUHUA} from './avenue/fuhuaTraffic.js'
import {fuhuaRoad} from './avenue/fuhuaRoad.js'
import {createScenery} from './social/pair/scenery.js'
import {createFieldPlayer} from '../audio/field/index.js'
import {audioBus,resetAudioSettings,setAudioSettings} from '../audio/mixer.js'

const roads=[SHENNAN,FUHUA,fuhuaRoad]
const side=(r,x,d,metres)=>r.laneAt(x,d,(r.centres.length-1)/2).z+d*(r.edge+metres/5)

test('三条实际车流的全部车辆、双向各车道首尾及沿线每 10 米均有路噪',t=>{
  const {routes,lanes}=trafficNetwork()
  assert.deepEqual(routes.map(r=>r.flow.road),roads)
  let cars=0,points=0
  for(const {road,dir,lane,cars:list} of lanes){
    for(const car of list){
      const {x,z}=trafficPose(car,dir,lane,{})
      assert.ok(nearStreetTraffic(x,z),road.id+' '+x+','+z)
      cars++
    }
    const n=Math.ceil((road.east-road.west)/2)
    for(let i=0;i<=n;i++){
      const x=i===n?road.east:road.west+i*2
      const {z}=road.laneAt(x,dir,lane)
      assert.ok(nearStreetTraffic(x,z),road.id+' '+x+','+z)
      points++
    }
  }
  t.diagnostic(cars+' 辆车，'+lanes.length+' 条车道，'+points+' 个沿线样点')
})

test('两侧路肩、福华路会展中心站南北单车点和两处信号口有声，远处和端点外不外推',()=>{
  for(const [x,z] of [[30.5,-95.095],[20,-82.055],[-688,-118.3]]){
    assert.ok(nearStreetTraffic(x,z),x+','+z)
  }
  for(const {x} of fuhuaRoad.stops){
    for(const d of [-1,1])assert.ok(nearStreetTraffic(x,side(fuhuaRoad,x,d,10)))
  }
  for(const r of roads){
    const x=r===SHENNAN?-692:0
    for(const d of [-1,1]){
      assert.ok(nearStreetTraffic(x,side(r,x,d,19)),r.id+' '+d)
      assert.ok(!nearStreetTraffic(x,side(r,x,d,24),true),r.id+' '+d)
      const end=d<0?r.west:r.east
      assert.ok(!nearStreetTraffic(end+d*3,r.laneAt(end,d,0).z,true),r.id+' '+d)
    }
  }
  for(const [x,z] of [[0,0],[0,-65],[NaN,-89],[0,Infinity]])assert.ok(!nearStreetTraffic(x,z))
})

function scene(){
  const updates=[],cues=[]
  const sample=createStreetSampler({updateField:f=>updates.push(f),playField:k=>cues.push(k)})
  const s={minute:600,ride:null,panel:null,pos:[0,0],v:null,scenery:createScenery()}
  function tick(ms,visible=true){
    sample(ms,s.v,s,s.pos,s.scenery.read(),visible)
    return updates.at(-1)
  }
  return {s,updates,cues,tick}
}

test('驾驶驶离深南香蜜立交，米制车辆位置优先，同车过界一帧响应，3 米滞回抑制抖动',()=>{
  const {s,tick,updates,cues}=scene()
  const x=-692
  const at=m=>side(SHENNAN,x,1,m)*5
  tick(0)
  s.v={kind:'car',x:x*5,z:at(10),speed:-12}
  assert.deepEqual(tick(16),{active:true,inCar:true,nearRoad:true,night:false,speed:-12})
  for(let i=2;i<=6;i++){
    s.v.z=at(i%2?21.5:19.5)
    assert.equal(tick(16*i).nearRoad,true)
  }
  assert.equal(updates.length,2)
  s.v.z=at(24)
  assert.equal(tick(112).nearRoad,false)
  s.v.z=at(21)
  assert.equal(tick(128).nearRoad,false)
  s.v.z=at(19)
  assert.equal(tick(144).nearRoad,true)
  assert.equal(s.v.speed,-12)
  s.v=null
  assert.equal(tick(160).inCar,false)
  assert.deepEqual(cues,['car-door','car-door'])
})

test('乘客候帧、看景、同一可变位姿离路、返回原地均不串音，不补播车门',()=>{
  const {s,tick,cues}=scene()
  s.pos=[20,-82.055]
  assert.ok(tick(0).nearRoad)
  s.panel='scenic'
  assert.deepEqual(tick(12),{active:true,inCar:true,nearRoad:false,night:false,speed:0})
  const {x,z}=FUHUA.laneAt(0,-1,2)
  s.scenery.update({x,z,ms:22})
  assert.ok(tick(22).nearRoad)
  s.scenery.update({x:x+.2,z,ms:122})
  const v=tick(150).speed
  assert.ok(v>4&&v<5)
  s.scenery.update({x,z:0,ms:166,stale:true})
  assert.deepEqual(tick(166),{active:true,inCar:true,nearRoad:false,night:false,speed:0})
  s.scenery.update(null)
  s.panel=null
  assert.deepEqual(tick(182),{active:true,inCar:false,nearRoad:true,night:false,speed:0})
  assert.deepEqual(cues,[])
})

test('在福华路退出余量内原地上下车只切换车内增益，不中断底声或把余量带给远端乘客',()=>{
  const {s,tick}=scene()
  const x=0,z=side(fuhuaRoad,x,1,21)
  s.pos=[x,side(fuhuaRoad,x,1,19)]
  assert.ok(tick(0).nearRoad)
  s.pos[1]=z
  s.v={kind:'car',x:x*5,z:z*5,speed:0}
  assert.ok(tick(16).nearRoad)
  s.v=null
  assert.ok(tick(32).nearRoad)
  s.scenery.update({x,z:side(FUHUA,x,1,21),ms:48})
  assert.equal(tick(48).nearRoad,false)
})

test('地铁和打车压住原地路噪，前后台与日夜边缘立即同步，空闲每秒最多 8 次',()=>{
  const {s,tick,updates,cues}=scene()
  s.pos=[30.5,-95.095]
  for(let ms=0;ms<1000;ms+=5)tick(ms)
  assert.equal(updates.length,8)
  s.ride={kind:'metro'}
  assert.equal(tick(1000).nearRoad,false)
  tick(1010)
  s.ride={kind:'taxi'}
  assert.equal(tick(1020).nearRoad,false)
  s.ride=null
  assert.ok(tick(1030).nearRoad)
  for(const minute of [1125,375,374,1124]){
    s.minute=minute
    assert.equal(tick(1040).night,minute===1125||minute===374)
  }
  assert.deepEqual(tick(1050,false),{active:false})
  s.v={kind:'car',x:0,z:0,speed:0}
  assert.equal(tick(1060).inCar,true)
  assert.deepEqual(cues,['metro'])
})

test('真实 field 播放器沿用环境总线和渐变，切看景不重启循环，静音与音乐互不串台',async t=>{
  const events=new Map(),requests=[],started=[]
  const surface={
    navigator:{maxTouchPoints:1},
    addEventListener:(key,fn)=>events.set(key,fn),
    removeEventListener:key=>events.delete(key),
  }
  const node=()=>({connect(out){this.out=out},disconnect(){this.out=null}})
  const ctx=Object.assign(new EventTarget(),{
    state:'running',currentTime:0,destination:{},
    createGain:()=>({...node(),gain:{setTargetAtTime(value,time,tau){this.target={value,time,tau}}}}),
    createBufferSource:()=>({...node(),start(){started.push(this)},stop(at){
      this.stopAt=at
      if(!at)this.onended?.()
    }}),
    decodeAudioData:async()=>({length:48000*13.65,numberOfChannels:1}),
  })
  const tab=new EventTarget()
  const field=createFieldPlayer({surface,tab,open:()=>ctx,clock:()=>ctx.currentTime*1000,
    request:async url=>{
      requests.push(url)
      return {ok:true,arrayBuffer:async()=>new ArrayBuffer(32)}
    },
  })
  t.after(()=>{
    field.stopField()
    ctx.state='closed'
    ctx.dispatchEvent(new Event('statechange'))
    resetAudioSettings()
  })
  const sample=createStreetSampler(field)
  const state={minute:600,ride:null}
  const pos=[20,-82.055]
  const tick=(ms,view=null)=>{
    ctx.currentTime=ms/1000
    sample(ms,null,state,pos,view,!tab.hidden)
  }
  tick(0)
  assert.equal(requests.length,0)
  events.get('pointerdown')({isTrusted:true})
  tick(125)
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual(requests,['/audio/field/road.mp3'])
  const [road]=started,gain=road.out.gain
  assert.ok(road.loop)
  assert.equal(road.out.out,audioBus(ctx,'ambient'))
  assert.deepEqual(gain.target,{value:.32,time:.125,tau:.22})
  const view={...FUHUA.laneAt(0,1,1),speed:24}
  tick(141,view)
  assert.deepEqual(gain.target,{value:.32*.45*(1-.32),time:.141,tau:.23})
  state.minute=1125
  tick(157,view)
  assert.equal(gain.target.value,.32*.57*.45*(1-.32))
  tick(173)
  assert.equal(gain.target.value,.32*.57)
  setAudioSettings({music:0,engine:0})
  assert.equal(started.length,1)
  assert.equal(road.out.out,audioBus(ctx,'ambient'))
  pos[1]=0
  tick(189)
  assert.deepEqual(gain.target,{value:0,time:.189,tau:.035})
  assert.equal(road.stopAt,.189+.18)
  road.onended()
  pos[1]=-82.055
  tick(400)
  assert.equal(started.length,2)
  setAudioSettings({muted:true})
  assert.equal(started[1].out,null)
  tick(600)
  assert.equal(started.length,2)
  setAudioSettings({muted:false})
  tick(725)
  assert.equal(started.length,3)
  assert.equal(requests.length,1)
  tab.hidden=true
  tick(730)
  assert.equal(started[2].out,null)
  assert.equal(events.size,0)
  tab.hidden=false
  tick(750)
  assert.ok(events.has('pointerdown'))
  assert.equal(requests.length,1)
})
