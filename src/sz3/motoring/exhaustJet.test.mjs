import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferGeometry, BufferAttribute, Color} from 'three'
import {CARS} from '../../cars/registry.js'
import {specFor} from '../../drive/powertrain.js'
import {createExhaust, exhaustTips, sampleExhaust} from './exhaust.js'
import {flame, createJetBuffers, bindTips, updateJet, fragment} from './exhaustJet.js'

function fixture() {
  const {positions,nozzles,uniforms} = createJetBuffers()
  const geometry = new BufferGeometry()
  geometry.setAttribute('position',new BufferAttribute(positions,3))
  geometry.setAttribute('nozzle',new BufferAttribute(nozzles,2))
  return {geometry,uniforms}
}

test('白芯、蓝青外焰与颗粒使用受限的线性亮度，补光不染红尾部', () => {
  const luminance = ([r,g,b]) => .2126*r + .7152*g + .0722*b
  for (const c of [flame.rim,flame.mantle,flame.core,flame.fleck]) {
    const [r,g,b] = c
    assert.ok(0 < r && r < g && g < b && b <= 1.2)
    assert.ok(fragment.includes('vec3('+c+')'))
    assert.ok(luminance(c) <= 1.08)
  }
  assert.ok(luminance(flame.core) >= 1 && flame.core[0] >= .88)
  assert.ok(luminance(flame.fleck) < .9)
  assert.ok(luminance(flame.mantle) > .46 && flame.mantle[0] < .1)
  assert.ok(flame.rim[2] > .85 && luminance(flame.rim) < .25)
  const light = new Color(flame.light)
  assert.ok(light.r < light.g && light.g < light.b)
  assert.ok(flame.intensity > 0 && flame.intensity <= .022)
})

test('单个缓冲区按尾管数绑定，颗粒只在回火时提交，模式切换不重新上传顶点', () => {
  const {geometry,uniforms} = fixture()
  const {position,nozzle} = geometry.attributes
  assert.equal(position.count,44)
  assert.equal(nozzle.count,44)
  const out = createExhaust()
  for (const id of ['gpt-m4-f82','city-hatch','gpt-992-gt3','gpt-revuelto']) {
    const tips = out.tips = exhaustTips({spec:{id}})
    bindTips(geometry,tips)
    const n = tips.length
    const versions = [position.version,nozzle.version]
    for (let i=0; i<n; i++) {
      const {x,y,z,radius} = tips[i]
      for (let j=0; j<11; j++) {
        const index = j<8 ? 8*i+j : 8*n+3*i+j-8
        const pos = [position.getX(index),position.getY(index),position.getZ(index)]
        assert.deepEqual(pos,[x,y,z].map(Math.fround))
        assert.equal(nozzle.getY(index),Math.fround(radius))
        const expected = j<8 ? j/7 : -(j-8+.5)/3
        assert.equal(nozzle.getX(index),Math.fround(expected))
      }
    }
    for (const level of [0,1,.5,.1,0]) {
      out.flash = level
      out.vapour = level ? 0 : .12
      updateJet(geometry,uniforms,out,11)
      assert.deepEqual(geometry.drawRange,{start:0,count:n*(level ? 11 : 8)})
      assert.equal(uniforms.flash.value,level)
      assert.equal(uniforms.vapour.value,out.vapour)
      assert.equal(uniforms.seconds.value,level ? 0 : 11)
      assert.deepEqual([position.version,nozzle.version],versions)
    }
  }
})

test('短长两种点火按音频时钟走完，切后台暂停、跳帧与会话结束后无残留', () => {
  const out = createExhaust()
  const {geometry,uniforms} = fixture()
  const ctx = {currentTime:0,state:'running'}
  const backfire = {serial:0,at:5.6,duration:.08}
  const v = {spec:{id:'gpt-992-gt3',idle:900},group:{visible:true},driving:true,condition:100,
    engineRpm:7000,throttle:0,speed:30,_snd:{ctx,_coastFx:{backfire}}}
  bindTips(geometry,exhaustTips(v))
  const dark = () => {
    assert.equal(sampleExhaust(out,v,false),false)
    assert.deepEqual([out.elapsed,out.phase,out.flash,out.serial],[0,0,0,0])
  }
  for (const duration of [.08,.15]) {
    backfire.duration = duration
    backfire.serial++
    backfire.at += .2
    ctx.currentTime = backfire.at - .0001
    dark()
    for (const t of [0,.2,.875]) {
      ctx.currentTime = backfire.at + duration*t
      assert.equal(sampleExhaust(out,v,false),true)
      updateJet(geometry,uniforms,out,845.3)
      assert.equal(uniforms.burst.value,backfire.serial)
      assert.ok(Math.abs(uniforms.phase.value-t)<1e-12)
      assert.ok(Math.abs(uniforms.seconds.value-duration*t)<1e-12)
      const expected = (1-t*t)*(.91+.09*Math.cos(duration*t*139))
      assert.ok(Math.abs(uniforms.flash.value-expected)<1e-12)
    }
    ctx.state = 'suspended'
    dark()
    ctx.state = 'running'
    ctx.currentTime = backfire.at + duration
    dark()
    ctx.currentTime += 1.5
    dark()
  }
})

test('全车型回火发射点数量等于排气口数量，GT3 严格为双口白蓝火焰', () => {
  const expected = {
    'city-hatch':1, 'city-crossover':0, 'gpt-evija':0, 'gpt-992-gt3':2,
    'gpt-m4-f82':4, 'gpt-emira':2, 'gpt-964-rs':1, 'gpt-aventador-svj':2, 'gpt-revuelto':4,
  }
  const {geometry,uniforms} = fixture()
  const {position,nozzle} = geometry.attributes
  const entries = [
    ...CARS.map(m => ({id:m.id, vehicle:{spec:specFor(m)}})),
    {id:'moto', vehicle:{kind:'moto', spec:specFor(null,'moto')}},
  ]
  expected.moto = 1
  for (const {id, vehicle} of entries) {
    const tips = exhaustTips(vehicle)
    assert.equal(tips?.length ?? 0, expected[id], id)
    if (!tips) continue
    bindTips(geometry, tips)
    const out = {...createExhaust(), tips, flash:1, phase:.1, elapsed:.01, serial:3}
    updateJet(geometry, uniforms, out, 0)
    assert.equal(geometry.drawRange.start, 0)
    assert.equal(geometry.drawRange.count, tips.length * 11)
    const emitters = new Map()
    for (let i = 0; i < geometry.drawRange.count; i++) {
      const key = `${position.getX(i).toFixed(4)},${position.getY(i).toFixed(4)},${position.getZ(i).toFixed(4)}`
      const entry = emitters.get(key) ?? {body:0, flecks:0}
      entry[nozzle.getX(i) < 0 ? 'flecks' : 'body']++
      emitters.set(key, entry)
    }
    assert.equal(emitters.size, expected[id], id + ' 发射点数应等于排气口数')
    for (const counts of emitters.values()) assert.deepEqual(counts, {body:8, flecks:3})
  }
})
