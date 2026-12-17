import test from 'node:test'
import assert from 'node:assert/strict'
import {planPhotoFrame,raisePhotoFrame} from './photoFrame.js'

const phone = {kind:'photo', format:'square', pipeline:'lite', width:375, height:812, dpr:.8}
const plan = changes => planPhotoFrame({...phone, ...changes})

test('375×812 方形快门按整帧预算升采样，缺少内存提示时走小档', () => {
  for (const [deviceMemory, width, height] of [
    [undefined,512,1108], [NaN,512,1108], [2,512,1108], [4,750,1624], [8,960,2078],
  ]) {
    const input = Object.freeze({...phone, deviceMemory})
    assert.deepEqual(planPhotoFrame(input), {dpr:width/375, width, height})
  }
  assert.deepEqual(plan({deviceMemory:8, msaa:true}), plan({deviceMemory:2}))
  assert.deepEqual(plan({pipeline:'off'}), plan({}))
})

test('反馈、常规帧、未知管线、重后期、热点和无明显收益均不改尺寸', () => {
  assert.equal(planPhotoFrame(), null)
  for (const changes of [
    {kind:'report'}, {kind:undefined}, {kind:'preview'}, {format:undefined},
    {pipeline:'full'}, {pipeline:undefined}, {pressure:true}, {deviceMemory:1},
    {dpr:1.3}, {dpr:3,deviceMemory:8}, {width:844,height:390},
    {width:3840,height:2160,format:'full',deviceMemory:8},
    {width:1080,height:2400,dpr:1,deviceMemory:8},
  ]) assert.equal(plan(changes), null)
  for (const key of ['width','height','maxSide','dpr']) {
    for (const value of [0, -1, Infinity, NaN, '1']) assert.equal(plan({[key]:value}), null)
  }
})

test('横屏按现有全幅长边上限分配，硬件边长约束覆盖目标', () => {
  const landscape = plan({width:844,height:390,format:'full',deviceMemory:4})
  assert.equal(landscape.width,1280)
  assert.equal(landscape.height,591)
  const capped = plan({maxSide:1024,deviceMemory:8})
  assert.equal(capped.height,1024)
  assert.equal(capped.width,472)
})

test('不同屏幕比例及档位始终满足整帧上限，且不会降低任何一边的分辨率', () => {
  for (const [deviceMemory, limit] of [[2,600000],[4,1250000],[8,2100000]]) {
    for (const [width,height] of [[320,640],[375,812],[430,932],[412,1650],[768,1024],[2160,3840]]) {
      for (const format of ['full','square']) {
        const frame = plan({width,height,format,deviceMemory})
        if (!frame) continue
        assert.ok(frame.width * frame.height <= limit)
        assert.ok(frame.height <= (format === 'full' ? 1280 : 3072))
        assert.ok(frame.dpr <= 3)
        for (const axis of ['width','height']) {
          const span = axis === 'width' ? width : height
          assert.equal(frame[axis], Math.floor(span * frame.dpr))
          assert.ok(frame[axis] > Math.floor(span * phone.dpr))
        }
      }
    }
  }
})

function mock(){
  let scale=.8
  const changes=[]
  return {
    changes,capabilities:{maxTextureSize:8192},getRenderTarget:()=>null,
    getContext:()=>({isContextLost:()=>false}),
    getPixelRatio:()=>scale,setPixelRatio(n){scale=n;changes.push(n)},
  }
}
test('提高下一次真实曝光的分辨率，下帧还原一次',()=>{
  const gl=mock()
  const restore=raisePhotoFrame(gl,{...phone,deviceMemory:4})
  assert.deepEqual(gl.changes,[2])
  restore()
  restore()
  assert.deepEqual(gl.changes,[2,.8])
})
test('屏幕翻转或画质改变后不写回过时倍率，反馈和离屏渲染不受影响',()=>{
  const gl=mock()
  const restore=raisePhotoFrame(gl,{...phone,deviceMemory:4})
  gl.setPixelRatio(1.1)
  restore()
  assert.deepEqual(gl.changes,[2,1.1])
  assert.equal(raisePhotoFrame(gl,{...phone,kind:'report'}),undefined)
  gl.getRenderTarget=()=>({})
  assert.equal(raisePhotoFrame(gl,phone),undefined)
  assert.deepEqual(gl.changes,[2,1.1])
})
