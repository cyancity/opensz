import test from 'node:test'
import assert from 'node:assert/strict'
import {eyeHeight} from '../avatar/appearance.js'
import {registerBox,routeAround} from '../collision/world.js'
import {stopById} from '../life/contracts.js'
import {LOC_MAP} from '../locations.js'
import {approach,spotFor,spots} from './places.js'
import {PerspectiveCamera} from 'three'
import {streetFrame} from './street.js'
import {assess,guidePosition} from './composition.js'
import {responsiveFov} from '../touch/fov.js'

// Mirror the orbit length, pitch limit and portrait FOV of aimOnFoot.js.
// An arriving companion stands about 2.4 m to one side and behind us.
function frame(p,aspect,selfie=false,eye=.316,fov=selfie?48:72,dyaw=0,dpitch=0){
 const cam=new PerspectiveCamera(responsiveFov(fov,aspect,aspect!==16/9),aspect,.01,195)
 const [x,z,,,floor]=p.zone
 const [gx,gy]=guidePosition(p,selfie,aspect)
 const [xx,yy,zz]=(selfie&&p.portrait?p.portrait:p.points)[0],h=Math.hypot(xx-x,zz-z)
 const t=Math.tan(cam.fov*Math.PI/360)
 const lift=floor+eye-(selfie?.064:0)
 let pitch=Math.atan2(yy-lift,h)-Math.atan(gy*t)
 if(selfie)pitch=Math.min(.58,Math.asin((eye-.084)/.53),pitch)
 const yaw=Math.atan2(x-xx,z-zz)+Math.atan(gx*t*aspect/Math.cos(pitch))+dyaw
 pitch+=dpitch
 if(selfie){
  const r=.53*Math.cos(pitch)
  cam.position.set(x+r*Math.sin(yaw),lift-.53*Math.sin(pitch),z+r*Math.cos(yaw))
  cam.lookAt(x,lift,z)
 }else{
  cam.position.set(x,lift,z)
  cam.rotation.set(pitch,yaw,0,'YXZ')
 }
 cam.updateMatrixWorld()
 const peerOffset=.174,behind=.447
 const peers=[{x:x-Math.cos(yaw)*peerOffset-Math.sin(yaw)*behind,z:z+Math.sin(yaw)*peerOffset-Math.cos(yaw)*behind,y:floor,height:.35,visible:true}]
 return streetFrame({x,z,camera:cam,selfie,peers})
}

test('五个不同机位都可从现有步行落点到达，有人行铺面且视线不会穿过建筑',()=>{
  const origins={station:stopById('avenue'),exchange:stopById('avenue'),wongtee:stopById('wongtee'),
    expo:LOC_MAP.job_expo,hotel:LOC_MAP.job_waimai}
  assert.equal(new Set(spots.map(p=>p.layout)).size,5)
  for(const p of spots){
    const [x,z,,,y]=p.zone
    const f=frame(p,16/9)
    assert.equal(f.safe,true,p.id)
    assert.ok(Math.abs(f.floor-y)<.001,p.id)
    assert.ok(routeAround(...origins[p.id].pos,x,z,.09).length>0,p.id)
    for(const point of p.points)assert.ok(f.clear(point),p.id)
    assert.equal(approach(p,x,z).bearing,p.id==='expo'?'南':'北')
    assert.equal(approach(p,x,z+5).here,false)
  }
  assert.notDeepEqual(spotFor('expo').zone.slice(0,2),stopById('expo').pos)
  assert.equal(approach(spotFor('station'),...stopById('avenue').pos).here,true)
})

test('机位边缘抽样仍在人行区域，低视点能看到三处构图目标',()=>{
  const camera=new PerspectiveCamera()
  for(const p of spots){
    const [sx,sz,w,h,level]=p.zone
    for(let i=-7;i<=7;i++)for(let j=-7;j<=7;j++){
      if(i*i+j*j>49)continue
      const x=sx+i*w/7,z=sz+j*h/7
      camera.position.set(x,level+eyeHeight({height:150}),z)
      const f=streetFrame({x,z,camera})
      assert.ok(f.safe&&Math.abs(f.floor-level)<.021&&p.points.every(q=>f.clear(q)),p.id+' '+i+','+j)
    }
  }
})

