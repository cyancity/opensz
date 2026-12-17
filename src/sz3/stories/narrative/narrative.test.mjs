import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {streetFrame} from '../../postcard/street.js'
import {registerBox} from '../../collision/world.js'
import {responsiveFov} from '../../touch/fov.js'
import {createShelf} from '../shelf.js'
import {snapshot,trackShelf} from '../bridge.js'
import {locate,stops,inspect} from './route.js'
import {createBook} from './book.js'

// Match aimOnFoot's orbit, eye height, clearance clamp and responsive FOV.
function pose(i,aspect=375/812,third=false){
  const {site}=stops[i],[x,z,,,floor]=site.zone
  const camera=new PerspectiveCamera(responsiveFov(third?55:72,aspect,aspect!==16/9),aspect,.01,195)
  const [tx,ty,tz]=site.points[0],h=floor+.316
  camera.position.set(x,h,z)
  camera.lookAt(tx,ty,tz)
  if(third){
    camera.translateZ(1.55)
    camera.position.y=Math.max(floor+.07,camera.position.y)
    camera.lookAt(x,h,z)
  }
  camera.updateMatrixWorld()
  return {pos:[x,z],camera,heading:0}
}

test('三个实景中心均可横竖屏取景，镜头和角色不被改写',()=>{
  for(const i of stops.keys()){
    for(const aspect of [375/812,844/390,16/9])for(const third of [false,true]){
      const p=pose(i,aspect,third),m=p.camera.matrixWorld.clone()
      const result=locate(i,p)
      assert.ok(result.ok,[i,aspect,third,result.label].join(' / '))
      assert.ok(m.equals(p.camera.matrixWorld))
      assert.deepEqual(p.pos,stops[i].site.zone.slice(0,2))
    }
  }
})

test('到场和对准独立，拒绝背向、侧偏、长焦、窄屏、俯瞰和缺失镜头',()=>{
  for(const i of stops.keys()){
    const p=pose(i),cam=p.camera
    const miss=()=>{cam.updateMatrixWorld();assert.equal(locate(i,p).ok,false)}
    cam.rotateY(Math.PI);miss()
    cam.rotateY(-Math.PI+.2);miss()
    cam.rotateY(-.2);cam.zoom=6;cam.updateProjectionMatrix();miss()
    cam.zoom=1;cam.aspect=.18;cam.updateProjectionMatrix();miss()
    cam.aspect=1.5;cam.position.y+=8;cam.updateProjectionMatrix();miss()
    assert.equal(locate(i,{...p,camera:null}).ok,false)
    assert.equal(locate(i,{...p,camera:null,panel:true}).here,true)
    assert.equal(locate(i,{...p,reason:'下车'}).here,false)
    assert.equal(locate(i,{...p,pos:[NaN,0]}).here,false)
    assert.equal(locate(i,{...p,pos:[0,0]}).here,false)
  }
})

test('三条视线均复核。真实障碍挡住快门但不挡文字，移走即可拍',()=>{
  for(const i of stops.keys()){
    const p=pose(i),[x,z]=p.pos,{site}=stops[i]
    const frame=streetFrame({x,z,camera:p.camera})
    for(const point of site.points){
      const result=inspect(site,{...frame,clear:v=>v!==point})
      assert.equal(result.code,'blocked')
    }
    assert.equal(inspect(site,{...frame,safe:false}).ok,false)
    const [tx,,tz]=site.points[0]
    const off=registerBox({x:(x+tx)/2,z:(z+tz)/2,w:.38,d:.38,height:5})
    try{
      const result=locate(i,p)
      assert.ok(result.here)
      assert.equal(result.code,'blocked')
    }finally{off()}
    assert.ok(locate(i,p).ok)
  }
})

function rig(raw=null){
  let place=pose(0)
  const key='test-route',db=new Map([[key,raw]])
  const storage=()=>({getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)})
  const open=()=>createBook({storage,key,scene:i=>locate(i,place)})
  return {open,move:p=>{place=p},read:()=>db.get(key)}
}

