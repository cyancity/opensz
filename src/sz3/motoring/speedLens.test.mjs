import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {advanceVehicleFrame,createVehicleState} from '../../drive/physics.js'
import {keys} from '../../drive/input.js'
import {paddle} from '../../drive/transmission.js'
import {VEHICLE_SPECS} from '../../drive/powertrain.js'
import {BASE_FOV,createDriveFocus,stepDriveFocus} from '../driveFocus.js'
import {placeDriver,seatFov,SEAT_FOV} from './driverView.js'
import {responsiveFov} from '../touch/fov.js'
import {createCockpit} from './cockpit.js'

const clear=()=>1,empty=()=>false
const close=(x,y,eps=1e-6)=>assert.ok(Math.abs(x-y)<eps,x+' vs '+y)
const median=arr=>arr.sort((a,b)=>a-b)[Math.floor(arr.length/2)]
const desktop=[1100/620,false],portrait=[375/812,true]
const displays=[desktop,portrait,[320/720,true],[844/390,true],[768/1024,true]]

function rig(id,hz,screen=desktop){
  const [aspect,mobile]=screen,dt=1/hz
  const camera=new PerspectiveCamera(55,aspect,.045,480),focus=createDriveFocus()
  const v=createVehicleState({id},'car',0,0,0)
  Object.assign(v,{driving:true,bound:5000,groundY:.055})
  const point=new Vector3()
  function lens(mode,reduced=false){
    if(mode==='seat'){
      camera.fov=seatFov(focus,v,dt,reduced,aspect,mobile)
      placeDriver(camera,v)
    }else{
      const f=stepDriveFocus(focus,v,dt,mode==='far',reduced,empty,clear)
      camera.fov=responsiveFov(f.fov,aspect,mobile)
      camera.position.set(f.x,f.y,f.z)
      camera.lookAt(f.lookX,f.lookY,f.lookZ)
    }
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const vertical=360/Math.PI*Math.atan(1/camera.projectionMatrix.elements[5])
    close(camera.fov,vertical)
    if(mode==='seat'){
      const pos=camera.position
      point.set(pos.x,pos.y,pos.z+1).project(camera)
      close((1-point.y)/2,.43)
    }
    return vertical
  }
  return {v,dt,camera,focus,lens}
}

test('desktop W taps at 30–40 km/h follow road speed alone in D and low-rev GT3 second',()=>{
  const previous=keys.throttle
  try{
    for(const mode of ['seat','near','far']){
      for(const [id,manual] of [['gpt-992-gt3',false],['city-hatch',false],['gpt-992-gt3',true]]){
        const {v,dt,focus,lens}=rig(id,60,desktop)
        const coast=rig(id,60,desktop)
        Object.assign(v,{speed:35/3.6,gear:manual?2:1,manual})
        for(let i=0;i<108;i++){
          keys.throttle=i%18>=15
          advanceVehicleFrame(v,dt,[])
          assert.equal(v.manual,manual)
          assert.equal(v.throttle,Number(keys.throttle))
          assert.ok(v.speed*3.6>=30&&v.speed*3.6<=40)
          assert.ok(v.engineRpm>0)
          if(manual)assert.ok(v.engineRpm>=2000&&v.engineRpm<=3000)
          // Same trajectory with no accelerator signal must project identically.
          Object.assign(coast.v,{speed:v.speed,gear:v.gear,engineRpm:v.engineRpm})
          close(lens(mode),coast.lens(mode))
          close(focus.arm,coast.focus.arm)
          close(focus.drop,coast.focus.drop)
          assert.equal(focus.speedPulse+focus.pull+focus.surge+focus.shiftTime,0)
        }
      }
    }
  }finally{keys.throttle=previous}
})

test('desktop D shift samples at 2000–3000 rpm ignore cuts and repeated pedal edges',()=>{
  // Replay low-load automatic shifts independently of the current D shift schedule.
  for(const mode of ['near','far','seat'])for(const id of ['city-hatch','gpt-992-gt3']){
    for(const kmh of [30,35,40,72]){
      const {v,lens,focus}=rig(id,60)
      Object.assign(v,{speed:kmh/3.6,gear:2,manual:false,engineRpm:3000})
      for(let i=0;i<90;i++)lens(mode)
      const base=lens(mode),arm=focus.arm
      for(let i=0;i<120;i++){
        v.throttle=i%30<15?1:0
        v.gear=i>=30&&i<90?3:2
        v.engineRpm=v.gear===2?3000:2000
        v.shiftLeft=(i===30||i===90)?v.spec.shiftCut:Math.max(0,v.shiftLeft-1/60)
        v.lastAccel=v.shiftLeft?0:v.throttle*8
        close(lens(mode),base)
        close(focus.arm,arm)
        assert.equal(focus.speedPulse+focus.pull+focus.shiftTime,0)
      }
    }
  }
})

