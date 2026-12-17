import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Matrix4} from 'three'
import {touchLayout} from '../touch/layout.js'
import {painter} from './paint.js'
import {view} from './camera.js'

const rect=(left,top,width,height)=>({left,top,width,height,right:left+width,bottom:top+height})
const separate=(a,b,gap=0)=>a.right+gap<=b.left||b.right+gap<=a.left||
  a.bottom+gap<=b.top||b.bottom+gap<=a.top
function mockHud(t){
  const boxes=new Map()
  const doc=globalThis.document,css=globalThis.getComputedStyle,original=view.camera
  t.after(()=>{
    if(doc===undefined)delete globalThis.document
    else globalThis.document=doc
    if(css===undefined)delete globalThis.getComputedStyle
    else globalThis.getComputedStyle=css
    view.camera=original
  })
  globalThis.document={querySelectorAll:selector=>selector.split(',').flatMap(name=>
    (boxes.get(name)??[]).map(box=>({getBoundingClientRect:()=>box})))}
  globalThis.getComputedStyle=layer=>layer.insets
  return boxes
}
const style=()=>({
  setProperty(name,value){this[name]=parseFloat(value)},
  removeProperty(name){delete this[name]}
})

test('arrival uses the measured lines, live toast and mounted keys, then returns to centre',t=>{
  const boxes=mockHud(t)
  const css=readFileSync(new URL('./guide.css',import.meta.url),'utf8')
  for(const name of ['--guide-center','--guide-drop','--guide-width'])assert.ok(css.includes('var('+name+','))
  for(const [w,h,l,r,top,bottom] of [[375,595,0,0,0,0],[375,595,0,0,44,34],
    [375,812,0,0,44,34],[844,390,47,21,0,21]])for(const mirror of [false,true]){
    const {buttons}=touchLayout(w-l-r,h-top-bottom,{stickSize:1,buttonSize:1.3,mirror},false)
    const actions=Object.values(buttons).map(b=>rect(l+b.left,h-bottom-b.bottom-b.height,b.width,b.height))
    const banner={style:style(),getBoundingClientRect(){
      const s=this.style,width=Math.min(287,s['--guide-width']??424)
      const y=Math.max(top+140,layer.style['--guide-top'])+(s['--guide-drop']??0)
      return rect((s['--guide-center']??w/2)-width/2,y,width,width<260?75:54)
    }}
    const layer={clientWidth:w,clientHeight:h,style:style(),toggleAttribute(){},
      insets:{paddingLeft:l,paddingRight:r,paddingTop:top,paddingBottom:bottom},
      querySelectorAll:()=>[],querySelector:()=>banner}
    const paint=painter(layer),tip={id:'arrival'}
    const toast=rect(l+10,top+120,210,32)
    boxes.set('.szhud-toast',[toast])
    for(const count of [6,8,0]){
      const keys=actions.slice(0,count)
      boxes.set('.sz-touch-actions button',keys)
      paint(count===6?0:count===8?260:520,toast,tip,[])
      const box=banner.getBoundingClientRect()
      assert.ok(box.top>=toast.bottom+10&&box.bottom<=h-bottom&&box.left>=l&&box.right<=w-r)
      for(const key of keys)assert.ok(separate(box,key,8),JSON.stringify({w,h,mirror,box,key}))
      if(!count)assert.deepEqual(box,rect((w-287)/2,toast.bottom+10,287,54))
    }
  }
})

test('the whole edge label clears the live enforcement badge and minimap',t=>{
  const boxes=mockHud(t)
  const map=rect(257,12,64,64),badge=rect(269,88,94,32)
  boxes.set('.szhud-minimap',[map])
  boxes.set('.sz-order-badge',[badge])
  const marker={hidden:true,dataset:{kind:'car'},style:style(),lastElementChild:{},toggleAttribute(){}}
  const render=painter({clientWidth:375,clientHeight:812,style:style(),toggleAttribute(){},
    insets:{paddingLeft:0,paddingRight:0,paddingTop:0,paddingBottom:0},querySelectorAll:()=>[marker]})
  view.camera={matrixWorldInverse:new Matrix4(),projectionMatrix:new Matrix4()}
  render(0,null,null,[{kind:'car',x:1.2,y:1.23,z:0,action:'上车',metres:6}],[0,0],0)
  assert.equal(marker.hidden,false)
  const [,x,y]=marker.style.transform.match(/translate3d\((\d+)px,(\d+)px/).map(Number)
  const label=rect(x-46,y-16,92,32)
  assert.ok(separate(label,map)&&separate(label,badge))
})
