import test from 'node:test'
import assert from 'node:assert/strict'
import {createTrailClock,makeTrails,sampleTrails,stepTrailClock,trailStatus,PRINT_LIFE,SMOKE_LIFE} from './skidTrail.js'

const car=()=>({kind:'car',driving:true,speed:21,groundY:.096,condition:82,
  yaw:0,x:5,z:10,skidIntensity:.94,drifting:true})
const near=(a,b,e=.00001)=>assert.ok(Math.abs(a-b)<e,`${a} ≠ ${b}`)
test('two rear tyres follow real model offsets in metres and join with no gaps',()=>{
  const t=makeTrails(),v=car()
  v.rearWheelWorld=[{lx:-.72,lz:-1.3},{lx:.72,lz:-1.3}]
  const floor=x=>x<1?.096:.125
  for(let i=0;i<=2;i++){
    v.z=10+i
    sampleTrails(t,v,.05*i,2,floor)
  }
  assert.equal(t.pairs,2)
  for(let side=0;side<2;side++){
    const start=side*12,p=t.positions
    near((p[start]+p[start+3])/2,1+(side?.72:-.72)*.2)
    near(p[start+1],(side?.125:.096)+.0048)
    near(p[start+2],(10-1.3)*.2)
    assert.deepEqual(p.slice(start+6,start+12),p.slice(start+24,start+30))
    assert.equal(t.params[start+2],-1)
    assert.equal(t.params[start+5],1)
  }
  const turned=makeTrails()
  v.yaw=Math.PI/2
  sampleTrails(turned,v,1)
  near(turned.left.x,(5-1.3)*.2)
  near(turned.left.z,(12+.72)*.2)
})
test('a narrow lip at a road seam between regular tyre probes gets its own strip',()=>{
  const t=makeTrails(),v=car()
  const seam=(v.z-1.34+.31)*.2
  const floor=(x,z)=>Math.abs(z-seam)<.003?.0775:.055
  floor.seamAt=(a,b)=>(seam-a.z)/(b.z-a.z)
  sampleTrails(t,v,0,2,floor)
  v.z++
  sampleTrails(t,v,.05,2,floor)
  for(const side of [0,12]){
    let raised=0
    for(let i=side;i<t.written*24;i+=24){
      const p=t.positions
      const y=p[i+1]
      for(let k=i;k<i+12;k+=3)near(p[k+1],y)
      if(y>.08)raised+=p[i+8]-p[i+2]
    }
    near(raised,.006,.0003)
  }
})
test('prints survive stopping, leaving a seat and crossing the smoke lifetime, and expire per segment',()=>{
  const t=makeTrails(),v=car()
  sampleTrails(t,v,0)
  v.z++
  sampleTrails(t,v,.05)
  v.z++
  sampleTrails(t,v,.1)
  assert.equal(t.smoke,4)
  sampleTrails(t,null,SMOKE_LIFE+1)
  assert.equal(t.smoke,0)
  assert.equal(t.pairs,2)
  assert.equal(PRINT_LIFE,60)
  sampleTrails(t,null,60.049)
  assert.equal(t.pairs,2)
  sampleTrails(t,null,60.051)
  assert.equal(t.pairs,1)
  near(trailStatus(t,60.051).age,59.951)
  sampleTrails(t,null,60.101)
  assert.equal(t.pairs,0)
  assert.equal(t.next,0)
})
test('no smoke at rest, after teleporting, in the air, while switching cars or in menus',()=>{
  const t=makeTrails(),v=car()
  sampleTrails(t,v,1)
  sampleTrails(t,v,1.05)
  v.z=200
  sampleTrails(t,v,1.1)
  sampleTrails(t,{...v,z:201},1.15)
  for(const stop of [{paused:true},{driving:false},{y:.24},{speed:0},{skidIntensity:0},{condition:0},{kind:'moto'}]){
    const c=Object.assign(car(),stop)
    sampleTrails(t,c,2)
    c.z++
    sampleTrails(t,c,2.05)
  }
  assert.equal(t.smoke+t.pairs,0)
})
for(const fps of [15,30,60,120,240])test(`bounded 60 s tyre trail at ${fps} Hz`,()=>{
  const t=makeTrails(),v=car(),capacity=t.births.length
  let generated=0,smoke=0
  for(let i=0;i<=fps*132;i++){
    const now=i/fps
    v.x=60*Math.cos(now*.35)
    v.z=60*Math.sin(now*.35)
    v.yaw=-now*.35
    sampleTrails(t,v,now,3)
    if(t.dirty>=0)generated++
    if(t.haze>=0)smoke++
    assert.ok(t.pairs<=capacity)
    if(i>fps*61){
      const age=trailStatus(t,now).age
      assert.ok(age>=59.85&&age<60)
    }
  }
  assert.ok(generated>=fps/Math.ceil(fps/48)*130)
  assert.ok(smoke>1200)
  assert.ok(t.index.every(i=>i<65536))
  sampleTrails(t,null,193)
  assert.equal(t.smoke+t.pairs,0)
})
test('wrapped ranges include live ribbons only, down to the last pair',async()=>{
  const {firstPuff,oldest}=await import('./skidTrail.js')
  const t=makeTrails(),v=car()
  for(let n=0;n<48*64;n++){
    v.z+=.5
    sampleTrails(t,v,n/48,3)
  }
  const start=oldest(t)*12
  const visible=t.index.subarray(start,start+t.pairs*12)
  assert.equal(visible.length,t.pairs*12)
  assert.ok(t.next<oldest(t))
  assert.ok(t.puff<firstPuff(t))
  let birth=-1
  for(let i=0;i<visible.length;i+=12){
    const current=t.births[visible[i]/8]
    assert.ok(current>birth)
    birth=current
  }
  const fog=t.cloudIndex.subarray(firstPuff(t),firstPuff(t)+t.smoke)
  assert.equal(fog.length,t.smoke)
  assert.ok(fog.every((n,i)=>!i||t.vapour[n]>=t.vapour[fog[i-1]]))
  sampleTrails(t,null,t.last+60-.001)
  assert.equal(t.pairs,1)
  assert.equal(t.births[t.index[oldest(t)*12]/8],t.last)
  assert.equal(t.smoke,0)
})
test('lower settings bound smoke frequency while preserving both tracks',()=>{
  const low=makeTrails(),high=makeTrails(),v=car()
  for(let i=0;i<120;i++){
    v.z+=.35
    sampleTrails(low,v,i/60,0)
    sampleTrails(high,v,i/60,3)
  }
  assert.equal(low.pairs,high.pairs)
  assert.ok(low.smoke>0&&low.smoke<high.smoke)
})