test('GT3 paddle cuts sample first gear rpm on both sides of the shift in either view',()=>{
  for(const mode of ['near','seat'])for(const direction of [1,-1]){
    for(const [kmh,throttle] of [[36,1],[68,1],[68,.2]]){
      const {v,dt,lens,focus}=rig('gpt-992-gt3',60)
      Object.assign(v,{manual:true,gear:direction===1?1:2,speed:kmh/3.6,controls:{throttle}})
      advanceVehicleFrame(v,dt,[])
      lens(mode)
      const before=v.engineRpm
      paddle(v,direction)
      advanceVehicleFrame(v,dt,[])
      lens(mode)
      assert.equal(v.gear,direction===1?2:1)
      assert.ok(v.shiftLeft>0)
      assert.equal(focus.speedPulse,0)
      if(kmh===68&&throttle===1){
        const first=direction===1?before:v.engineRpm
        const second=direction===1?v.engineRpm:before
        assert.ok(first>.8*v.spec.redline&&second<.62*v.spec.redline)
        close(focus.shiftDepth,direction===1?1.85*1.25:.4)
      }else{
        assert.equal(focus.shiftTime,0)
        assert.equal(focus.pull,0)
      }
    }
  }
})

test('only a loaded high-rev tap above city speeds triggers a pulse, relative to each redline',()=>{
  function tap(id,rpm,kmh=70,throttle=1){
    const {v,lens,focus}=rig(id,60)
    Object.assign(v,{speed:kmh/3.6,gear:2,engineRpm:rpm,lastAccel:6})
    lens('near')
    v.throttle=throttle
    for(let i=0;i<6;i++)lens('near')
    return focus.speedPulse
  }
  close(tap('gpt-964-rs',5500),1)
  close(tap('gpt-992-gt3',5500),0)
  close(tap('gpt-992-gt3',8100),1)
  close(tap('gpt-992-gt3',8100,40),0)
  close(tap('gpt-992-gt3',8100,70,.3),0)
  close(tap('gpt-992-gt3',undefined),0)
})

// One kilometre on an unobstructed straight. Sample the actual projection,
// distance and acceleration after the normal multi-step physics integration.
function kilometre(id,mode,hz,screen){
  const {v,dt,camera,lens}=rig(id,hz,screen)
  const base=lens(mode),high=[],slowFlow=[],fastFlow=[],push=[]
  const p=new Vector3()
  let oldZ,oldPixel,peak=0,elapsed=0,at100
  const pixel=z=>(1+p.set(.8,.055,z).project(camera).x)*550
  function frame(gas,brake=0){
    v.controls={throttle:gas,brake,hold:!!brake,handbrake:!!brake&&v.speed<7}
    advanceVehicleFrame(v,dt,[])
    elapsed+=dt
    assert.ok(elapsed<65,'car did not finish the kilometre')
    if(!at100&&v.speed*3.6>=100)at100=elapsed
    const before=[v.x,v.z,v.yaw,v.speed,v.lastAccel,v.gear]
    const angle=lens(mode)
    assert.deepEqual([v.x,v.z,v.yaw,v.speed,v.lastAccel,v.gear],before)
    const delta=angle-base
    peak=Math.max(peak,delta)
    assert.ok(delta>=-1e-6&&delta<=11.50001&&angle<=91.00001)
    // Project a fixed road point 16 m ahead and 4 m lateral a second time.
    // Using its screen displacement detects a changing projection as well as
    // vehicle translation. No speed is inferred from HUD text here.
    if(oldZ!==undefined&&gas&&!v.shiftLeft){
      const flow=(pixel(oldZ)-oldPixel)/dt
      if(v.speed*3.6>=150){high.push(delta);fastFlow.push(flow)}
      if(v.speed*3.6>=35&&v.speed*3.6<=75)slowFlow.push(flow)
    }
    oldZ=camera.position.z+3.2
    oldPixel=pixel(oldZ)
    return delta
  }
  while(v.speed*3.6<150)frame(1)
  for(let i=0;i<2;i++){
    let coast,crest=-Infinity
    for(let n=0;n<.82*hz;n++)coast=frame(0)
    for(let n=0;n<1.05*hz;n++)crest=Math.max(crest,frame(1))
    push.push(crest-coast)
  }
  assert.ok(v.z<1000)
  while(v.z<1000)frame(1)
  while(v.speed>0)frame(0,1)
  assert.ok(v.z<=1400)
  const stopped=v.z
  for(let i=0;i<2*hz;i++){
    const delta=frame(0)
    if(i>=1.2*hz)assert.ok(Math.abs(delta)<.3)
    assert.equal(v.z,stopped)
  }
  const delta=median(high),ratio=median(fastFlow)/median(slowFlow)
  assert.ok(high.length>10&&slowFlow.length>10)
  assert.ok(delta>=8&&delta<=12,'high-speed field '+delta)
  assert.ok(push.every(a=>a>=.5),'reapplication '+push)
  assert.ok(ratio>1.6,'road projection '+ratio)
  assert.ok(Math.abs(at100-v.spec.seconds)<.15)
  return {base,delta,peak,push,ratio,at100,stopped}
}

