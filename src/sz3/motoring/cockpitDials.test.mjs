import test from 'node:test'
import assert from 'node:assert/strict'
import {VEHICLE_SPECS} from '../../drive/powertrain.js'
import {createDials, readDials} from './cockpitDials.js'

const cars = Object.values(VEHICLE_SPECS).filter(s => !s.bike)
const gt3 = VEHICLE_SPECS['gpt-992-gt3']
const classic = VEHICLE_SPECS['gpt-964-rs']

function drive(spec = gt3) {
  return {spec, gear:2, speed:37, engineRpm:4176}
}

function surface(vector = true) {
  const labels = [], rings = [], lines = []
  const ctx = {
    fillRect() {},
    fillText(text,x,y,width) {
      const size = Number(this.font.match(/(\d+)px/)[1])
      labels.push({text,x,y,width,size})
    },
  }
  if (vector) Object.assign(ctx,{
    beginPath() {}, stroke() {}, fill() {}, moveTo() {},
    lineTo(x,y) { lines.push([x,y]) },
    arc(x,y,r,start,end) {
      if (start === 0 && end === Math.PI*2 && r >= 25) rings.push([x,y,r])
    },
  })
  return {ctx,labels,rings,lines,getContext:() => ctx}
}

test('读数沿用旧 gear，mode 取实际挡位和手动状态；复用 out 不残留', () => {
  const out = {}, v = drive()
  for (const [gear,manual,legacy,mode] of [
    [1,false,1,'D1'],[2,false,2,'D2'],[1,true,1,'M1'],[2,true,2,'M2'],
    [-1,true,'R','R'],[0,true,'N','N'],
  ]) {
    Object.assign(v,{gear,manual})
    assert.equal(readDials(v,out),out)
    assert.deepEqual([out.gear,out.mode,out.kph,out.rpm],[legacy,mode,133,4200])
  }
  v.spec = VEHICLE_SPECS['city-crossover']
  v.gear = 1
  readDials(v,out)
  assert.deepEqual([out.id,out.gear,out.mode,out.electric],['city-crossover','D','D',true])
  readDials({speed:-4.4,gear:-1,engineRpm:-1},out)
  assert.deepEqual([out.id,out.kph,out.gear,out.mode,out.rpm,out.limit],[undefined,16,'R','R',0,8000])
})

test('九款主读数布局各异，最大速度、红线和挡位均在画布内；窄屏保留大字', () => {
  const layouts = new Set()
  for (const spec of cars) {
    const canvas = surface(), dials = createDials(canvas)
    const v = {...drive(spec),gear:spec.gears.length,speed:spec.top,engineRpm:spec.redline}
    for (const compact of [false,true]) {
      canvas.labels.length = 0
      const version = dials.map.version
      dials.update(v,0,compact)
      assert.equal(dials.map.version,version+1)
      const expected = [spec.electric ? 'D' : 'D'+v.gear, String(spec.kph), String(spec.redline)]
      const positions = expected.map((value,i) => {
        const entry = canvas.labels.find(l => l.text === value)
        assert.ok(entry,spec.id+' '+value)
        const {x,y,width,size} = entry
        assert.ok(size >= (compact ? [80,125,60] : [60,55,38])[i],spec.id)
        assert.ok(x-width/2 >= 0 && x+width/2 <= canvas.width,spec.id)
        assert.ok(y-size*.4 >= 0 && y+size*.4 <= canvas.height,spec.id)
        return [x,y,size]
      })
      if (!compact) layouts.add(JSON.stringify(positions))
    }
    dials.map.dispose()
  }
  assert.equal(layouts.size,9)
})

test('完整与窄屏都跟随实际换挡，倒车只显示速度绝对值，空挡滑行不归零', () => {
  for (const spec of cars) {
    const canvas = surface(), dials = createDials(canvas), v = drive(spec)
    const states = spec.electric ? [[1,false,'D']] :
      [[1,false,'D1'],[2,false,'D2'],[2,true,'M2'],[1,true,'M1']]
    states.push([-1,false,'R'],[0,false,'N'])
    for (const compact of [false,true]) {
      for (const [gear,manual,mode] of states) {
        Object.assign(v,{gear,manual,speed:gear < 0 ? -4.4 : 4.4})
        canvas.labels.length = 0
        dials.update(v,.05,compact)
        for (const text of [mode,'16','4200']) {
          assert.ok(canvas.labels.some(l => l.text === text && l.size >= 38),spec.id+' '+text)
        }
      }
    }
    dials.map.dispose()
  }
})