test('foreground trail clock freezes in background, expires prints at 60 s and decouples hitStop wall time',()=>{
  const t=makeTrails(),clock=createTrailClock(),v=car()
  let wallMs=50000
  const tick=(dt,paused,vehicle)=>{
    wallMs+=dt*1000
    const now=stepTrailClock(clock,dt,paused)
    if(!paused)sampleTrails(t,vehicle,now,2,null,wallMs)
    return now
  }
  v.hitStopUntil=49000
  tick(.05,false,v)
  v.z+=1;tick(.05,false,v)
  v.z+=1;const lastBorn=tick(.05,false,v)
  assert.equal(t.pairs,2)
  assert.equal(t.smoke,4)
  // 300 s in background must not advance foreground clock or wipe fresh marks.
  for(let i=0;i<5;i++)tick(60,true,null)
  assert.equal(clock.now,lastBorn)
  assert.equal(trailStatus(t,clock.now).pairs,2)
  assert.ok(trailStatus(t,clock.now).age<.1)
  // A freak post-resume delta spike is clamped instead of deleting marks in one frame.
  tick(120,false,null)
  assert.ok(clock.now-lastBorn<=.500001)
  assert.equal(t.pairs,2)
  // Foreground time advances until marks expire cleanly at 60 s without lingering.
  for(let i=0;i<240;i++)tick(.25,false,null)
  assert.ok(clock.now-lastBorn>=PRINT_LIFE)
  assert.equal(t.pairs,0)
  assert.equal(t.smoke,0)
  assert.equal(t.next,0)
})