test('快门按下时重新核验。离开、非步行、手机遮住、旧按钮、重复按均无效',()=>{
  const {open,move}=rig(),b=open()
  b.start()
  const d=b.getState().draft,p=pose(0)
  assert.equal(b.finish(d,'exitD'),false)
  for(const next of [pose(1),{...p,reason:'工作中'},{...p,panel:true}]){
    move(next)
    assert.equal(b.shoot(d),false)
    if(!next.panel)assert.equal(b.answer(d,1),false)
  }
  move(p)
  b.pause()
  assert.equal(b.shoot(d),false)
  b.start()
  assert.equal(b.shoot(d),false)
  const fresh=b.getState().draft
  assert.ok(b.shoot(fresh))
  assert.equal(b.shoot(fresh),false)
  assert.equal(b.getState().draft.marks,'p')
})

test('纯文字、纯取景、混合均可独自完成。冷启手动恢复，错答不跳步，留念仅含三枚标记',()=>{
  for(const path of ['ttt','ppp','ptp']){
    const {open,move,read}=rig()
    let b=open()
    for(const i of stops.keys()){
      assert.equal(b.getState().active,false)
      b.start()
      const d=b.getState().draft
      assert.equal(d.marks,path.slice(0,i))
      const p=pose(i)
      if(path[i]==='t'){
        move({...p,panel:true,camera:null})
        assert.equal(b.answer(d,[0,2,1][i]),false)
        assert.ok(b.answer(d,[1,0,2][i]))
      }else{
        move(p)
        assert.ok(b.shoot(d))
      }
      b=open()
    }
    b.start()
    const d=b.getState().draft
    assert.equal(b.finish(d,'expo'),false)
    assert.ok(b.finish(d,'exitD'))
    assert.equal(b.finish(d,'exitD'),false)
    assert.deepEqual(JSON.parse(read()),{v:1,draft:null,kept:{marks:path}})
    const kept=open().getState().kept
    assert.equal(b.erase('kept',kept),false)
    assert.ok(b.erase('kept',d))
    assert.equal(open().getState().kept,null)
  }
})

test('与 shelf、bridge 互斥，浏览和切换保留已核验的路标',t=>{
  const a=rig().open(),b=rig().open()
  const shelf=createShelf([{id:'narrative',store:a},{id:'other',store:b}])
  const off=trackShelf(shelf)
  t.after(()=>{off();shelf.dispose()})
  a.start()
  a.shoot(a.getState().draft)
  assert.equal(snapshot().id,'narrative')
  b.start()
  assert.equal(snapshot().id,'other')
  assert.equal(a.getState().active,false)
  a.start()
  assert.equal(a.getState().draft.marks,'p')
  assert.equal(b.getState().active,false)
  a.pause()
  assert.equal(snapshot(),null)
})

test('另一页先写时保留新进度，不覆盖未知版本、损坏记录或失效存储',()=>{
  const {open}=rig(),one=open(),two=open()
  one.start()
  one.shoot(one.getState().draft)
  assert.equal(two.start(),false)
  assert.equal(two.getState().changed,true)
  assert.equal(two.getState().draft.marks,'p')
  for(const raw of ['{','{"v":2}','{"v":1,"draft":{"marks":"tppp"}}','{"v":1,"kept":{"marks":"p"}}']){
    const item=rig(raw),b=item.open()
    assert.ok(b.start())
    assert.equal(b.getState().temporary,true)
    assert.equal(item.read(),raw)
  }
  const b=createBook({key:'tmp',storage:()=>{throw Error()},scene:()=>({here:true,ok:true})})
  b.start()
  assert.ok(b.shoot(b.getState().draft))
  assert.equal(b.getState().temporary,true)
})

test('中心对准但门楣裁切，或宽角下立牌太小，均不能记录',()=>{
  const arch=pose(1,.25)
  arch.camera.fov=81
  arch.camera.updateProjectionMatrix()
  assert.equal(locate(1,arch).code,'crop')
  const sign=pose(2,1)
  sign.camera.fov=130
  sign.camera.updateProjectionMatrix()
  assert.equal(locate(2,sign).code,'small')
})

test('新一轮暂存或删除草稿，均不丢上一次小票',()=>{
  const db=rig('{"v":1,"draft":null,"kept":{"marks":"tpt"}}')
  const b=db.open()
  b.start()
  b.shoot(b.getState().draft)
  b.pause()
  const saved=db.open()
  assert.equal(saved.getState().draft.marks,'p')
  assert.ok(saved.erase('draft',saved.getState().draft))
  assert.deepEqual(JSON.parse(db.read()),{v:1,kept:{marks:'tpt'},draft:null})
})