test('GT3 中置大表、964 五圆、M4 对称双表；仅前两者响应踏板输入', () => {
  for (const [spec,centres] of [
    [gt3,[77,240,403]], [classic,[28,109,240,371,452]], [VEHICLE_SPECS['gpt-m4-f82'],[94,386]],
  ]) {
    const canvas = surface(), dials = createDials(canvas), v = drive(spec)
    dials.update(v,0)
    const radii = new Map()
    for (const [x,,r] of canvas.rings) radii.set(x,Math.max(radii.get(x)||0,r))
    assert.deepEqual([...radii.keys()].sort((a,b) => a-b),centres)
    if (spec === gt3) assert.ok(radii.get(240) > radii.get(77))
    const version = dials.map.version, last = canvas.lines.slice(-9)
    v.throttle = 1
    v.brake = .4
    dials.update(v,.05)
    assert.equal(dials.map.version,version+Number(spec === classic || spec === gt3))
    v.throttle = .999
    v.brake = .401
    dials.update(v,.05)
    assert.equal(dials.map.version,version+Number(spec === classic || spec === gt3))
    if (spec === classic) {
      assert.notDeepEqual(canvas.lines.slice(-9,-6),last.slice(0,3))
      assert.notDeepEqual(canvas.lines.slice(-6,-3),last.slice(3,6))
    }
    dials.map.dispose()
  }
})

test('最小 canvas 仍可读五项，车型、模式及布局切换时更新，静止不重复上传', () => {
  assert.equal(createDials(null),null)
  assert.equal(createDials({getContext:() => null}),null)
  const canvas = surface(false), dials = createDials(canvas), v = drive()
  const last = () => canvas.labels.slice(-5).map(l => l.text)
  Object.assign(v,{speed:-4.4,gear:-1,engineRpm:2873})
  dials.update(v,.016)
  assert.deepEqual(last(),['R','16','km/h','2850','RPM'])
  const version = dials.map.version
  v.engineRpm = 2866
  for (let i = 0; i < 120; i++) dials.update(v,1/60)
  assert.equal(dials.map.version,version)
  v.spec = {...v.spec,id:classic.id}
  dials.update(v,0)
  assert.equal(dials.map.version,version+1)
  dials.update(v,0,true)
  // 只有矩形和文字的 canvas 已经是简版，重复选择简版不更新。
  assert.equal(dials.map.version,version+1)
  v.gear = 2
  dials.update(v,.05,true)
  assert.equal(last()[0],'D2')
  v.manual = true
  dials.update(v,.05,true)
  assert.equal(last()[0],'M2')
  Object.assign(v,{spec:VEHICLE_SPECS['gpt-evija'],speed:32,gear:1})
  dials.update(v,.05)
  assert.deepEqual(last(),['D','115','km/h','2850','EV RPM'])
  dials.map.dispose()
})

test('30、60、144 fps 连续变速每秒各上传 20 次，长帧不补传', () => {
  for (const fps of [30,60,144]) {
    const dials = createDials(surface(false)), v = drive()
    dials.update(v,0)
    const version = dials.map.version
    for (let i = 1; i <= fps; i++) {
      v.speed = i
      dials.update(v,1/fps)
      assert.equal(dials.map.version,version+Math.floor(i*20/fps))
    }
    v.speed = 0
    dials.update(v,1)
    assert.equal(dials.map.version,version+21)
    dials.map.dispose()
  }
})

test('机械表静态刻度缓存随车型和红线重建，日常更新只重画指针和读数', () => {
  const canvas = surface(), layer = surface()
  let blits = 0
  canvas.ownerDocument = {createElement:() => layer}
  canvas.ctx.drawImage = source => { assert.equal(source,layer); blits++ }
  const dials = createDials(canvas), v = drive()
  dials.update(v,0)
  const count = layer.labels.length
  assert.ok(count > 0)
  v.engineRpm = 8950
  dials.update(v,.05)
  assert.equal(layer.labels.length,count)
  assert.equal(blits,2)
  v.spec = {...gt3,redline:8000}
  dials.update(v,.05)
  assert.ok(layer.labels.length > count)
  v.spec = classic
  dials.update(v,0)
  assert.ok(layer.labels.some(l => l.text === 'BRK'))
  assert.equal(blits,4)
  dials.map.dispose()
})
