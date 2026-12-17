import {test} from 'node:test'
import assert from 'node:assert/strict'
import {FUHUA} from '../avenue/fuhuaTraffic.js'
import {bindTraffic,waitForCrossing} from '../avenue/mobileCollision.js'
import {crossingCue} from '../avenue/trafficSignals.js'
import {pedestrianGround} from '../avenue/walkSafety.js'
import {advanceWalker} from '../collision/move.js'
import {mainPoint,crossings,medianZ,HALF} from '../geo/CoreStreets/layout.js'
import {nextPoint,routeBetween} from '../life/navigation.js'
import {dropAt} from './pickup.js'

function follow(from,to,whenWaiting){
  const pos=from.slice(),target={pos:to}
  const route={target,index:0,path:routeBetween(from,to)}
  assert.ok(route.path.length)
  let next,frames=0
  while((next=nextPoint(route,pos))){
    assert.ok(frames++<2000,'带路未结束')
    if(waitForCrossing(pos,next)){
      whenWaiting(pos)
      assert.equal(waitForCrossing(pos,next),false)
    }
    const dx=next[0]-pos[0],dz=next[1]-pos[1]
    const scale=Math.min(1,2.2/30/Math.hypot(dx,dz))
    advanceWalker(pos,dx*scale,dz*scale,1/30)
  }
  assert.equal(dropAt(...pos,.092),false)
  assert.ok(Math.abs(pos[1]*5-medianZ(pos[0]*5))>=HALF+.5)
  return Math.hypot(pos[0]-to[0],pos[1]-to[1])
}

test('四个真实横道双向红灯等在路缘，绿灯放行后走出车道再停止',t=>{
  // Real road, cue and movement. No moving obstacles in this signal test.
  const flow={lanes:[{road:FUHUA,dir:1,lane:1,cars:[]}],time:0,lights:[{}]}
  t.after(bindTraffic(flow))
  for(const c of crossings){
    const at=v=>mainPoint(c.atOffset(v),v).map(value=>value/5)
    const north=at(-15.54),south=at(28.3)
    const phase=green=>{
      for(let i=0;i<120;i++)if(crossingCue(FUHUA,c,...at(0),i).green===green)return i
      assert.fail('信号周期缺相位')
    }
    for(const [from,to] of [[south,north],[north,south]]){
      flow.time=phase(false)
      let waits=0
      const gap=follow(from,to,pos=>{
        waits++
        assert.equal(dropAt(...pos,.18),false,String(c.way))
        if(from===south)assert.ok(pedestrianGround(...pos)>0)
        flow.time=phase(true)
      })
      assert.equal(waits,1)
      assert.ok(gap<.78)
    }
  }
})

test('按实走 30Hz 跟随到酒店、会展北门和配送点，落客车道内的标记在人行道旁停步',()=>{
  const wongtee=[-1.1,-45.44],hotel=[-38.5,-35.47],arrow=[-38.5,-37.19]
  for(const [start,end] of [[wongtee,[0,-34]],[wongtee,[-20,-35]],[[-38.5,-37.99],hotel],
    [arrow,hotel],[[0,-35],[0,-38.7]],[[0,-38.7],[0,-35]]]){
    assert.ok(follow(start,end)<.78)
  }
  assert.ok(follow(hotel,arrow)<1)
})
