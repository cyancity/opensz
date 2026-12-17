import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {SIGNAL,streetCrossings,streetSignals,crossingLegs} from './signalLayout.js'
import {groundJunction,indexWays,incomingBar,streetColor,streetWalk} from './streetApproaches.js'
import {streetSignalBatch} from './streetSignalBatch.js'
import {streetBars} from './streetBars.js'
import {streetFloorAt} from '../geo/streetFloor.js'
import {sweepAt,solidAt} from '../collision/world.js'
import {Y} from '../geo/surfaceLevels.js'
import {stepDriveFocus,createDriveFocus} from '../driveFocus.js'
import {responsiveFov} from '../touch/fov.js'

const faceList=p=>p.secondary?[p.stop,p.secondary]:[p.stop]
const lamps=streetSignals.flatMap(faceList)
const legs=crossingLegs()
const colors={red:'ff3824',yellow:'ffc14e',green:'29ffd3'}

test('Binhe / Huanggang is a projected overpass, not an ordinary signalised surface junction', () => {
  const ways=indexWays()
  const i=streetCrossings.findIndex(s=>s.nameA==='滨河大道' && s.nameB==='皇岗路')
  const g=groundJunction(ways,streetCrossings[i])
  assert.ok(g.B.some(a=>a.r.bridge && a.r.oneway))
  assert.equal(g.elevated,true)
  assert.equal(g.shared,false)
  assert.ok(!streetSignals.some(p=>p.index===i))
  assert.ok(!legs.some(l=>l.index===i))
  for (const index of new Set(streetSignals.map(p=>p.index))) {
    const {shared,elevated}=groundJunction(ways,streetCrossings[index])
    assert.ok(shared && !elevated)
    assert.deepEqual(new Set(lamps.filter(l=>l.index===index).map(l=>l.axis)),new Set(['A','B']))
  }
})

test('no incoming bar for a missing branch, outbound-only traffic, or an elevated carriageway', () => {
  const leg={x:0,z:0,dx:0,dz:1,sign:-1,w:2,index:1,axis:'A',yaw:0}
  const way={x:0,z:-4,u:0,v:4,tx:0,tz:1,r:{oneway:true,w:10}}
  assert.equal(incomingBar(leg,[]),null)
  assert.equal(incomingBar(leg,[{...way,r:{...way.r,bridge:true}}]),null)
  assert.equal(incomingBar({...leg,sign:1},[way]),null)
  const stop=incomingBar(leg,[way])
  assert.ok(stop.contains(0,-.87) && stop.length>1.7)
})

test('each painted line spans precisely one physical signal approach and stays on the sampled surface', () => {
  const painted=legs.filter(l=>l.stop)
  assert.equal(painted.length,lamps.length)
  assert.equal(new Set(lamps).size,lamps.length)
  for (const l of legs) {
    const segments=[]
    streetBars((x,y,z,yaw,w,h,length)=>{
      if (w===.085) segments.push({x,y,z,yaw,length})
    },[l])
    if (!l.stop) {assert.equal(segments.length,0);continue}
    const s=l.stop
    assert.ok(lamps.includes(s))
    let total=0
    for (const p of segments) {
      assert.ok(Math.abs(s.distance(p.x,p.z))<1e-7)
      assert.ok(s.contains(p.x,p.z))
      assert.ok(p.y>streetFloorAt(p.x,p.z))
      assert.ok(Math.abs(s.fx*Math.sin(p.yaw)+s.fz*Math.cos(p.yaw))<1e-7)
      total+=p.length
    }
    assert.ok(Math.abs(total-s.length)<1e-7)
    assert.equal(!!solidAt(s.x,s.z,.025),false)
  }
})

test('the facing, displayed lens colour and pedestrian interlock agree even on shared poles', t => {
  const batch=streetSignalBatch(new T.BoxGeometry(),Y.paving)
  const {signalIM,lensIM}=batch
  const side=signalIM.children[0],extra=lensIM.children[0]
  const camera={position:{x:0,z:0},far:2000}
  const c=new T.Color(),a=new T.Matrix4()
  const lit=(im,i)=>{im.getColorAt(i,c);return c.getHexString()}
  function front(im,i,s) {
    im.getMatrixAt(i,a)
    assert.ok(a.elements[8]*s.fx+a.elements[10]*s.fz<-.99999)
    assert.ok(s.distance(a.elements[12],a.elements[14])< -3)
  }
  try {
    for (let time=0;time<42;time++) {
      batch.updateStreetSignals(time,camera)
      let j=0
      for (const [i,p] of streetSignals.entries()) {
        const {stop,secondary}=p
        front(signalIM,i,stop)
        assert.equal(lit(lensIM,i*2),colors[streetColor(stop,time)])
        assert.equal(lit(lensIM,i*2+1),colors[streetWalk(stop,time)])
        if (secondary) {
          front(side,j,secondary)
          const color=streetColor(secondary,time)
          for (const [k,v] of ['red','yellow','green'].entries()) {
            assert.equal(lit(extra,j*3+k),color===v?colors[v]:'131518')
          }
          j++
        }
      }
      assert.ok(j>0)
      assert.equal(side.count,j)
      assert.equal(extra.count,j*3)
    }
    batch.updateStreetSignals(42,{position:{x:900,z:-100},far:4})
    assert.equal(side.count+extra.count,0)
    t.diagnostic(streetSignals.length+' poles, '+lamps.length+' vehicle faces')
  } finally {
    for (const m of [signalIM,lensIM]) {m.dispose();m.geometry.dispose();m.material.dispose()}
  }
})

test('each controlled approach has a clear 375 px portrait sight line while nearing the bar', () => {
  const aspect=375/812
  const camera=new T.PerspectiveCamera(responsiveFov(55,aspect,true),aspect,.01,1200)
  for (const p of streetSignals) for (const s of faceList(p)) {
    let seen=0
    const y=SIGNAL.motor-(s===p.secondary ? .17 : 0)
    for (const d of [3,4,5,6,7,8,9]) {
      const v={kind:'car',groundY:.06,x:5*(s.x-s.fx*d),z:5*(s.z-s.fz*d),
        yaw:Math.atan2(s.fx,s.fz),speed:0}
      const f=stepDriveFocus(createDriveFocus(),v,1/60,false,true,()=>false,()=>1)
      camera.position.set(f.x,f.y,f.z)
      camera.lookAt(f.lookX,f.lookY,f.lookZ)
      camera.updateMatrixWorld()
      const pt=new T.Vector3(p.x,y+Y.paving,p.z).project(camera)
      if (Math.abs(pt.x)>=.97 || Math.abs(pt.y)>=.97 || Math.abs(pt.z)>=1) continue
      if (sweepAt(f.x,f.z,p.x,p.z,.02,f.y-v.groundY,y)>.96) seen++
    }
    assert.ok(seen>=3,s.name+' '+s.axis)
  }
})
