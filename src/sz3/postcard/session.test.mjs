import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {createWalk,validShot} from './session.js'
import {createAlbum} from './album.js'
import {spotFor} from './places.js'

// Simulated encoder output, with JPEG envelope only. Tests never read a
// user's canvas, connect to a server, access a real database or write files.
const jpeg='data:image/jpeg;base64,'+btoa('\xff\xd8\xff\xe0'+'x'.repeat(240)+'\xff\xd9')
function storage(){
  const rows=new Map()
  const disk={getItem:key=>rows.get(key)??null,setItem:(key,value)=>rows.set(key,value)}
  return {rows,read:()=>disk}
}
function sample(id='station'){
  const p=spotFor(id)
  const [x,z,,,floor]=p.zone
  const camera=new PerspectiveCamera(72,16/9,.01,180)
  camera.position.set(x,floor+.32,z)
  camera.lookAt(...p.points[0])
  camera.updateMatrixWorld()
  return {x,z,floor,camera,safe:true,clear:()=>true,active:true}
}
function create(db,key='profile:a'){
  let value=sample(),time=0
  return {
    game:createWalk({key,storage:db.read,readFrame:()=>value,now:()=>time}),
    move:next=>{value=next},
    advance:delta=>{time+=delta},
  }
}

test('自由顺序，近点预览不计完成，拍摄只保存本档的地点位且不写任务与个人标记',()=>{
  const db=storage()
  const untouched=JSON.stringify({task:{id:'welcome',index:1},pin:{name:'原标记'},route:{index:2},
    wallet:55,ledger:['原记录'],automatic:true})
  db.rows.set('save:a',untouched)
  const {game,move}=create(db)
  assert.equal(game.inspect(),null)
  assert.equal(game.shutter(),null)
  assert.equal(game.start('https://example.invalid/'),false)
  assert.equal(game.start('expo','script'),false)
  const visits=['expo','station','wongtee','expo']
  for(const [i,id] of visits.entries()){
    move(sample(id))
    assert.equal(game.start(id),true)
    assert.equal(game.inspect().ok,true)
    const ticket=game.shutter()
    assert.equal(Object.keys(game.getState().stamps).length,Math.min(i,3))
    assert.equal(game.finish(ticket,jpeg),true)
    assert.equal(game.getState().result.repeated,i===3)
    assert.equal(game.finish(ticket,jpeg),false)
    game.closePhone()
    assert.equal(game.getState().active,null)
  }
  const expected={expo:1,station:1,wongtee:1}
  assert.deepEqual(create(db).game.getState().stamps,expected)
  assert.deepEqual(create(db,'profile:b').game.getState().stamps,{})
  assert.deepEqual(JSON.parse(db.rows.get('profile:a')),{v:1,stamps:expected})
  assert.equal(db.rows.get('save:a'),untouched)
  assert.equal(db.rows.size,2)
  assert.doesNotMatch(JSON.stringify(game.getState()),/data:image|camera|visible|coordinate|height/)
})

test('快门当帧朝向才有效，不接受 JPEG 编码期间的换点、失效帧及重复票据',()=>{
  const db=storage(),{game,move,advance}=create(db)
  game.start('station')
  const reversed=sample()
  reversed.camera.rotateY(Math.PI)
  reversed.camera.updateMatrixWorld()
  move(reversed)
  const wrong=game.shutter()
  move(sample())
  assert.equal(game.finish(wrong,jpeg),false)
  assert.equal(game.getState().result.ok,false)
  assert.deepEqual(game.getState().stamps,{})
  let ticket=game.shutter()
  game.start('expo')
  assert.equal(game.finish(ticket,jpeg),false)
  game.start('station')
  ticket=game.shutter()
  game.closePhone()
  assert.equal(game.getState().active.id,'station')
  assert.equal(game.finish(ticket,jpeg),false)
  ticket=game.shutter()
  advance(10001)
  assert.equal(game.finish(ticket,jpeg),false)
  assert.equal(game.finish(game.shutter(),'data:text/html,not-a-photograph'),false)
  const a=game.shutter(),b=game.shutter()
  assert.equal(game.finish(a,jpeg),false)
  assert.equal(game.finish({},jpeg),false)
  assert.equal(db.rows.size,0)
  move(reversed)
  assert.equal(game.finish(b,jpeg),true)
  assert.equal(game.getState().stamps.station,1)
  game.stop()
  assert.equal(game.getState().active,null)
})

test('跨页合并仅接受版本和地点白名单，禁用存储后进度在本页仍可玩',()=>{
  const db=storage()
  db.rows.set('profile:a',JSON.stringify({v:1,stamps:{station:2,expo:-1,hotel:'1',extra:1},url:'private'}))
  const {game}=create(db)
  assert.deepEqual(game.getState().stamps,{station:2})
  db.rows.set('profile:a',JSON.stringify({v:1,stamps:{wongtee:1}}))
  game.start('station')
  game.finish(game.shutter(),jpeg)
  assert.deepEqual(game.getState().stamps,{station:3,wongtee:1})
  db.rows.set('profile:a',JSON.stringify({v:2,stamps:{expo:1}}))
  assert.deepEqual(create(db).game.getState().stamps,{})
  const blocked=create({read:()=>{throw Error('no storage')}}).game
  blocked.start('station')
  assert.equal(blocked.finish(blocked.shutter(),jpeg),true)
  assert.equal(blocked.getState().temporary,true)
  assert.deepEqual(blocked.getState().stamps,{station:1})
})

test('仅在相机取样时读取当前接入的同场好友，关闭或替换后不会再读旧来源',()=>{
  const calls=[]
  const game=createWalk({key:'test',storage:storage().read,readFrame:(mode,read)=>{
    if(mode==='pair')read?.()
    return sample()
  }})
  const off=game.setPeers(()=>calls.push(1))
  game.inspect()
  game.start('station')
  game.inspect()
  assert.deepEqual(calls,[])
  game.start('station','pair')
  game.inspect()
  const release=game.setPeers(()=>calls.push(2))
  off()
  game.inspect()
  release()
  game.inspect()
  assert.deepEqual(calls,[1,2])
})

test('照片须明确确认后才会编码并写入按角色隔离的本地相册，替换和删除仅影响该地点',async()=>{
  const files=new Map()
  let encoded=0
  const run=async(action,key,blob)=>{
    if(action==='get')return files.get(key)??null
    if(action==='delete')files.delete(key)
    if(action==='put')files.set(key,blob)
  }
  const encode=async()=>{encoded++;return new Blob(['pixels-'+encoded],{type:'image/jpeg'})}
  const a=createAlbum('a',run,encode),b=createAlbum('b',run,encode)
  assert.equal(validShot(jpeg),true)
  for(const bad of [null,'https://example.invalid/photo',jpeg.slice(0,-4),jpeg+'A'.repeat(700000),'data:image/jpeg;base64,/9j/']){
    assert.equal(validShot(bad),false)
    await assert.rejects(a.save('station',bad,true))
  }
  await assert.rejects(a.save('station',jpeg,'true'))
  await assert.rejects(a.save('unknown',jpeg,true))
  assert.equal(encoded,0)
  assert.equal(files.size,0)
  await a.save('station',jpeg,true)
  await a.save('expo',jpeg,true)
  await a.save('station',jpeg,true)
  assert.equal(files.size,2)
  assert.equal(await (await a.read('station')).text(),'pixels-3')
  assert.equal(await b.read('station'),null)
  await assert.rejects(a.erase('station',false))
  await a.erase('station',true)
  assert.equal(await a.read('station'),null)
  assert.equal(await (await a.read('expo')).text(),'pixels-2')
})