test('400 组取景组合，含横竖手机、平板、桌面、身高 150–200 cm、视野与双人自拍',()=>{
  let checked=0
  for(const height of [150,167,180,200]){
    const eye=eyeHeight({height})
    for(const p of spots)for(const aspect of [320/915,390/844,844/390,16/9,1024/768]){
      for(const selfie of [false,true])for(const fov of selfie?[48]:[55,72,90]){
        const f=frame(p,aspect,selfie,eye,fov)
        const result=assess(p,selfie?'pair':'solo',f)
        assert.equal(result.kind,'ready',[p.id,height,aspect,selfie,fov].join(' / '))
        assert.ok(f.camera.position.y>f.floor)
        checked++
      }
    }
  }
  assert.equal(checked,400)
})

test('走到坐标、靠近路线、背对地标、桥上拍或只有一小块挤进画面都不能完成',()=>{
  for(const p of spots){
    const f=frame(p,16/9)
    const check=edit=>assess(p,'solo',{...f,...edit})
    assert.equal(check({active:false}).kind,'inactive')
    assert.equal(check({x:f.x+8}).kind,'distance')
    assert.equal(check({floor:f.floor+1.5}).kind,'floor')
    assert.equal(check({safe:false}).kind,'floor')
    assert.equal(check({clear:()=>false}).kind,'obscured')
    const backwards=frame(p,16/9,false,.31,72,Math.PI)
    assert.equal(assess(p,'solo',backwards).kind,'direction')
    const zoomed=frame(p,16/9)
    zoomed.camera.position.y+=4
    assert.equal(assess(p,'solo',zoomed).kind,'floor')
    const narrow=frame(p,.42)
    narrow.camera.fov=12
    narrow.camera.updateProjectionMatrix()
    assert.equal(assess(p,'solo',narrow).ok,false)
    const hidden=frame(p,16/9)
    hidden.camera.far=1
    hidden.camera.updateProjectionMatrix()
    assert.equal(assess(p,'solo',hidden).ok,false)
  }
})

test('构图位置与真实障碍改变结果，站位本身不发放进度',()=>{
  const p=spotFor('station'),f=frame(p,16/9)
  const release=registerBox({x:f.x,z:f.z-1.2,w:1.25,d:.15,height:4})
  try{assert.equal(assess(p,'solo',f).kind,'obscured')}
  finally{release()}
  assert.equal(assess(p,'solo',f).kind,'ready')
  const wide=spotFor('exchange')
  const centre=frame(wide,16/9)
  centre.camera.lookAt(...wide.points[0])
  centre.camera.updateMatrixWorld()
  assert.equal(assess(wide,'solo',centre).kind,'direction')
})

test('合影须自拍与两人同框，拒绝被挡、同位、不可见、过远、坏坐标及后方的人',()=>{
  const p=spotFor('wongtee')
  const f=frame(p,16/9,true),peer=f.peers[0]
  assert.equal(assess(p,'pair',frame(p,16/9)).kind,'selfie')
  assert.equal(assess(p,'pair',f).ok,true)
  assert.match(assess(p,'pair',{...f,partner:'resident'}).text,/名片街坊入镜/)
  assert.match(assess(p,'pair',{...f,partner:'player'}).text,/同行朋友入镜/)
  for(const edit of [{visible:false},{visible:undefined},{x:f.x,z:f.z},{x:NaN},{y:peer.y+1},
    {height:.8},{x:f.x+3},{z:f.z+1},{x:f.x,z:f.z-.5}]){
    assert.equal(assess(p,'pair',{...f,peers:[{...peer,...edit}]}).kind,'peer')
  }
  assert.equal(assess(p,'pair',{...f,peers:[]}).kind,'peer')
  assert.equal(assess(p,'pair',{...f,clear:point=>p.points.includes(point)}).kind,'peer')
  assert.equal(assess(p,'solo',{...f,peers:[]}).ok,true)
})
