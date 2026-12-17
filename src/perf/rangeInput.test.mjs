import test from 'node:test'
import assert from 'node:assert/strict'
import {rangeEvents} from './rangeInput.js'

function setup(){
  const values=[],press={current:null}
  const events=()=>rangeEvents(press,n=>values.push(n))
  const put=value=>events().onChange({target:{value:String(value)}})
  const point=(x,y,id=5)=>({clientX:x,clientY:y,pointerId:id,pointerType:'touch',isPrimary:id===5})
  const dispatch=(method,...args)=>events()['onPointer'+method](point(...args))
  return {values,put,dispatch,events,point}
}
test('手指从滑条左边缘起步向上滚动，设置不应跳到最小值',()=>{
  for(const end of ['Up','Cancel']){
    const {values,put,dispatch}=setup()
    dispatch('Down',17,414);put(.6)
    dispatch('Move',18,409)
    dispatch('Move',16,396);put(.65)
    dispatch(end,58,320)
    assert.deepEqual(values,[])
    put(1.2)
    assert.deepEqual(values,[1.2])
  }
})
test('触摸轻点预览在抬起时提交，按住时其他手指不能替它确认',()=>{
  const {values,put,dispatch}=setup()
  dispatch('Down',48,200);put(.8)
  dispatch('Down',20,55,8)
  dispatch('Up',20,55,8)
  assert.deepEqual(values,[])
  dispatch('Up',49,202)
  assert.deepEqual(values,[.8])
})
test('横拖立即更新，键盘与鼠标无需等待按键松开',()=>{
  const {values,put,dispatch,events,point}=setup()
  dispatch('Down',48,200);put(.8)
  dispatch('Move',62,202);put(.85)
  assert.deepEqual(values,[.8,.85])
  dispatch('Up',64,200)
  put(.9)
  events().onPointerDown({...point(10,1),pointerType:'mouse'})
  put(.7)
  assert.deepEqual(values,[.8,.85,.9,.7])
})
test('丢失捕获与收到抬起时才看见的竖滑都不提交',()=>{
  const {values,put,dispatch,events,point}=setup()
  dispatch('Down',30,401);put(.65)
  events().onLostPointerCapture(point(30,398))
  dispatch('Down',31,400);put(.6)
  dispatch('Up',33,388)
  assert.deepEqual(values,[])
})
