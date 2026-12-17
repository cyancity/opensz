import test from 'node:test'
import assert from 'node:assert/strict'
import {createLessons,observeActions,DURATION} from './lessons.js'
import {cyclingControls,cyclingStations} from './cycling.js'
import {docks} from '../cycling/docks.js'
import {bikeKeys} from '../touch/bicycle.js'

const near={byBike:true,boardable:true}

test('the first bike replaces a foot lesson once, respecting toast, menu and device changes',()=>{
  const tips=createLessons(null,'a',false)
  assert.equal(tips.tick(0,{}).id,'move')
  assert.equal(tips.tick(40,{...near,hidden:true}),null)
  assert.equal(tips.tick(80,{...near,toast:true}),null)
  assert.match(tips.tick(120,near).text,/按 F 骑车.*W/)
  const mobile=tips.tick(520,{...near,touch:true})
  assert.equal(mobile.id,'bike')
  assert.match(mobile.text,/点「骑车」.*上推摇杆/)
  assert.doesNotMatch(mobile.text,/[A-Z]/)
  // 320px portrait, with the same insets, padding and font as the guide.
  assert.ok([...mobile.text].length*13+2*(12+12+1)<=320)
  assert.equal(tips.tick(120+DURATION-1,near).id,'bike')
  assert.equal(tips.tick(120+DURATION,near),null)
  assert.equal(tips.tick(8000,near).id,'move')
  assert.equal(tips.has('bike'),false)
})

test('leaving range cancels the hint, moving between bikes does not replay it or suggest a car',()=>{
  const tips=createLessons(null,'a',true)
  for(const id of ['move','look','interact','together','tasks','map','slide','slideJump','lean']) tips.learn(id)
  assert.equal(tips.tick(0,{}).id,'call')
  assert.equal(tips.tick(10,near).id,'bike')
  assert.equal(tips.tick(100,{}),null)
  assert.equal(tips.tick(900,near),null)
  assert.equal(tips.tick(1000,{byBike:true}),null)
  assert.equal(tips.tick(1200,{boardable:true}).id,'board')
  assert.equal(tips.has('bike'),false)
})

test('a real checkout learns only cycling, even with onboarding off, and restores per profile',()=>{
  const data=new Map()
  const storage={getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)}
  const tips=createLessons(storage,'a',false)
  const foot={...near,x:0,z:0,moving:true}
  const ride={...foot,riding:true,x:.2,gas:true,slide:true}
  assert.equal(tips.tick(0,{...foot,onboarding:false}),null)
  observeActions(tips.learn,foot,foot)
  assert.equal(tips.has('bike'),false)
  observeActions(tips.learn,foot,ride)
  observeActions(tips.learn,ride,{...ride,x:.4})
  assert.equal(tips.tick(10,ride),null)
  assert.equal(tips.tick(50000,ride),null)
  observeActions(tips.learn,ride,{...foot,exiting:true})
  assert.deepEqual(JSON.parse(data.get('a')),['bike'])
  assert.equal(createLessons(storage,'a',true).tick(0,near).id,'move')
  assert.equal(createLessons(storage,'b',true).tick(0,near).id,'bike')
})

test('a requested car has priority over a nearby bike, including the transition out of riding',()=>{
  const tips=createLessons(null,'a',true)
  tips.arrive('跑车已到')
  assert.equal(tips.tick(0,{riding:true,called:true}).id,'arrival')
  assert.equal(tips.tick(100,{...near,called:true}).id,'arrival')
  assert.equal(tips.tick(200,near).id,'bike')
  assert.equal(tips.tick(300,{...near,onboarding:false}),null)
})

test('the optional help list uses distinct actual station names and matches the riding buttons',()=>{
  assert.deepEqual(cyclingStations,[...new Set(docks.map(d=>d.title))])
  assert.ok(cyclingStations.includes('会展中心站 D 口'))
  assert.ok(cyclingStations.includes('福田枢纽东侧'))
  assert.equal(new Set(cyclingControls.map(row=>row[0])).size,cyclingControls.length)
  assert.match(cyclingControls.find(([key])=>key==='Shift')[2],/上推.*外圈.*或.*前进.*按住「冲刺」/)
  const lift=cyclingControls.find(([key])=>key==='C')
  for(const text of lift.slice(1)) assert.match(text,/轻点.*按住.*翘头/)
  const wheel=cyclingControls.find(([key])=>key==='中键')
  assert.match(wheel[1],/按住.*轮盘.*松开确认.*轻点/)
  assert.doesNotMatch(wheel[2],/中键|轮盘/)
  const names={KeyF:'F',KeyV:'V',KeyC:'C',Space:'空格',ShiftLeft:'Shift'}
  for(const {code,label} of bikeKeys){
    assert.ok(cyclingControls.some(([key,,touch])=>key.startsWith(names[code])&&touch.includes('「'+label+'」')))
  }
})
