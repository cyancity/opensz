import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import {transformSync} from 'rolldown/experimental'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {PerspectiveCamera} from 'three'
import {createNotebook} from '../../contacts.js'
import {createEncounters} from '../book.js'
import {bindDriveInput} from '../../../drive/input.js'
import {gesturePose} from '../../../sz3/avatar/gestures.js'
import {aimOnFoot} from '../../../sz3/movement/aimOnFoot.js'
import {footLook} from '../../../sz3/movement/footLook.js'
import {streetFloorAt} from '../../../sz3/geo/streetFloor.js'
import {scanChime} from './chime.js'
import {
  SKIP_GUARD,beginScene,bindSceneKeys,cameraPush,cardOutcome,overlaySide,playing,sceneGate,sceneKey,
  sceneWake,settleScene,skipScene,stepScene,timing,
} from './scene.js'

const walker={id:'32',generation:1,look:'summit',x:3434,z:-65,y:.07}
const store=new Map()
const storage={
  get length(){return store.size},
  key:i=>[...store.keys()][i],getItem:k=>store.get(k)??null,
  setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k),
}
const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
test.beforeEach(()=>{
  Object.defineProperty(globalThis,'localStorage',{value:storage,configurable:true})
  store.clear()
})
test.after(()=>{
  if(original)Object.defineProperty(globalThis,'localStorage',original)
  else delete globalThis.localStorage
})

// 跑到过场自己结束，记录经过的阶段。
function run(scene,from,step=16){
  const phases=[scene.phase]
  let now=from
  while(playing(scene)&&now<from+20000){
    now+=step
    scene=stepScene(scene,now)
    if(phases.at(-1)!==scene.phase)phases.push(scene.phase)
  }
  return {scene,phases,now}
}

test('过场状态机：扫码 → 盖章 → 成为好友 → 回到卡片，时长符合任务书',()=>{
  const opened={stage:'scan',text:'扫一下'}
  let scene=beginScene(1000,false,opened)
  assert.equal(scene.phase,'scan')
  assert.ok(playing(scene))
  // 开场那一帧还是原来的卡片，不能误判为失败。
  assert.equal(settleScene(scene,opened,1001),scene)
  scene=settleScene(scene,{...opened,pending:true},1002)
  assert.equal(scene.outcome,'pending')
  scene=settleScene(scene,{stage:'saved',text:'已成为游戏好友'},1010)
  assert.equal(scene.outcome,'saved')
  assert.equal(stepScene(scene,1000+timing.full.scan-1).phase,'scan')
  const {scene:end,phases,now}=run(scene,1000)
  assert.deepEqual(phases,['scan','stamp','friend','done'])
  assert.equal(end.skipped,false)
  assert.equal(playing(end),false,'结束后卡片重新接管')
  const scan=timing.full.scan+timing.full.stamp,friend=timing.full.friend
  assert.ok(scan>=2000&&scan<=3000,'扫码过场约 2～3 秒')
  assert.ok(friend>=1500&&friend<=2000,'交朋友过场约 1.5～2 秒')
  assert.ok(Math.abs(now-1000-scan-friend)<=48)
  assert.equal(sceneWake(end,now),null)
})

test('Esc、Enter、空格或点击可以随时跳过，双击的第二下不会误跳',()=>{
  let scene=beginScene(0)
  assert.equal(skipScene(scene,SKIP_GUARD-1),scene)
  scene=settleScene(scene,{stage:'saved'},5)
  scene=stepScene(scene,timing.full.scan+1)
  assert.equal(scene.phase,'stamp')
  const skipped=skipScene(scene,timing.full.scan+40)
  assert.equal(skipped.phase,'done')
  assert.equal(skipped.skipped,true)
  assert.equal(skipScene(skipped,99999),skipped)
  assert.equal(stepScene(skipped,99999),skipped)
  for(const code of ['Escape','Enter','NumpadEnter','Space'])assert.equal(sceneKey({code}),'skip',code)
  assert.equal(sceneKey({key:' '}),'skip')
  assert.equal(sceneKey({code:'Enter',repeat:true}),'hold')
  for(const code of ['KeyW','ArrowUp','KeyE','Digit1','ShiftLeft'])assert.equal(sceneKey({code}),'hold',code)
  assert.equal(sceneKey({code:'KeyR',ctrlKey:true}),null,'浏览器快捷键照常')
})

test('过场占用键盘：吞掉走路和驾驶按键，先松开已按住的控制',t=>{
  const win=new EventTarget()
  const released=[],outside=[]
  let skips=0
  win.addEventListener('sz-controls-release',()=>released.push(1))
  const stopDrive=bindDriveInput(win)
  t.after(stopDrive)
  const stop=bindSceneKeys(win,()=>skips++)
  win.addEventListener('keydown',e=>outside.push(e.code))
  const press=(code,props={})=>{
    const e=Object.assign(new Event('keydown',{cancelable:true}),{code,...props})
    win.dispatchEvent(e)
    return e
  }
  assert.ok(press('KeyW').defaultPrevented)
  press('ArrowLeft')
  press('Enter',{repeat:true})
  assert.equal(skips,0)
  press('Space')
  press('Escape')
  assert.equal(skips,2)
  assert.deepEqual(outside,[],'步行控制器收不到过场期间的按键')
  assert.ok(released.length>=5)
  stop()
  press('KeyW')
  assert.deepEqual(outside,['KeyW'],'过场结束后按键还给游戏')
})

