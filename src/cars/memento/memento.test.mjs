import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Scene,Vector3} from 'three'
import {createCast} from './cast.js'
import {aim,cameraBackup,inside,tripod} from './framing.js'
import {createCamera,openCamera,closeCamera,currentCamera} from './session.js'
import {hideRoofPeers} from './permit.js'
import {cleanCaption,copyFrame,fitPhoto,instantPrint} from './print.js'

test('支架使用本人的骨骼、身高和同伴实际座位，不添名牌。退回单人和关闭后及时释放模型',()=>{
  const scene=new Scene(), camera=new PerspectiveCamera(62,.49,.12,380)
  const cast=createCast(scene)
  const a={x:-2.5,z:4.8,yaw:.485,pitch:.106,keys:new Set(),seat:null}
  const appearance={look:'cycle',height:175}
  const self=cast.self(a,{appearance,panel:'roof-memento'})
  const peer=cast.self({...a,x:-1.3,seat:{x:1,z:3,yaw:0}},{appearance:{look:'study',height:166}})
  assert.equal(peer.pose,6)
  aim(camera,tripod([self,peer],camera.aspect))
  cast.show([self,peer],appearance,.016,camera,'heart')
  scene.updateMatrixWorld(true)
  const bodies=scene.getObjectsByProperty('isSkinnedMesh',true)
  assert.equal(bodies.length,2)
  assert.equal(scene.getObjectsByProperty('isSprite',true).length,0)
  let disposed=0
  for(const [i,member] of bodies.entries()){
    const subject=i?peer:self
    assert.deepEqual(member.getWorldPosition(new Vector3()).toArray(),[subject.x,0,subject.z])
    const eyes=member.skeleton.getBoneByName('eyes').getWorldPosition(new Vector3())
    assert.ok(i?eyes.y>1.15&&eyes.y<1.33:eyes.y>1.54&&eyes.y<1.69)
    const v=eyes.project(camera)
    assert.ok(Math.abs(v.x)<.95&&Math.abs(v.y)<.95)
    member.geometry.addEventListener('dispose',()=>disposed++)
  }
  cast.show([self],appearance,.016,camera,'wave')
  assert.equal(disposed,1)
  assert.equal(scene.getObjectsByProperty('isSkinnedMesh',true).length,1)
  cast.dispose()
  assert.equal(disposed,2)
  assert.equal(scene.children.length,0)
})

test('手机横竖、平板和桌面支架投影，站坐、身高、距离和偏角变化均不移人，每帧还原走路镜头',()=>{
  const backup=cameraBackup()
  let total=0
  for(const aspect of [320/844,390/844,844/390,16/9,.75,1.33]){
    const camera=new PerspectiveCamera(62,aspect,.12,380)
    camera.position.set(-2.5,1.672,4.8)
    camera.lookAt(0,1,0)
    camera.updateMatrixWorld(true)
    const pose=camera.matrixWorld.toArray(),lens=camera.projectionMatrix.toArray()
    for(const height of [145,168,205])for(const kind of [0,6]){
      for(const dx of [0,.72,1.7,3.5,4.5])for(const angle of [-.53,0,.53]){
        const a=Object.freeze({x:-2.5,y:0,z:4.8,height,pose:kind,yaw:2.657})
        const b=Object.freeze({...a,x:a.x+dx,height:180,pose:0})
        const group=dx?[a,b]:[a]
        backup.save(camera)
        assert.ok(aim(camera,tripod(group,aspect,angle)))
        assert.ok(group.every(s=>inside(camera,s)))
        backup.restore()
        assert.deepEqual(camera.matrixWorld.toArray(),pose)
        assert.deepEqual(camera.projectionMatrix.toArray(),lens)
        assert.equal(camera.near,.12)
        assert.equal(camera.fov,62)
        total++
      }
    }
  }
  assert.equal(total,540)
})

