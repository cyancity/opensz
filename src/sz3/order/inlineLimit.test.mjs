import test from 'node:test'
import {createTerracePad} from '../../cars/terrace.js'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {compileFunction} from 'node:vm'
import {transformSync} from 'rolldown/utils'
import {assessOffense,isRestricted,reasonText,strictHours} from './law.js'
import * as pickup from '../roadRules/pickup.js'
import {prepareTrial} from '../../mods/trial.js'
import {examples} from '../../mods/exampleCatalog.js'

// 只在内存中解析单个组件的 JSX。替换外部依赖，直接调用按钮回调，
// 包括在渲染与点击之间收到另一页处罚的情形。
function component(path,names,context){
  const source=readFileSync(new URL(path,import.meta.url),'utf8')
  const {code,errors}=transformSync(path,source,{jsx:{runtime:'classic'}})
  assert.equal(errors.length,0,errors.join('\n'))
  const body=code.replace(/^import .*$/gm,'').replace(/^export \{.*$/gm,'').replace(/^export (default )?/gm,'')
  const load=compileFunction('return (()=>{'+body+'\n;return {'+names+'}})()',Object.keys(context))
  return load(...Object.values(context))
}
function nodes(tree){
  if(Array.isArray(tree))return tree.flatMap(nodes)
  return tree?.type?[tree,...nodes(tree.children)]:[]
}
function label(tree){
  if(Array.isArray(tree))return tree.map(label).join('')
  if(tree?.type)return label(tree.children)
  return typeof tree==='string'||typeof tree==='number'?String(tree):''
}
function button(tree,text){
  const hit=nodes(tree).find(n=>n.type==='button'&&label(n).includes(text))
  assert.ok(hit,'缺少按钮 '+text)
  return hit.props
}
function fixture(){
  const target={id:'a',name:'目的地',label:'车站',pos:[5,5]}
  const actions=[],record=name=>()=>actions.push(name)
  let state={panel:'metro',money:200,owned:{},ledger:[],pin:target,route:{target},task:{id:'a',index:0}}
  let now=1000
  const getState=()=>state
  const api={
    React:{createElement:(type,props,...children)=>({type,props,children}),Fragment:'fragment'},
    useState:v=>[typeof v==='function'?v():v,record('update')],useRef:current=>({current}),
    useCallback:fn=>fn,useEffect:()=>{},useLayoutEffect:()=>{},Date:{now:()=>now},
    isRestricted:(s,t=now)=>isRestricted(s,t),reasonText,wantsTouch:()=>false,
    useSz:getState,getState,sz:{pos:[0,0]},drive:{mode:'walk',vehicles:[]},motion:{},
    pilot:{leave:()=>{}},isPaused:()=>false,
    useRT:()=>({}),rt:{pause:record('pause')},set:record('set'),toast:record('toast'),
    markPlace:record('mark'),clearPin:record('clear'),navigate:record('walk'),
    stopWalking:record('stop'),boardRide:record('ride'),targetOf:s=>s.pin,taskStep:()=>target,
    contractById:()=>({steps:[target]}),atStep:()=>false,stepDistance:()=>10,distanceText:()=>'50 m',
    TRANSIT:[target],LOCS:[target],closestStop:()=>target,quote:()=>({available:true,fare:6,stop:target}),
    yuan:n=>'¥'+n,levelOf:()=>1,knownProfiles:()=>[],roadCarId:()=>'owned',cleanName:()=>'',ASSETS:[],
    LEVELS:[],RANKS:[],profileName:'玩家',slot:'',idleIncome:()=>0,directionTo:()=>({}),
    WorkshopTabs:'tabs',WalkCards:'cards',Icon:'icon',CityDock:'dock',StreetDock:'street',LifeBoard:'board',RideOptions:'rides',garage:record('garage'),
  }
  Object.assign(api,component('./InlineLimit.jsx','useLimit,InlineLimit,boardingHint',api))
  return {api,actions,getState,lock:()=>{state={...state,law:{reason:'pedestrian',lockedUntil:62001}}},
    advance:t=>{now=t}}
}

test('暂停驾驶时地图仍可标记、清除和步行带路',()=>{
  const {api,actions,lock}=fixture()
  api.taskStep=()=>null
  api.markPlace=pos=>{actions.push('mark');return {pos}}
  api.useState=v=>[v===null?{anchor:[10,10],raw:[1,1],name:'新地点'}:v,()=>actions.push('show')]
  const {CityMap}=component('../CityMap.jsx','CityMap',api)
  const before=CityMap({})
  lock()
  const map=CityMap({})
  assert.ok(!button(map,'步行去这里').disabled)
  assert.ok(!button(map,'步行带路').disabled)
  button(before,'步行去这里').onClick()
  button(map,'步行带路').onClick()
  assert.deepEqual(actions.splice(0),['mark','show','walk','walk'])
  button(map,'标记此处').onClick()
  assert.deepEqual(actions,['mark','show'])
  button(map,'清除标记').onClick()
  assert.ok(actions.includes('clear'))
})

test('暂停驾驶仍能搭地铁、打车和步行，试驾与常用车回调复查实时状态',()=>{
  const {api,lock,actions,getState,advance}=fixture()
  const {callPorsche,callCar}=component('../life/LifeHud.jsx','callPorsche,callCar',api)
  const travel=component('../hud/Travel.jsx','Metro,Profile,RideOptions',api)
  const {Active}=component('../hud/LifeBoard.jsx','Active',{...api,...travel})
  const render=()=>{
    const s=getState()
    return [travel.Metro({s,callPorsche}),travel.Profile({s,callCar}),travel.RideOptions({s,target:s.pin}),Active({s})]
  }
  const before=render()
  lock()
  const after=render()
  for(const text of ['免费试驾','呼叫常用车']){
    assert.ok(button(after,text).disabled,text)
    button(before,text).onClick()
  }
  assert.ok(!button(after,'取消委托').disabled)
  assert.doesNotMatch(label(after),/按 F|点「上车」/)
  assert.deepEqual(actions,[])
  assert.equal(api.sz.requestCar,undefined)
  for(const text of ['车站','地铁 ¥6','打车 ¥6','带我去','目的地 50 m','步行带路']){
    const option=button(after,text)
    assert.ok(!option.disabled,text)
    option.onClick()
  }
  assert.deepEqual(actions.splice(0),['pause','ride','ride','ride','walk','walk','walk'])
  getState().money=0
  for(const text of ['地铁 ¥6','打车 ¥6'])assert.ok(button(render(),text).disabled)
  getState().money=200
  advance(62001)
  const unlocked=render()
  assert.ok(!button(unlocked,'车站').disabled)
  assert.deepEqual(actions,[])
  button(unlocked,'车站').onClick()
  assert.deepEqual(actions,['pause','ride'])
  button(unlocked,'呼叫常用车').onClick()
  callPorsche()
  assert.equal(api.sz.requestCar,'owned')
  assert.deepEqual(actions,['pause','ride','pause','set'])
})

test('暂停驾驶后步行能创建和取消路线，开车时仍须先下车',()=>{
  const {api,lock,getState,actions}=fixture()
  lock()
  const s=getState()
  s.route=null
  s.pin={...s.pin,kind:'pin'}
  const {navigate,stopWalking}=component('../life/navigation.js','navigate,stopWalking',{
    ...api,...pickup,autopilot:{active:false},routeAround:()=>[s.pin.pos],set:change=>Object.assign(s,change),
  })
  navigate()
  assert.equal(s.route.target,s.pin)
  assert.deepEqual(s.route.path,[s.pin.pos])
  stopWalking()
  assert.equal(s.route,null)
  api.drive.mode='drive'
  navigate()
  assert.equal(s.route,null)
  assert.deepEqual(actions,['toast'])
})

test('暂停驾驶仍可从出行页前往天台，现场工作和车内仍不可跳转',()=>{
  const {api,lock,getState,actions}=fixture()
  lock()
  const {garage}=component('../hud/Travel.jsx','garage',{
    ...api,saveNow:()=>actions.push('save'),gameLink:(map,{view})=>[map,view],
    changeScene:link=>actions.push(link),
  })
  garage('walk')
  garage('stage')
  assert.deepEqual(actions.splice(0),['save',['garage','walk'],'save',['garage','stage']])
  getState().job=true
  garage('city')
  getState().job=false
  api.drive.mode='drive'
  garage('walk')
  assert.deepEqual(actions,['toast','toast'])
})

test('暂停驾驶倒计时和天台触屏方向键同时可用',()=>{
  const {api,lock,getState}=fixture()
  lock()
  getState().panel=null
  const controls={current:{walk:{keys:new Set()}}}
  const host=new EventTarget()
  const {TerracePad}=component('../../cars/Showroom.jsx','TerracePad',{
    ...api,location:{search:''},roofView:()=> 'walk',T:{MathUtils:{},Vector3:class {}},
    useTerraceCountdown:s=>api.useLimit(s)?.time,useMemo:make=>make(),
    createTerracePad:(c,read)=>createTerracePad(c,read,host),
  })
  const pad=TerracePad({controls,seated:false})
  assert.match(label(pad),/01:02/)
  const keys={W:'前进',A:'向左',S:'后退',D:'向右'}
  const arrows=nodes(pad).filter(n=>n.type==='button')
  assert.equal(arrows.length,4)
  for(const [key,dir] of Object.entries(keys)){
    const arrow=arrows.find(n=>n.props['aria-label']===dir)
    assert.ok(arrow,dir)
    arrow.props.onPointerDown({pointerId:1,currentTarget:{setPointerCapture(){}}})
    assert.deepEqual([...controls.current.walk.keys],['Key'+key])
    host.dispatchEvent(Object.assign(new Event('lostpointercapture'),{pointerId:1}))
    assert.equal(controls.current.walk.keys.size,0)
  }
  const seat=TerracePad({controls,seated:true})
  assert.match(label(seat),/01:02/)
  assert.equal(nodes(seat).filter(n=>n.type==='button').length,0)
})

test('暂停驾驶时 H 不能叫车，N 和任务抽屉能启停带路，车内可下车',()=>{
  const {api,actions,lock,getState}=fixture()
  getState().panel=null
  let key
  const {LifeHud}=component('../life/LifeHud.jsx','LifeHud',{...api,useEffect:fn=>fn(),
    location:{href:'https://example.invalid/'},URL,window:{addEventListener:(_,fn)=>{key=fn}}})
  LifeHud({})
  const {StreetDock}=component('../hud/StreetDock.jsx','StreetDock',api)
  const render=()=>StreetDock({s:getState(),menu:{drawer:'task'}})
  const old=render()
  lock()
  key({code:'KeyN'})
  key({code:'KeyH'})
  button(old,'停止带路').onClick()
  assert.equal(api.sz.requestCar,undefined)
  assert.ok(!button(render(),'停止带路').disabled)
  getState().route=null
  key({code:'KeyN'})
  button(render(),'步行带路').onClick()
  assert.deepEqual(actions,['stop','stop','walk','walk'])
  api.drive.mode='drive'
  assert.match(label(render()),/按 F 下车/)
  assert.doesNotMatch(label(render()),/靠边停车/)
})

test('倒计时使用真实截止时间，回到前台及时恢复并清理定时器',()=>{
  const {api,lock,getState,advance}=fixture()
  let timer,listener,cleanup
  const {useLimit,InlineLimit}=component('./InlineLimit.jsx','useLimit,InlineLimit',{...api,
    useEffect:fn=>{cleanup=fn()},setTimeout:(fn,ms)=>timer={fn,ms},clearTimeout:()=>{timer=null},
    document:{addEventListener:(_,fn)=>{listener=fn},removeEventListener:()=>{listener=null}}})
  lock()
  const limit=useLimit(getState())
  assert.match(label(InlineLimit({limit})),/撞到行人 · 暂停驾驶\s+01:02/)
  assert.equal(timer.ms,1)
  advance(62000)
  timer.fn()
  assert.equal(api.useLimit(getState()).time,'00:01')
  advance(62001)
  listener()
  assert.equal(api.useLimit(getState()),null)
  assert.equal(timer,null)
  cleanup()
  assert.equal(listener,null)
})

test('工坊锁中拒绝旧试驾请求，混合作品单独授权非车辆内容不找车位',()=>{
  const {api,lock,actions,getState}=fixture()
  let session
  const demo=examples.find(m=>m.vehicles.length&&m.objects.length)
  const {Editor}=component('../../mods/Workshop.jsx','Editor',{...api,examples:[demo],prepareTrial,
    browserStorage:()=>null,readLibrary:()=>({items:[]}),installedCopy:()=>false,exampleLicense:()=>null,
    WorkPlan:'plan',parkingNear:()=>assert.fail('不应寻找车位'),preview:t=>{session=t}})
  const before=Editor({state:getState()})
  lock()
  button(before,'允许并试玩').onClick()
  assert.equal(session,undefined)
  assert.deepEqual(actions,[])
  const after=Editor({state:getState()})
  assert.ok(button(after,'允许并试玩').disabled)
  button(after,'仅试玩非车辆内容').onClick()
  assert.equal(session.vehicle,undefined)
  assert.equal(session.mod,demo)
  assert.ok(demo.vehicles.length)
})

test('工坊纯场景仍可预览，纯车辆只在到期后重新点击才试驾',()=>{
  const {api,lock,getState,advance}=fixture()
  const scene=examples.find(m=>!m.vehicles.length)
  const cars={...examples[0],permissions:['vehicles'],objects:[],missions:[]}
  const sessions=[]
  const render=work=>{
    const {Editor}=component('../../mods/Workshop.jsx','Editor',{...api,examples:[work],prepareTrial,
      browserStorage:()=>null,readLibrary:()=>({items:[]}),installedCopy:()=>false,exampleLicense:()=>null,
      WorkPlan:'plan',parkingNear:()=>[1,1],preview:t=>sessions.push(t)})
    return Editor({state:getState()})
  }
  lock()
  const view=button(render(scene),'允许并试玩')
  assert.ok(!view.disabled)
  view.onClick()
  assert.equal(sessions[0].mod.id,scene.id)
  const trial=button(render(cars),'允许并试玩')
  assert.ok(trial.disabled)
  trial.onClick()
  advance(62001)
  const renewed=button(render(cars),'允许并试玩')
  assert.ok(!renewed.disabled)
  assert.equal(sessions.length,1)
  renewed.onClick()
  assert.ok(sessions[1].vehicle)
})

function hudFixture(){
  const f=fixture()
  const state=f.getState()
  state.panel=null
  f.api.drive.mode='drive'
  let touch=false,timer=null,cleanup
  const hud=component('./OrderHud.jsx','OrderHud,SuspensionCard,ExitHint',{
    ...f.api,strictHours,scheduleDecay:()=>{},onDrive:()=>{},subscribeTouchMode:()=>{},
    useSyncExternalStore:(_,read)=>read(),wantsTouch:()=>touch,
    useEffect:fn=>{cleanup=fn()},
    setTimeout:(fn,ms)=>timer={fn,ms},clearTimeout:()=>{timer=null},
  })
  function offense(kind){
    const result=assessOffense(state,kind,{},f.api.Date.now())
    if(result.law)state.law=result.law
  }
  function notice(){
    return nodes(hud.OrderHud()).find(n=>n.type===hud.SuspensionCard)
  }
  return {...f,...hud,offense,notice,touch:()=>{touch=true},timer:()=>timer,cleanup:()=>cleanup?.()}
}

test('仅实际停驾触发卡片，普通提醒不重开，下一次停驾更换卡片',()=>{
  const f=hudFixture()
  for(const kind of ['tree','sidewalk','pedestrian','pedestrian']){
    f.offense(kind)
    assert.equal(f.notice(),undefined)
  }
  f.offense('pedestrian')
  const first=f.notice().props
  assert.equal(first.key,301000)
  assert.match(label(f.OrderHud()),/停驾05:00/)
  const card=f.SuspensionCard(first)
  assert.match(label(card),/暂停驾驶撞到行人05:00可下车步行，地图和手机正常使用/)
  assert.equal(f.timer().ms,5000)
  f.advance(2001)
  f.offense('tree')
  assert.equal(f.notice().props.key,first.key)
  assert.equal(f.notice().props.limit.time,'04:59')
  f.getState().panel='map'
  assert.equal(f.OrderHud().props.hidden,true)
  f.getState().panel=null
  f.advance(6000)
  assert.equal(f.SuspensionCard(f.notice().props),null)
  assert.match(label(f.OrderHud()),/停驾04:55/)
  f.advance(301000)
  assert.equal(f.OrderHud(),null)
  f.offense('pedestrian')
  const next=f.notice().props
  assert.notEqual(next.key,first.key)
  assert.match(label(f.SuspensionCard(next)),/15:00/)
})

test('车内按设备提示，下车后撤掉提示，关闭只更新本地显示',()=>{
  const f=hudFixture()
  f.offense('pedestrian')
  f.offense('flee')
  const card=f.SuspensionCard(f.notice().props)
  assert.match(label(card),/撞人后逃逸/)
  assert.equal(label(f.ExitHint()),'按 F 下车')
  f.touch()
  assert.equal(label(f.ExitHint()),'点「下车」')
  f.api.drive.mode='walk'
  assert.equal(f.ExitHint(),null)
  const buttons=nodes(card).filter(n=>n.type==='button')
  assert.equal(buttons.length,1)
  const close=buttons[0].props
  assert.equal(close['aria-label'],'关闭停驾提示')
  let prevented=false
  close.onPointerDown({preventDefault:()=>{prevented=true},stopPropagation(){}})
  assert.ok(prevented)
  close.onClick({stopPropagation(){}})
  assert.deepEqual(f.actions,['update'])
  f.cleanup()
  assert.equal(f.timer(),null)
  assert.match(label(f.OrderHud()),/停驾05:00/)
})

test('从存档恢复仅显示未过期的提示，后台超过五秒不重播',()=>{
  const f=hudFixture()
  for(let i=0;i<3;i++)f.offense('pedestrian')
  f.advance(4750)
  assert.equal(f.SuspensionCard(f.notice().props).props.style.animationDelay,'-3750ms')
  assert.equal(f.timer().ms,1250)
  f.timer().fn()
  assert.deepEqual(f.actions,['update'])
  f.advance(27500)
  assert.equal(f.SuspensionCard(f.notice().props),null)
  assert.match(label(f.OrderHud()),/停驾04:34/)
})