test('编号被占或核对失败时立即收场，不出现「已交换」印章',()=>{
  const opened={stage:'scan'}
  for(const card of [{stage:'scan',reconfirm:true},{text:'这次未能确认名片，请稍后重试。'},null]){
    let scene=beginScene(0,false,opened)
    scene=settleScene(scene,{...opened,pending:true},1)
    scene=settleScene(scene,card,2)
    assert.equal(scene.phase,'done')
    assert.equal(cardOutcome(card),'failed')
  }
  // 一直没有结果：扫码页等一会儿后收场，同样不盖章。
  const {phases}=run(beginScene(0,false,opened),0)
  assert.deepEqual(phases,['scan','done'])
})

test('保存逻辑只执行一次：重复点击、跳过和自然播完都不会再存',async t=>{
  for(const ending of ['skip','natural']){
    store.clear()
    const book=createNotebook('notes:scene')
    const encounters=createEncounters(book,()=>0)
    const confirm=t.mock.method(encounters,'confirm')
    let identity=encounters.identify(walker),card={stage:'scan',text:'扫一下我的游戏名片'},scene=null,now=0
    // 与 NearbyTalk.scan 相同的流程：按下就核对，核对期间按钮不可用。
    async function scan(){
      if(card.pending)return
      card={...card,pending:true}
      const result=await encounters.confirm(identity,()=>true)
      identity=result.person
      card={stage:'saved',text:'已成为游戏好友。'}
    }
    let pending=null
    function press(action){
      const gate=sceneGate(scene,action,card,now,false)
      if(!gate.forward)return false
      scene=gate.scene
      if(action==='scan'&&card.stage==='scan')pending=scan()
      return true
    }
    assert.equal(press('scan'),true)
    assert.ok(playing(scene))
    // 过场期间卡片上的任何按钮都不再转交。
    for(const action of ['scan','scan','open','back','close'])assert.equal(press(action),false,action)
    await pending
    scene=settleScene(scene,card,now+=20)
    assert.equal(scene.outcome,'saved')
    if(ending==='skip')scene=skipScene(scene,now+=400)
    else scene=run(scene,now).scene
    assert.equal(playing(scene),false)
    // 回到已保存的卡片：再按「模拟扫码」也不会触发第二次保存。
    assert.equal(press('scan'),true)
    assert.equal(sceneGate(scene,'scan',card,now,false).scene,scene)
    assert.equal(confirm.mock.callCount(),1,ending)
    assert.equal(book.ids().length,1,ending)
    assert.equal(identity.friend,true)
    confirm.mock.restore()
  }
})

test('减少动态效果：过场改成短暂淡入淡出，镜头位置和视角都不动',()=>{
  const reduced=beginScene(0,true)
  assert.equal(cameraPush(reduced),false)
  assert.equal(cameraPush(beginScene(0,false)),true)
  assert.equal(cameraPush(skipScene(beginScene(0,false),500)),false)
  const r=timing.reduced
  assert.ok(r.scan+r.stamp+r.friend<=2300)
  const {phases}=run(settleScene(reduced,{stage:'saved'},1),0)
  assert.deepEqual(phases,['scan','stamp','friend','done'])

  function shot(reduce,cutscene,frames){
    const camera=new PerspectiveCamera(55,16/9,.01,500)
    camera.rotation.order='YXZ'
    const framing={reduce:{matches:reduce}}
    const x=-99,z=-195.48,ground=streetFloorAt(x,z),eye=.3344
    const player={yaw:Math.PI,pos:[x,z],moving:false},pitch={current:-.105}
    const out=[]
    for(let i=0;i<frames.length;i++){
      gesturePose.cutscene=cutscene&&frames[i]
      aimOnFoot(camera,{visible:true},{current:null},{height:0},x,z,ground,eye,eye-.02,framing,
        {step:()=>({x:0,y:0})},1/30,1/30,0,1,0,null,false,0,{camMode:'third'},pitch,player)
      out.push({fov:camera.fov,position:camera.position.clone(),rotation:camera.rotation.clone()})
    }
    gesturePose.cutscene=false
    footLook.reset()
    return out
  }
  const frames=[...Array(45).fill(true),...Array(75).fill(false)]
  const base=shot(false,false,frames)
  const calm=shot(true,true,frames)
  const full=shot(false,true,frames)
  for(let i=0;i<frames.length;i++){
    assert.equal(calm[i].fov,base[i].fov,'减少动态效果时视角不变 '+i)
    assert.ok(calm[i].position.equals(base[i].position),'减少动态效果时机位不变 '+i)
    assert.ok(calm[i].rotation.equals(base[i].rotation),'减少动态效果时朝向不变 '+i)
    assert.ok(full[i].position.equals(base[i].position),'推近只收视角，不移动机位 '+i)
  }
  assert.ok(full[44].fov<base[44].fov*.87,'完整模式会推近')
  assert.ok(full[3].fov>full[44].fov,'推近是平滑的')
  assert.equal(full.at(-1).fov,base.at(-1).fov,'过场结束后视角回到原样')
})

