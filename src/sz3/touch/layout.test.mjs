import test from 'node:test'
import assert from 'node:assert/strict'
import {touchLayout,placeStick} from './layout.js'
import {touchDefaults} from './preferences.js'

const sizes=[[320,535],[375,812],[390,844],[430,800],[600,820],[568,320],[667,375],[788,335],[844,390],[1180,820]]
const circle=b=>[b.left+b.width/2,b.bottom+b.height/2,b.width/2]
const close=(n,k)=>assert.ok(Math.abs(n-k)<.00001,n+' != '+k)
const collide=(a,b)=>Math.min(a.left+a.width,b.left+b.width)>Math.max(a.left,b.left)&&
  Math.min(a.bottom+a.height,b.bottom+b.height)>Math.max(a.bottom,b.bottom)

test('phone defaults use a portrait column, landscape fan and horizontal driving bar',()=>{
  const tall=touchLayout(375,812,touchDefaults,false)
  const wide=touchLayout(844,390,touchDefaults,false)
  const pedals=touchLayout(844,390,touchDefaults,true)
  const driving=touchLayout(375,812,touchDefaults,true)
  assert.equal(wide.pad.width,112)
  assert.equal(wide.zone.width,844*.45)
  assert.equal(wide.zone.height,390*.7)
  assert.equal(tall.zone.width,375*.72)
  assert.equal(tall.zone.height,812*.45)
  assert.equal(wide.buttons.left.width,72)
  assert.equal(wide.buttons.left.left,844-24-72)
  assert.equal(tall.buttons.left.width,60)
  assert.equal(tall.buttons.view.width,48)
  assert.equal(wide.buttons.view.width,52)
  assert.equal(pedals.buttons.right.width,76)
  assert.equal(pedals.buttons.left.width,56)
  assert.equal(driving.buttons.right.width,64)
  assert.equal(driving.buttons.left.width,52)
  assert.ok(driving.pad.width>2*driving.pad.height)
  assert.ok(driving.buttons.park.bottom>driving.buttons.left.bottom)
  assert.ok(driving.buttons.left.bottom>driving.buttons.right.bottom)
  assert.ok(driving.buttons.left.left<driving.buttons.right.left)
})

test('safe-area viewports, both hands, both portrait schemes and 60–130% sizing keep a 12px button gap',()=>{
  for(const [w,h] of sizes)for(const buttonSize of [.6,.9,1,1.3])for(const driving of [false,true])
    for(const portrait of ['thumbs','assist']){
      const prefs={...touchDefaults,buttonSize,stickSize:buttonSize,portrait}
      const model=touchLayout(w,h,prefs,driving)
      const flip=touchLayout(w,h,{...prefs,mirror:true},driving)
      const tag=[w,h,buttonSize,driving,portrait].join('/')
      assert.equal(model.assist,driving&&h>w&&portrait==='assist')
      assert.equal(!!model.buttons.right,!model.assist)
      close(model.zone.left+flip.zone.left+model.zone.width,w)
      close(model.pad.left+flip.pad.left+model.pad.width,model.zone.width)
      close(model.handX+flip.handX,w)
      const keys=Object.entries(model.buttons)
      for(const [i,[name,a]] of keys.entries()){
        const f=flip.buttons[name]
        close(a.left+f.left+a.width,w)
        close(a.bottom,f.bottom)
        assert.ok(a.left>=0&&a.bottom>=0&&a.left+a.width<=w&&a.bottom+a.height<=h&&a.width>=44,tag+' '+name)
        const [x,y,r]=circle(a)
        for(const [other,b] of keys.slice(i+1)){
          const [u,v,s]=circle(b)
          assert.ok(Math.hypot(x-u,y-v)-r-s>=11.999,tag+' '+name+' '+other)
        }
      }
    }
})

test('store actions occupy an empty lane before carrying or drinking in either hand',()=>{
  for(const [w,h] of sizes)for(const mirror of [true,false])for(const buttonSize of [.6,1,1.3]){
    const layout=touchLayout(w,h,{...touchDefaults,mirror,stickSize:buttonSize,buttonSize},false)
    const half=layout.portrait?90:layout.compact?76:106
    const hand={left:layout.handX-half,bottom:layout.handBottom,width:half*2,height:54}
    assert.ok(hand.left>=0&&hand.left+hand.width<=w)
    const pad={...layout.pad,left:layout.zone.left+layout.pad.left}
    for(const key of [pad,...Object.values(layout.buttons)])
      assert.equal(collide(key,hand),false,JSON.stringify({w,h,buttonSize,mirror,key,hand}))
  }
})

test('floating origins track a press and clamp a full radius inside the usable safe area',()=>{
  for(const [w,h] of sizes)for(const driving of [false,true]){
    const {zone,pad}=touchLayout(w,h,touchDefaults,driving)
    for(const [x,y] of [[0,0],[zone.width,zone.height],[zone.width*.5,zone.height*.5]]){
      const active=placeStick(zone,pad,x,y,false)
      assert.ok(active.left>=0&&active.bottom>=0)
      assert.ok(active.left+active.width<=zone.width+.001)
      assert.ok(active.bottom+active.height<=zone.height+.001)
      assert.deepEqual(placeStick(zone,pad,x,y,true),pad)
      if(x===zone.width*.5){
        close(active.left+active.width*.5,x)
        close(active.bottom+active.height*.5,y)
      }
    }
  }
})

test('independent stick and direction scales keep both turns in the safe area and mirror the pair',()=>{
  for(const [w,h] of sizes)for(const stickSize of [.6,1,1.3])for(const buttonSize of [.6,1,1.3]){
    const prefs={...touchDefaults,steer:'buttons',stickSize,buttonSize}
    const a=touchLayout(w,h,prefs,true)
    const b=touchLayout(w,h,{...prefs,mirror:true},true)
    for(const {turns:{left,right},zone,buttons} of [a,b]){
      close(right.left-left.left-left.width,12)
      for(const turn of [left,right]){
        assert.ok(turn.left>=zone.left&&turn.left+turn.width<=zone.left+zone.width)
        assert.ok(turn.bottom>=0&&turn.bottom+turn.height<=zone.height)
        assert.ok(turn.width>=44&&turn.width===turn.height)
        for(const key of Object.values(buttons)){
          const [x,y,r]=circle(turn),[u,v,s]=circle(key)
          assert.ok(Math.hypot(x-u,y-v)-r-s>=11.999,JSON.stringify({w,h,stickSize,buttonSize,key,turn}))
        }
      }
    }
    close(a.turns.left.left+b.turns.right.left+a.turns.left.width,w)
    close(a.turns.right.left+b.turns.left.left+a.turns.right.width,w)
    if(w>h&&buttonSize===1.3)close(a.turns.left.width,78)
  }
})

test('single-hand steering keeps the physical left and right half of the screen after mirroring',()=>{
  for(const mirror of [false,true]){
    const {turns}=touchLayout(375,812,{...touchDefaults,portrait:'assist',mirror},true)
    assert.deepEqual(turns.left,{left:0,width:'50%',height:'50%',bottom:0})
    assert.deepEqual(turns.right,{right:0,width:'50%',height:'50%',bottom:0})
  }
})
