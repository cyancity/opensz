import {afterEach,test} from 'node:test'
import assert from 'node:assert/strict'
import {footPitchRange,radiansForDrag,tiltPitch} from '../../perf/look.js'
import {quality} from '../../perf/settings.js'
import {footLook,stepFootLook} from './footLook.js'

const saved={curve:quality.curve,sensitivity:quality.sensitivity,vertical:quality.vertical}
afterEach(()=>{
  footLook.reset()
  Object.assign(quality,saved)
})

// 以输入时间为准逐次计算限幅，检查反向后的首个采样帧和停手后的每一帧。
function replay(hz,first,base,events){
  footLook.reset()
  footLook.start()
  const [lo,hi]=footPitchRange(first?'first':'third')
  let index=0,expected=base
  for(let frame=1;frame<=hz/2;frame++){
    const ms=frame*1000/hz
    while(index<events.length&&events[index][0]<=ms){
      const [,dy]=events[index++]
      footLook.move(0,dy)
      expected=tiltPitch(expected,-radiansForDrag(dy,false,1,true)*(first?.7:1),lo,hi)
    }
    const actual=base+stepFootLook(1/hz,base,first).pitch
    assert.ok(Math.abs(actual-expected)<1e-10,
      `${quality.curve} ${hz} Hz, ${ms} ms, base=${base}: ${actual} vs ${expected}`)
  }
}

for(const mode of ['first','third']){
  // 与旧版 ±1.5 时相同：在各自限位内侧 .24 rad 处起拖。
  const [lo,hi]=footPitchRange(mode)
  test(`${mode} 右键环视在四档帧率下按顺序处理仰视反拖和大幅往返`,()=>{
    Object.assign(quality,{curve:'natural',sensitivity:1,vertical:.82})
    for(const hz of [30,60,120,144]){
      replay(hz,mode==='first',hi-.24,[[5,-120],[18,100]])
      replay(hz,mode==='first',0,[[5,-650],[18,200]])
    }
  })

  test(`${mode} 俯视边界连续换向，净位移为零也要逐次限幅`,()=>{
    Object.assign(quality,{sensitivity:1.2,vertical:1.1})
    for(const curve of ['natural','soft','linear']){
      quality.curve=curve
      for(const hz of [30,60,120,144]){
        replay(hz,mode==='first',lo+.24,[[1,160],[2,-90],[4,30],[6,-100],[21,80],[24,-30]])
      }
    }
  })
}