test('手机和徽标放在街坊的另一侧，不挡对方的脸',()=>{
  assert.equal(overlaySide(.35),'left','街坊在右（常规过肩镜头），手机放左边原卡片的位置')
  assert.equal(overlaySide(0),'left')
  assert.equal(overlaySide(-.4),'right','街坊在左，手机换到右边')
  assert.equal(overlaySide(NaN),'left')
})

test('嘀声是现场合成的，跟随静音和音量设置',()=>{
  const settings={master:1,engine:1,ambient:1,music:1,voice:1,muted:false}
  const nodes=[]
  const param=()=>({value:1,setValueAtTime(){},exponentialRampToValueAtTime(){},setTargetAtTime(){}})
  const node=extra=>{const n={connections:[],connect(to){this.connections.push(to)},disconnect(){this.connections=[]},...extra};nodes.push(n);return n}
  const ctx={
    currentTime:3,destination:{},state:'running',addEventListener(){},
    createGain:()=>node({gain:param()}),
    createOscillator:()=>node({type:'',frequency:param(),started:null,start(t){this.started=t},stop(t){this.stopped=t}}),
  }
  assert.equal(scanChime(null,settings),false)
  assert.equal(scanChime(ctx,{...settings,muted:true}),false)
  assert.equal(scanChime(ctx,{...settings,ambient:0}),false)
  assert.equal(scanChime(ctx,{...settings,master:0}),false)
  assert.equal(nodes.length,0)
  assert.equal(scanChime(ctx,settings),true)
  const oscillators=nodes.filter(n=>n.start)
  assert.ok(oscillators.length>=1)
  for(const osc of oscillators)assert.ok(osc.stopped-osc.started<=.2,'短促的一声')
  for(const osc of oscillators)osc.onended()
  assert.ok(nodes.filter(n=>n.start||n.frequency).every(n=>!n.connections.length),'播完断开节点')
})

test('过场画面：顶层覆盖、可跳过提示、徽标文案，没有真实二维码或相机',async t=>{
  const hooks=registerHooks({load(url,context,next){
    if(url.endsWith('.css'))return {format:'module',shortCircuit:true,source:''}
    if(!url.endsWith('/FriendScene.jsx'))return next(url,context)
    const source=transformSync(url,readFileSync(new URL(url),'utf8'),{sourceType:'module'}).code
    return {format:'module',shortCircuit:true,source}
  }})
  t.after(()=>hooks.deregister())
  const {default:FriendScene}=await import('./FriendScene.jsx')
  const person={name:'林晓',role:'奶茶店员'}
  const render=scene=>renderToStaticMarkup(createElement(FriendScene,{scene,person,update(){},touchSession(){}}))
  const scan=render(beginScene(0))
  assert.match(scan,/popover="manual"/)
  assert.match(scan,/data-phase="scan"/)
  assert.match(scan,/游戏名片/)
  assert.match(scan,/Esc \/ Enter \/ 空格 跳过/)
  assert.match(scan,/轻点画面跳过/)
  assert.doesNotMatch(scan,/已交换|成为你的游戏好友|<video|getUserMedia|https?:/)
  let saved=settleScene(beginScene(0),{stage:'saved'},1)
  saved=stepScene(saved,timing.full.scan)
  const stamp=render(saved)
  assert.match(stamp,/已交换/)
  assert.match(stamp,/fs-card/)
  const friend=render(stepScene(saved,timing.full.scan+timing.full.stamp))
  assert.match(friend,/林晓<\/em> 成为你的游戏好友/)
  assert.match(friend,/林晓成为你的游戏好友/,'读屏同样播报')
  const calm=render(stepScene(settleScene(beginScene(0,true),{stage:'saved'},1),timing.reduced.scan))
  assert.match(calm,/data-reduced="true"/)
  assert.doesNotMatch(calm,/fs-card/,'减少动态效果时名片不飞')
  const css=readFileSync(new URL('./friendScene.css',import.meta.url),'utf8')
  assert.match(css,/\.nearby-talk\[open\]\[data-scene\]\{visibility:hidden\}/,'过场期间卡片让出画面')
  const calmRules=css.slice(css.indexOf('/* 减少动态效果'),css.indexOf('@keyframes'))
  const moves=[...calmRules.matchAll(/animation:([^;}]*)/g)].map(m=>m[1])
  assert.ok(moves.length>=5)
  for(const value of moves)assert.doesNotMatch(value,/fs-(rise|drop|fly|seal|spark|sweep|bar-|pop|ring|up)\b/,'减少动态效果只用淡入淡出')
})