test('a full-throttle kilometre, two coasts and a complete stop retain speed cues in both views',t=>{
  for(const id of ['city-hatch','gpt-992-gt3'])for(const hz of [30,60,120]){
    const near=kilometre(id,'near',hz,desktop),seat=kilometre(id,'seat',hz,desktop)
    close(near.base,55);close(seat.base,61)
    for(const key of ['delta','peak','at100','stopped'])close(near[key],seat[key])
    if(hz===60)t.diagnostic(JSON.stringify({id,seat,near}))
  }
})

test('portrait maintains useful acceleration headroom below the 91° ceiling',()=>{
  for(const id of ['city-hatch','gpt-992-gt3']){
    kilometre(id,'seat',30,portrait)
    kilometre(id,'far',30,portrait)
  }
})

test('all cars maintain fixed dashboard projection, horizon and base field on pause or reduced motion',()=>{
  const cabin=createCockpit(()=>({getContext:()=>({fillRect(){},fillText(){}})}))
  try{
    for(const spec of Object.values(VEHICLE_SPECS).filter(p=>!p.bike))for(const screen of displays){
      const {v,camera,focus,lens}=rig(spec.id,60,screen)
      const [aspect,mobile]=screen
      const idle=lens('seat')
      function dial(){
        cabin.update(camera,v,1/60)
        cabin.root.updateMatrixWorld()
        return cabin.root.getObjectByName('instruments').getWorldPosition(new Vector3()).project(camera)
      }
      const start=dial()
      Object.assign(v,{speed:45,throttle:1,lastAccel:2.5})
      let high
      for(let k=0;k<75;k++)high=lens('seat')
      assert.ok(high-idle>=8&&high<=91.00001,spec.id)
      const moved=dial()
      close(moved.x,start.x);close(moved.y,start.y)
      v.paused=true
      close(lens('seat'),idle)
      assert.equal(focus.speedPulse,0)
      v.paused=false
      for(let k=0;k<6;k++){
        close(lens('seat',true),responsiveFov(SEAT_FOV,aspect,mobile))
        close(lens('near',true),responsiveFov(BASE_FOV,aspect,mobile))
        assert.equal(focus.speedPulse,0)
      }
    }
  }finally{cabin.dispose()}
})

test('switching between seat and chase retains traction state without replaying a launch',()=>{
  for(const id of ['city-hatch','gpt-992-gt3']){
    const a=rig(id,60),b=rig(id,60)
    a.lens('near');b.lens('near')
    for(let i=0;i<130;i++){
      const mode=i<3?'near':i<40?'seat':i<60?'far':i<90?'seat':'near'
      const car={speed:30,gear:2,engineRpm:a.v.spec.redline*.9,throttle:1,lastAccel:1.8}
      Object.assign(a.v,car);Object.assign(b.v,car)
      const actual=a.lens(mode)-(mode==='seat'?SEAT_FOV:BASE_FOV)
      close(actual,b.lens('near')-BASE_FOV)
      if(i>32)assert.equal(a.focus.speedPulse,0)
    }
    const fresh=rig(id,60)
    Object.assign(fresh.v,{speed:35,throttle:1,lastAccel:2})
    fresh.lens('seat')
    assert.equal(fresh.focus.speedPulse,0,'boarding a moving vehicle cannot replay a launch')
  }
})

