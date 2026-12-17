import test from 'node:test'
import assert from 'node:assert/strict'
import {advanceTransmission,newTransmission} from '../../drive/transmission.js'
import {specFor} from '../../drive/powertrain.js'
import {movementControls} from '../guide/controls.js'
import {bindPaddleNotice} from './paddleNotice.js'

function rig(touch,id='gpt-992-gt3'){
  const spec=specFor({id})
  const v={spec,...newTransmission(spec),driving:true,condition:100,speed:0,gear:1,
    throttle:1,brake:1,engineTime:10}
  const instruction={textContent:''},bar={},time={},charge={hidden:true}
  const panel={hidden:true,querySelector:key=>({
    '[role=status]':instruction,progress:bar,output:time,'.sz-paddle-charge':charge,
  })[key]}
  const root={dataset:{},querySelector:key=>key==='.sz-paddle-status'?panel:null}
  const draw=bindPaddleNotice(root,v,touch)
  const advance=frames=>{
    for(let i=0;i<frames;i++)advanceTransmission(v,spec,1/60)
    draw(true)
  }
  draw(true)
  return {v,root,panel,charge,bar,time,instruction,advance,draw}
}

for(const touch of [false,true])test((touch?'触屏':'键盘')+'弹射进度跟随动力系统，满两秒才显示就绪，松脚刹弹出',()=>{
  for(const id of ['gpt-992-gt3','city-crossover']){
    const {v,root,panel,charge,bar,time,instruction,advance}=rig(touch,id)
    assert.equal(bar.max,2)
    assert.equal(panel.hidden,true)
    advance(1)
    assert.equal(panel.hidden,false)
    assert.equal(charge.hidden,false)
    assert.equal(time.textContent,'0.0 / 2 s')
    assert.match(instruction.textContent,touch?/油门.*脚刹.*2 秒/:/W\+S.*2 秒/)
    assert.doesNotMatch(instruction.textContent,/Shift|手刹/)
    advance(59)
    assert.equal(bar.value,1)
    assert.equal(time.textContent,'1.0 / 2 s')
    advance(59)
    assert.equal(bar.value,1.9)
    assert.equal(root.dataset.ready,'false')
    assert.doesNotMatch(instruction.textContent,/READY/)
    advance(1)
    assert.equal(v.gear,1)
    assert.equal(bar.value,2)
    assert.equal(time.textContent,'2.0 / 2 s')
    assert.equal(root.dataset.ready,'true')
    assert.match(instruction.textContent,touch?/READY.*保持油门.*松脚刹/:/READY.*按住 W.*松 S/)
    assert.doesNotMatch(instruction.textContent,/Shift|手刹/)
    v.brake=0
    advance(1)
    assert.ok(v.launchDrive>0)
    assert.equal(charge.hidden,true)
    assert.equal(bar.value,0)
    assert.equal(instruction.textContent,'弹射起步')
  }
})

test('松油取消、停车手刹和切换相机状态均不保留旧就绪条',()=>{
  for(const frames of [5,60,120]){
    const {v,root,panel,charge,bar,time,instruction,advance,draw}=rig(false)
    advance(frames)
    draw(false)
    assert.equal(root.dataset.ready,'false')
    assert.equal(panel.hidden,true)
    assert.equal(charge.hidden,true)
    assert.equal(time.textContent,'')
    v.throttle=0
    advance(1)
    assert.equal(v.launchDrive,0)
    assert.equal(bar.value,0)
    assert.equal(charge.hidden,true)
    assert.equal(panel.hidden,true)
    v.throttle=1
    v.handbrake=true
    advance(140)
    assert.equal(panel.hidden,true)
    assert.equal(instruction.textContent,'')
    v.paddleNote='自动换挡'
    advance(1)
    assert.equal(panel.hidden,false)
    assert.equal(charge.hidden,true)
    assert.equal(instruction.textContent,'自动换挡')
  }
})

test('帮助使用原地双踏板和明确的取消手势，行驶中的 Shift 独立说明',()=>{
  const entries=movementControls.filter(([name])=>name==='弹射起步')
  assert.equal(entries.length,1)
  const [,pc,touch]=entries[0]
  assert.match(pc,/停稳.*W\+S.*2 秒.*一挡.*按住 W.*松 S.*松 W 取消/)
  assert.match(touch,/双拇指.*油门.*刹车.*脚刹.*2 秒.*一挡.*只松脚刹.*松油门取消/)
  assert.doesNotMatch(pc+touch,/Shift|手刹/)
  assert.ok(movementControls.some(([,pc])=>/后驱车行驶中.*Shift.*补油/.test(pc)))
})
