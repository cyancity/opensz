import test from 'node:test'
import assert from 'node:assert/strict'
import {animateEyes} from './portrait.js'

function skin(gender,glasses){
  const material={},blink={value:.45}
  const focus=animateEyes(material,blink,{gender,glasses})
  const shader={uniforms:{},fragmentShader:'#include <common>\n#include <map_fragment>'}
  material.onBeforeCompile(shader)
  assert.equal(shader.uniforms.avatarBlink,blink)
  const detail=shader.uniforms.portraitDetail.value
  return {detail,focus,blink,shader}
}
test('optics follow the actual output resolution and only the selected subject',()=>{
  const a=skin('female',true),b=skin('male',false)
  assert.deepEqual(a.detail.toArray(),[0,1,.7])
  assert.deepEqual(b.detail.toArray(),[0,0,1])
  // One GPU program. There is no second material or portrait texture.
  assert.equal(a.shader.fragmentShader,b.shader.fragmentShader)
  a.focus({width:3840,height:2160})
  assert.equal(a.detail.x,1/3)
  assert.equal(a.blink.value,.45)
  assert.equal(b.detail.x,0)
  b.focus({width:780,height:1560},true)
  assert.equal(b.detail.x,1280/1560)
  assert.equal(b.blink.value,0)
  assert.equal(a.blink.value,.45)
  a.focus({width:390,height:844})
  assert.equal(a.detail.x,1)
  a.focus()
  assert.equal(a.detail.x,0)
  b.focus({width:NaN,height:0})
  assert.equal(b.detail.x,0)
})