test('只有新鲜绘制的两帧才解锁快门，加载中、重复按、取消、关闭及压缩迟到均不会留图',async()=>{
  let t=1000,shots=0,finish
  const camera=createCamera({now:()=>t,copy:()=>{
    shots++
    return new Promise(resolve=>{finish=resolve})
  }})
  const frame=()=>camera.after(camera.getState(),{})
  assert.equal(camera.shoot(),false)
  frame()
  assert.equal(camera.shoot(),false)
  frame()
  assert.ok(camera.shoot(true))
  assert.equal(camera.shoot(),false)
  t+=2040;camera.tick()
  assert.equal(camera.getState().count,1)
  assert.ok(camera.cancel())
  t+=1200;camera.tick();frame()
  assert.equal(shots,0)
  assert.ok(camera.shoot(true))
  assert.equal(camera.getState().count,3)
  t+=2999;camera.tick();frame()
  assert.equal(shots,0)
  t++;camera.tick()
  assert.equal(camera.getState().phase,'shoot')
  frame();frame()
  assert.equal(shots,1)
  camera.dispose()
  finish({blob:{size:2}})
  await Promise.resolve()
  assert.deepEqual(camera.getState(),{phase:'closed'})
})

test('图形不可用与编码失败可重试，切出拍摄后正常同伴渲染恢复',async()=>{
  const session=openCamera()
  assert.equal(hideRoofPeers(),true)
  assert.equal(currentCamera(),session)
  assert.equal(openCamera(),session)
  closeCamera({})
  assert.equal(hideRoofPeers(),true)
  closeCamera(session)
  assert.equal(currentCamera(),null)
  assert.equal(hideRoofPeers(),false)
  let t=0
  const camera=createCamera({now:()=>t,copy:async()=>{throw Error()}})
  t=7200
  camera.tick()
  assert.equal(camera.getState().phase,'error')
  assert.ok(camera.setup('stand'))
  camera.after(camera.getState(),{})
  camera.after(camera.getState(),{})
  assert.ok(camera.adjust('angle',1.5))
  assert.equal(camera.getState().angle,1)
  assert.ok(camera.adjust('gesture','wave'))
  assert.equal(camera.adjust('gesture','other'),false)
  assert.ok(camera.shoot())
  camera.after(camera.getState(),{})
  await Promise.resolve()
  assert.equal(camera.getState().phase,'error')
  assert.equal(camera.getState().photo,null)
  assert.equal(camera.setup('view'),true)
})

function paper(){
  const trace={text:[],copied:[],encoded:[]}
  const context={
    drawImage(...args){trace.copied.push(args)},
    createLinearGradient:()=>({addColorStop(){}}),
    fillRect(){},strokeRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},
    fillText(text){trace.text.push(text)},
  }
  const canvas={
    getContext:k=>k==='2d'?context:null,
    toBlob(fn,mime,quality){
      trace.encoded.push({mime,quality,w:canvas.width,h:canvas.height})
      fn({type:mime,size:4096})
    },
  }
  return {canvas,trace}
}
test('4K 原图全尺寸，拍立得另用相纸，保留原始画布且不引入玩家信息',async()=>{
  const source=Object.freeze({width:3840,height:2160,nickname:'private-name',chat:'private-message'})
  const raw=paper(),card=paper()
  const promise=copyFrame(source,()=>raw.canvas)
  assert.equal(raw.trace.copied.length,1)
  assert.equal(raw.trace.copied[0][0],source)
  const jpeg=await promise
  assert.equal(jpeg.scaled,false)
  assert.deepEqual(raw.trace.encoded,[{mime:'image/jpeg',quality:.955,w:3840,h:2160}])
  assert.deepEqual(raw.trace.text,[])
  assert.equal(raw.canvas.width,1)
  const image=Object.freeze({naturalWidth:3840,naturalHeight:2160,nickname:'private-name'})
  await instantPrint(image,'天台再见！',()=>card.canvas)
  assert.equal(card.trace.copied[0][0],image)
  assert.deepEqual(card.trace.text,['天台再见！','S H E N Z H E N    /    F U T I A N'])
  assert.equal(card.canvas.height,1)
  assert.equal(jpeg.blob.size,4096)
  assert.ok(fitPhoto(7680,4320).scaled)
  assert.throws(()=>fitPhoto(0,1920))
  assert.throws(()=>fitPhoto(Infinity,1920))
  assert.throws(()=>copyFrame(source,()=>({getContext:()=>null})))
  assert.equal(cleanCaption('福田\n\u202E '),'福田 ')
  assert.equal(cleanCaption('花'.repeat(80)),'花'.repeat(18))
  assert.equal(cleanCaption({name:'someone'}),'')
})