test('acceleration is read from the powertrain, and neither a gear cut nor a collision replays the pedal',()=>{
  for(const mode of ['near','seat'])for(const id of ['city-hatch','gpt-992-gt3']){
    const {v,focus,lens}=rig(id,60)
    const base=lens(mode)
    function settle(patch){
      Object.assign(v,patch)
      for(let i=0;i<90;i++)lens(mode)
      assert.equal(focus.speedPulse,0)
      return lens(mode)
    }
    const steady=settle({speed:18,gear:1,engineRpm:v.spec.redline*.9,throttle:1,lastAccel:0})
    const pulling=settle({lastAccel:4})
    assert.ok(pulling>steady+.7)
    assert.ok(settle({shiftLeft:.1})<pulling)
    for(const patch of [
      {shiftLeft:0},{impact:1},{impact:0,brake:1},{brake:0,handbrake:true},
      {handbrake:false,speed:-4},{speed:0}
    ]){
      Object.assign(v,patch)
      for(let i=0;i<60;i++){
        lens(mode)
        assert.equal(focus.speedPulse,0)
      }
    }
    close(lens(mode),base)
  }
})

test('W+S held for two seconds gives one stronger push on release across physics substeps',()=>{
  function start(id,hz,hold,mode){
    const {v,dt,focus,lens}=rig(id,hz)
    const base=lens(mode)
    v.controls={throttle:1,brake:1}
    for(let i=0;i<hz*hold;i++){
      advanceVehicleFrame(v,dt,[])
      close(lens(mode),base)
      assert.equal(focus.speedPulse,0)
    }
    assert.equal(v.launchReady,hold===2)
    v.controls.brake=0
    let peak=0,maxPulse=0,starts=0,active=false
    for(let i=0;i<1.4*hz;i++){
      advanceVehicleFrame(v,dt,[])
      const delta=lens(mode)-base
      if(!i){
        if(hold===2)assert.ok(v.launchDrive>1.1-dt&&v.launchDrive<=1.1)
        else assert.equal(v.launchDrive,0)
        assert.equal(focus.speedPulse>0,hold===2)
      }
      if(!active&&focus.speedPulse>0)starts++
      active=focus.speedPulse>0
      maxPulse=Math.max(maxPulse,focus.speedPulse)
      if(i<0.25*hz)peak=Math.max(peak,delta)
      if(i>0.65*hz)assert.equal(focus.speedPulse,0)
      assert.ok(delta>=0&&delta<=11.50001)
    }
    assert.equal(starts,hold===2?1:0)
    assert.ok(hold===2?maxPulse>0.95:maxPulse===0)
    return peak
  }
  for(const mode of ['seat','near'])for(const id of ['city-hatch','gpt-992-gt3','gpt-evija'])for(const hz of [30,60,120]){
    const plain=start(id,hz,0,mode)
    close(start(id,hz,1.5,mode),plain)
    assert.ok(plain<.2)
    assert.ok(start(id,hz,2,mode)>plain+5)
  }
})

test('one bounded notch per forward shift, lighter on downshifts and automatics, none on EVs',()=>{
  function notch(id,manual,up){
    const {v,lens,focus}=rig(id,60)
    Object.assign(v,{speed:22,engineRpm:v.spec.redline*.9,throttle:1,lastAccel:5,gear:up?1:2,manual})
    for(let i=0;i<90;i++)lens('near')
    const before=focus.fov
    v.gear=up?2:1
    let dip=0,turns=0,falling=false,prev=before
    for(let i=0;i<45;i++){
      v.shiftLeft=Math.max(0,0.1-i/60)
      const angle=lens('near')
      assert.equal(focus.speedPulse,0)
      if(angle<prev-0.001&&!falling)turns++
      falling=angle<prev-0.001
      assert.ok(Math.abs(angle-prev)<0.85)
      dip=Math.max(dip,before-angle)
      prev=angle
    }
    close(prev,before,0.001)
    assert.equal(turns,v.spec.electric?0:1)
    return dip
  }
  for(const id of ['city-hatch','gpt-992-gt3']){
    const autoUp=notch(id,false,true),manualUp=notch(id,true,true)
    const autoDown=notch(id,false,false),manualDown=notch(id,true,false)
    assert.ok(autoDown>0&&autoDown+0.15<manualDown&&manualDown<0.6)
    assert.ok(autoUp>0.9&&manualUp>autoUp+0.15&&manualUp<2.7)
  }
  close(notch('gpt-evija',true,true),0)
  close(notch('city-crossover',false,false),0)
})
