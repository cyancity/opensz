import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {touchLayout,placeStick} from './layout.js'
import {touchDefaults} from './preferences.js'
import {pullDistance} from './gasSlide.js'
import {fixedRegions} from './custom/regions.js'
import {liveLayout} from './custom/layout.js'
import {readProfile} from './custom/profile.js'

// Controls measures its client box after subtracting all four safe insets.
const screens=[[375,812],[375,595],[375,812-44-34],[375,595-44-34],
  [320,535],[390,844],[844,390],[844-47-47,390-21],[788,335],[568,320],[667,375]]
const scales=[.6,1,1.3]
const clear=(a,b)=>Math.max(a.left-b.left-b.width,b.left-a.left-a.width,
  a.bottom-b.bottom-b.height,b.bottom-a.bottom-a.height)

test('paddles leave a clear gas pull and standalone handbrake in either hand, including safe insets',()=>{
  const profile=readProfile('local')
  const boxes=[...screens,[320,480],[412,863],[768,1024],[1024,768],[280,460],[535,300],[320,340],[360,640],[430,932]]
  for(const [width,height] of boxes)for(const mirror of [false,true])
    for(const buttonSize of scales)for(const stickSize of scales){
      const settings={...touchDefaults,mirror,buttonSize,stickSize}
      const {buttons}=liveLayout(width,height,settings,'car',profile)
      const stock=touchLayout(width,height,settings,true)
      const regions=fixedRegions({width,height,settings,kind:'car'},stock)
        .filter(area=>area.id==='paddles')
      assert.equal(regions.length,3)
      const gas=buttons.right,raised=gas.bottom+gas.height/2+pullDistance(gas.width)+5
      assert.ok(raised<height&&buttons.park)
      for(const p of regions){
        assert.ok(p.left>=0&&p.bottom>=0&&p.left+p.width<=width&&p.bottom+p.height<=height)
        const distance=(x,y)=>Math.hypot(Math.max(0,p.left-x,x-p.left-p.width),Math.max(0,p.bottom-y,y-p.bottom-p.height))
        assert.ok(distance(gas.left+gas.width/2,raised)>0)
        for(const b of Object.values(buttons))
          assert.ok(distance(b.left+b.width/2,b.bottom+b.height/2)>=b.width/2-.001)
      }
    }
})

test('the full floating field and clamped pad clear every action including all three nearby slots',()=>{
  for(const [w,h] of screens)for(const buttonSize of scales)for(const stickSize of scales)
    for(const mirror of [false,true])for(const driving of [false,true]){
      const prefs={...touchDefaults,buttonSize,stickSize,mirror}
      const {zone,pad,buttons}=touchLayout(w,h,prefs,driving)
      const tag=[w,h,buttonSize,stickSize,mirror,driving].join('/')
      if(!driving)assert.ok(buttons.car&&buttons.near2&&buttons.near3)
      for(const [name,key] of Object.entries(buttons)){
        assert.ok(key.left>=0&&key.bottom>=0&&key.left+key.width<=w&&key.bottom+key.height<=h,tag+name)
        assert.ok(clear(zone,key)>=11.999,tag+name)
        for(const fixed of [false,true]){
          const active=placeStick(zone,pad,key.left+key.width/2-zone.left,key.bottom+key.height/2,fixed)
          assert.ok(active.left>=0&&active.bottom>=0&&active.left+active.width<=zone.width+.001&&
            active.bottom+active.height<=zone.height+.001,tag+name)
          assert.ok(clear({...active,left:active.left+zone.left},key)>=11.999,tag+name)
        }
      }
    }
})

test('landscape keeps the compressed final arc key inside the safe edge and the upper row below the HUD',()=>{
  for(const [w,h] of screens)if(w>h)for(const buttonSize of scales)for(const mirror of [false,true]){
    const {buttons}=touchLayout(w,h,{...touchDefaults,buttonSize,mirror},false)
    const {run,near2,near3}=buttons
    const margin=mirror?run.left:w-run.left-run.width
    assert.ok(Math.abs(margin-7)<.001)
    for(const key of [near2,near3])assert.ok(h-key.bottom-key.height>=Math.min(96,h*.26))
  }
})

test('assist keeps the 40px icons and labels in their own half outside the scaled brake column',()=>{
  const css=readFileSync(new URL('./touch.css',import.meta.url),'utf8')
  const [,column,gap,radius]=css.match(/--turn-clear:calc\((\d+)px \+ (\d+)px \+ (\d+)px\)/).map(Number)
  assert.equal(2*radius,40)
  assert.equal(gap,12)
  assert.ok(css.includes('--turn-pad:max(12%,calc(2 * var(--turn-clear) - 50%))'))
  for(const side of ['left','right'])assert.ok(css.includes('[data-slot=turn-'+side+'] {padding-'+side+':var(--turn-pad)}'))
  for(const [w,h] of screens)if(h>w)for(const buttonSize of scales)for(const mirror of [false,true]){
    const {buttons}=touchLayout(w,h,{...touchDefaults,portrait:'assist',buttonSize,mirror},true)
    const inset=w/4+Math.max(.12*w,2*(column+gap+radius)-w/2)/2
    assert.ok(inset+radius<=w/2)
    for(const key of Object.values(buttons)){
      const reach=mirror?key.left+key.width:w-key.left
      assert.ok(inset-radius-reach>=gap)
    }
    if(w===375&&h===812&&buttonSize===1.3)assert.equal(buttons.left.width,83)
  }
})
