import test from 'node:test'
import assert from 'node:assert/strict'
import manifest from '../../../public/chunks/manifest.json' with {type:'json'}
import {SCENE_BOUNDS as b} from '../geo/scale.js'
import {resetMotion,motion} from '../contact.js'
import {advanceWalker,safeSpot} from '../collision/move.js'
import {createBoundaryHint,queryBoundary} from './boundary.js'
import {buildBoundary} from './geometry.js'
import {footBounds,footDelta} from './travel.js'

const city=buildBoundary(manifest)
const close=(a,b,error=1e-7)=>assert.ok(Math.abs(a-b)<error,a+' / '+b)
const gap=([x,z])=>Math.min(x-footBounds.xmin,footBounds.xmax-x,z-footBounds.zmin,footBounds.zmax-z)
const routes=[
  [b.xmin+11,-250,-1,0],[b.xmax-11,-200,1,0],[-300,b.zmin+11,0,-1],[-300,b.zmax-11,0,1],
]

test('步行四条外边在地形限制前先提示，最后 5 米逐步减速，沿边与返回均立即可走',t=>{
  t.after(resetMotion)
  for(const [x,z,dx,dz] of routes) for(const dt of [1/60,.15]) {
    resetMotion()
    let now=0,slowed=false
    const p=[x,z],notes=[]
    const hint=createBoundaryHint(msg=>notes.push(msg),()=>dt===.15?city:null,()=>now*1000)
    for(;now<17;now+=dt) {
      const prev=gap(p)
      hint(...p)
      advanceWalker(p,dx*dt,dz*dt,dt)
      const next=gap(p)
      assert.ok(next>0 && next<=prev+1e-7)
      if(prev>1+dt) close(prev-next,dt)
      if(prev<.8 && prev>.3){
        assert.equal(notes.length,1)
        assert.ok(prev-next>0 && prev-next<dt)
        slowed=true
      }
    }
    assert.ok(slowed && gap(p)<.00021)
    assert.deepEqual(notes,['前方待开发'])
    assert.deepEqual(safeSpot(...p),p)
    const [a,c]=p
    advanceWalker(p,-dz*dt,dx*dt,dt)
    close(p[0],a-dz*dt); close(p[1],c+dx*dt)
    advanceWalker(p,-dx*dt,-dz*dt,dt)
    close(p[0],a-(dz+dx)*dt); close(p[1],c+(dx-dz)*dt)
  }
})

test('缺片与凹角是提示线，原合法落点和穿行速度不受分片清单影响',t=>{
  t.after(resetMotion)
  for(const [x,z,dx,dz] of [[-1050,-12,0,1],[-891,-12,-.6,.8]]) {
    const p=[x,z],notes=[]
    resetMotion()
    let f=0
    const hint=createBoundaryHint(msg=>notes.push(msg),()=>city,()=>f*50)
    assert.ok(queryBoundary(city,...p).inside)
    for(;f<480;f++){
      advanceWalker(p,dx*.05,dz*.05,.05)
      hint(...p)
    }
    assert.equal(queryBoundary(city,...p).inside,false)
    close(p[0],x+24*dx);close(p[1],z+24*dz)
    assert.deepEqual(safeSpot(...p),p)
    assert.deepEqual(notes,['前方待开发'])
  }
})

test('边角逐轴衰减，击退不会弹出地图或带入反方向速度',t=>{
  t.after(resetMotion)
  const {xmin,zmin}=footBounds
  assert.equal(footDelta(xmin,.1,xmin,footBounds.xmax),.1)
  assert.equal(footDelta(xmin,-.1,xmin,footBounds.xmax),0)
  assert.equal(footDelta(xmin+2,-.1,xmin,footBounds.xmax),-.1)
  resetMotion()
  const p=[xmin+.12,zmin+.12]
  motion.vx=-8;motion.vz=-8
  advanceWalker(p,0,0,.15)
  assert.ok(gap(p)>0 && gap(p)<.12)
  assert.ok(motion.vx<=0 && motion.vz<=0)
})

test('高速提醒不能反复弹出，清单加载和长帧不伪造车速，静止时不反复检索多边形',()=>{
  const notes=[]
  let clock=0,area=null,queries=0
  const observed={
    within(...args){queries++;return city.within(...args)},
    contains(...args){queries++;return city.contains(...args)},
  }
  const hint=createBoundaryHint(m=>notes.push(m),()=>area,()=>clock)
  function sample(gap,dt=10){clock+=dt;hint(b.xmin+gap/5,-250)}
  sample(130)
  sample(110,1000)
  assert.equal(notes.length,0)
  for(let d=109;d>=20;d--){
    if(d===87)area=observed
    sample(d)
  }
  assert.deepEqual(notes,['前方待开发 · 请减速回转'])
  sample(220,2000)
  const n=queries
  for(let k=0;k<1000;k++) sample(220)
  assert.equal(queries,n)
  sample(49,1000)
  assert.equal(notes.length,2)
})

test('进入有效缺片后，仍能收到真正地图边缘的回转提示',()=>{
  const notes=[]
  const hint=createBoundaryHint(m=>notes.push(m),()=>city)
  for(const z of [-12,-9,2,25,105,215,231,234,234,234]) hint(-1050,z)
  assert.deepEqual(notes,['前方待开发','街景边缘 · 请转向返回'])
})
