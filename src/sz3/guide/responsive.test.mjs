import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PerspectiveCamera} from 'three'
import {painter} from './paint.js'
import {view} from './camera.js'
import {targets} from './targets.js'

const css=readFileSync(new URL('./guide.css',import.meta.url),'utf8')
test('responsive styles preserve safe areas and never intercept a pointer',()=>{
  assert.match(css,/\.city-street \.sz-guide\s*\{[^}]*position: fixed;[^}]*pointer-events: none;/)
  assert.match(css,/\.sz-guide \*, \.sz-guide \*::after \{ pointer-events: none/)
  assert.doesNotMatch(css,/pointer-events:\s*auto/)
  assert.match(css,/text-wrap: balance/)
  assert.match(css,/\.sz-guide-tip > span \{[^}]*inline-block;[^}]*max-width: 100%/)
  for (const side of ['left','right','top','bottom']) assert.ok(css.includes('env(safe-area-inset-'+side))
  assert.match(css,/max-width: min\(424px, 100% - 2 \* \(var\(--guide-inset\) \+ var\(--guide-gap\)\)\)/)
  assert.match(css,/\.sz-guide-tip \{[^}]*left: 50%;[^}]*translateX\(-50%\)/)
  assert.match(css,/:has\(\.szhud-toast\)[^{]*:not\(\[data-id="arrival"\]\) \{ visibility: hidden/)
  assert.match(css,/\.sz-guide\[data-toast\] \.sz-guide-tip\[data-id="arrival"\] \{\s*display: block;/)
  assert.match(css,/\.sz-guide-tip\[data-id\]\s*\{\s*top: max\(var\(--guide-top, 0px\), var\(--hud-notice, 0px\)\)/)
})

test('portrait and landscape activate separate rules with sufficient text width',()=>{
  const rules=[...css.matchAll(/@media \(orientation: (\w+)\) and \(max-(width|height): (\d+)px\) \{\s*\.city-street \.sz-guide \{ --guide-gap: (\d+)px; font-size: (\d+)px/g)]
  for (const [width,height,inset,expected,font] of [[375,812,0,351,13],[844,390,44,424,12],[320,568,0,296,13]]) {
    const active=rules.filter(([,mode,axis,bound])=>
      mode===(width>height?'landscape':'portrait') && ({width,height})[axis]<=Number(bound))
    assert.equal(active.length,1)
    const [,,,,gap,size]=active[0]
    assert.equal(Number(size),font)
    assert.equal(Math.min(424,width-2*(inset+Number(gap))),expected)
  }
})

test('arrival clears measured toast immediately and reflows after rotation',t=>{
  const original=[globalThis.document,globalThis.getComputedStyle]
  t.after(()=>{
    for (const [index,name] of ['document','getComputedStyle'].entries()) {
      if (original[index]===undefined) delete globalThis[name]
      else globalThis[name]=original[index]
    }
  })
  let bottom=84, toast=null, top, hasToast, company=false
  const rect=edge=>({getBoundingClientRect:()=>({width:90,height:32,top:edge-32,bottom:edge,left:15,right:105})})
  globalThis.document={querySelectorAll:selector=>{
    const hits=selector.includes('.city-balance')?[rect(bottom),...(toast?[toast]:[])]:[]
    if(company&&selector.includes('.meet-beacon')) hits.push(rect(145))
    if(company&&selector.includes('.meet-beacon>span')) hits.push(rect(185))
    return hits
  }}
  globalThis.getComputedStyle=()=>({paddingLeft:'0px',paddingRight:'0px',paddingTop:'0px',paddingBottom:'0px'})
  const badge={dataset:{kind:'car'},hidden:true,style:{setProperty(){}},lastElementChild:{},
    toggleAttribute:(_,value)=>{badge.edge=value}}
  const layer={clientWidth:375,clientHeight:812,querySelectorAll:()=>[badge],
    style:{setProperty:(key,value)=>{assert.equal(key,'--guide-top');top=value}},
    toggleAttribute:(_,value)=>{hasToast=value}}
  const paint=painter(layer)
  const arrival={id:'arrival'}
  const car={x:0,z:12,groundY:.07}
  const points=targets([0,0],car,car,null,null)
  t.after(()=>{view.camera=null})
  view.camera=new PerspectiveCamera(55,375/812,.045,480)
  view.camera.position.y=.5
  view.camera.updateMatrixWorld()
  paint(0,null,arrival,points,[0,0],0)
  assert.equal(badge.hidden,false)
  assert.equal(badge.edge,true)
  assert.equal(badge.lastElementChild.textContent,'上车 12m')
  assert.equal(top,'94px')
  toast=rect(143)
  view.camera.rotation.y=Math.PI
  view.camera.updateMatrixWorld()
  paint(1,toast,arrival,points,[0,0],Math.PI)
  assert.equal(badge.edge,false)
  assert.equal(badge.lastElementChild.textContent,'上车')
  const [,px,py]=badge.style.transform.match(/translate3d\((\d+)px,(\d+)px,0\)/)
  assert.ok(Math.abs(Number(px)-375/2)<=.5)
  assert.equal(Number(py),388)
  assert.equal(top,'153px')
  assert.equal(hasToast,true)
  // Once React commits, the real wrapped banner may be lower than the initial estimate.
  const banner={getBoundingClientRect:()=>({left:40,right:335,top:360,bottom:415,height:55})}
  layer.querySelector=()=>banner
  paint(1.5,toast,arrival,points,[0,0],Math.PI)
  const [,x,y]=badge.style.transform.match(/translate3d\((\d+)px,(\d+)px,0\)/).map(Number)
  assert.ok(y+16<=360 || y-16>=415 || x+46<=40 || x-46>=335)
  toast=null
  paint(2,null,arrival,[])
  assert.equal(badge.hidden,true)
  assert.equal(top,'94px')
  assert.equal(hasToast,false)
  company=true
  paint(260,null,arrival,[])
  assert.equal(top,'195px')
  company=false
  layer.clientWidth=844
  layer.clientHeight=390
  bottom=72
  paint(270,null,arrival,[])
  assert.equal(top,'82px')
  assert.equal(hasToast,false)
})
