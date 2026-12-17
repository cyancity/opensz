import {test} from 'node:test'
import assert from 'node:assert/strict'
import {base,contains,projectPaper,paper} from './folds.js'
import {example,captions,orders} from './story.js'
import {frameAt,actorAt,preview,duration} from './score.js'
import {createDeck,createChime} from './deck.js'
import {radio} from '../../../audio/radio/index.js'
import {getAudioSettings,setAudioSettings} from '../../../audio/mixer.js'

test('十五秒上下行与两种收光均可逐格看，减弱动态与连续播放同格同字幕',()=>{
  for(const direction of ['up','down'])for(const dim of ['roof','stairs']){
    const d={...example,direction,dim}
    const frames=Array.from({length:duration+1},(_,n)=>frameAt(d,n))
    assert.equal(frames[0].open,0)
    assert.equal(frames[1].open,1)
    assert.equal(frames[2].steps,1)
    assert.equal(frames[2].eaves,0)
    assert.equal(frames[3].eaves,1)
    assert.equal(frames[2].caption,'台阶亮起')
    assert.equal(frames[3].caption,'檐口亮起')
    assert.equal(frames[11].caption,captions[direction])
    assert.equal(frames[12].caption,orders[dim])
    assert.equal(frames[12].steps,dim==='stairs'?0:1)
    assert.equal(frames[12].eaves,dim==='roof'?0:1)
    assert.equal(preview(d).steps,frames[12].steps)
    assert.equal(preview(d).eaves,frames[12].eaves)
    assert.equal(frames[13].caption,'灯熄，幕布合拢')
    assert.equal(frames[13].steps+frames[13].eaves,0)
    assert.equal(frames[15].curtain,1)
    for(let n=0;n<=duration;n++){
      const f=frames[n],reduced=frameAt(d,n+.94,true)
      assert.equal(f.caption,reduced.caption)
      assert.equal(f.actor?.foot,reduced.actor?.foot)
      assert.equal(f.steps,reduced.steps)
      assert.equal(f.eaves,reduced.eaves)
      assert.equal(reduced.zoom,0)
    }
    for(let i=0;i<=6;i++)assert.equal(frames[i+4].actor.foot,direction==='down'?6-i:i)
  }
})

test('每级 100 次采样，两种镜像上下行总有一脚落地，鞋底与帽檐不穿纸板',()=>{
  for(const reverse of [false,true])for(const direction of ['up','down']){
    const {roof,stairs}=projectPaper(paper(reverse))
    for(let i=0;i<=600;i++){
      const a=actorAt(stairs,{direction},i/100)
      let grounded=false
      for(const [x,y] of [a.lead,a.trail]){
        for(let j=-2;j<=4;j++)assert.ok(!contains(stairs.outline,x+j*a.sign,y-.01))
        if(Math.abs(y-base)<.01||contains(stairs.outline,x,y+.01))grounded=true
      }
      assert.ok(grounded)
      assert.ok(!roof.ink.some(q=>contains(q,a.x,a.y-39)))
    }
  }
})

test('绘制时钟在后台停声，错过的旧回调不续播，用户可单独看格、继续或重演',()=>{
  let callback=null,handle=0,change=null,paused=false,sounds=0,stops=0
  const frames=[]
  const d=createDeck(example,v=>frames.push(v),{
    request:f=>{callback=f;return ++handle},cancel:()=>{callback=null},
    listen:f=>{change=f;return ()=>{change=null}},
    hidden:()=>paused,motion:()=>true,chime:{arm(){},play(){sounds++},stop(){stops++}},
  })
  assert.equal(sounds,0)
  d.play()
  for(let t=0;t<2680;t+=40)callback(t)
  const stale=callback
  assert.equal(sounds,3)
  paused=true
  change(true)
  assert.equal(frames.at(-1).time,2)
  assert.equal(frames.at(-1).playing,false)
  assert.ok(stops>=1)
  paused=false
  change(false)
  stale(10000)
  assert.equal(callback,null)
  assert.equal(sounds,3)
  d.step(1)
  assert.equal(frames.at(-1).time,3)
  assert.equal(sounds,3)
  d.toggle()
  for(let t=60000;t<=73400&&callback;t+=40)callback(t)
  assert.equal(frames.at(-1).time,15)
  assert.equal(frames.at(-1).playing,false)
  const before=sounds
  d.play(12,{silent:true})
  for(let t=0;t<=3200&&callback;t+=40)callback(t)
  assert.equal(sounds,before)
  assert.equal(frames.at(-1).time,15)
  d.toggle()
  assert.equal(frames.at(-1).time,0)
  d.dispose()
  assert.equal(callback,null)
  assert.equal(change,null)
})

test('纸戏翻格、无声收尾与打开封面不压低音乐，实际播放才让位，暂停和退出恢复',t=>{
  const gain={setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}}
  const node=()=>({connect(){},disconnect(){},frequency:{},gain,start(){},stop(){}})
  const ctx={state:'running',currentTime:1,createGain:node,createOscillator:node}
  const chime=createChime({open:()=>ctx,bus:()=>({})})
  const prior=getAudioSettings()
  const d=createDeck(example,()=>{},{
    request:()=>1,cancel(){},listen:()=>()=>{},hidden:()=>false,chime,
  })
  t.after(()=>{d.dispose();setAudioSettings(prior)})
  const ducked=()=>radio.read().ducked
  assert.equal(ducked(),false)
  d.play(12,{silent:true})
  assert.equal(ducked(),false)
  d.step(-1)
  assert.equal(ducked(),false)
  d.play()
  assert.equal(ducked(),true)
  setAudioSettings({ambient:0})
  assert.equal(ducked(),false)
  setAudioSettings({ambient:1})
  assert.equal(ducked(),true)
  d.pause()
  assert.equal(ducked(),false)
  d.play()
  d.seek(2)
  assert.equal(ducked(),false)
  d.play()
  d.dispose()
  assert.equal(ducked(),false)
})

test('静音与设备不支持时绝不请求访问音频，关闭仅释放纸剧场自己的短音',()=>{
  let opens=0,disconnects=0,notes=0,stops=0,enabled=false
  const gain={setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}}
  const node=()=>({connect(){},disconnect(){disconnects++},frequency:{},gain,start(){notes++},stop(){stops++}})
  const ctx={state:'running',currentTime:1,createGain:node,createOscillator:node}
  const chime=createChime({open:()=>{opens++;return ctx},settings:()=>({master:1,ambient:1,muted:!enabled}),
    bus:(source,name)=>{assert.equal(source,ctx);assert.equal(name,'ambient');return {}}})
  chime.arm();chime.play(example,1)
  assert.equal(opens,0)
  enabled=true
  chime.arm();chime.play(example,1)
  enabled=false
  chime.play(example,2)
  assert.equal(notes,1)
  chime.stop()
  assert.equal(disconnects,2)
  assert.ok(stops>=1)
  const silent=createChime({open:()=>{throw Error()},settings:()=>({master:1,ambient:1,muted:false})})
  silent.arm();silent.play(example,10);silent.stop()
})
