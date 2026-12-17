import test from 'node:test'
import assert from 'node:assert/strict'
import {createLessons,observeActions} from './lessons.js'
import {movementControls} from './controls.js'

function store() {
  const db=new Map()
  return {getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)}
}
const walking={driving:false,boardable:true}
const driving={driving:true}

test('disabled lessons do not finish the rules or suppress arrivals',()=>{
  const tips=createLessons(store(),'off',true)
  assert.equal(tips.tick(0,driving).id,'rules')
  assert.equal(tips.tick(4900,{...driving,onboarding:false}),null)
  assert.equal(tips.tick(16000,{...driving,onboarding:false,broken:true}),null)
  assert.ok(!tips.has('rules'))
  assert.equal(tips.tick(16001,driving).id,'rules')
  assert.equal(tips.tick(21000,driving).id,'rules')
  assert.equal(tips.tick(21001,driving),null)
  assert.ok(tips.has('rules'))
  const off={onboarding:false,called:true}
  tips.arrive('试驾车已到')
  assert.equal(tips.tick(22000,{...off,hidden:true}),null)
  assert.equal(tips.tick(27000,{...off,toast:true}).id,'arrival')
  assert.equal(tips.tick(31999,off).id,'arrival')
  assert.equal(tips.tick(32000,off),null)
  assert.equal(tips.tick(40000,off),null)
  tips.arrive('试驾车已到')
  assert.equal(tips.tick(41000,{...off,driving:true}),null)
  assert.equal(tips.tick(42000,{...off,driving:true}),null)
})

test('street and map tips distinguish mouse buttons and switch to touch instructions',()=>{
  const tips=createLessons(store(),'mouse',false)
  tips.learn('move')
  assert.match(tips.tick(0,walking).text,/左键.*单击锁定鼠标.*Esc.*按住右键.*原地环视.*松开回正/)
  assert.match(tips.tick(100,{...walking,touch:true}).text,/拖动空白处.*「视角」/)
  assert.match(tips.tick(150,{...walking,touch:true,portrait:true}).text,/拖动上方空白处.*「视角」/)
  tips.learn('look')
  assert.equal(tips.tick(200,walking),null)
  assert.match(tips.tick(550,walking).text,/「交互」.*街坊.*「对话」/)
  assert.match(tips.tick(600,{...walking,touch:false}).text,/E 交互\/交谈/)
  tips.learn('interact')
  tips.learn('tasks')
  assert.equal(tips.tick(650,walking),null)
  assert.match(tips.tick(1000,walking).text,/M.*中键.*标记.*右键.*选项/)
  assert.match(tips.tick(1050,{...walking,touch:true}).text,/^点小地图打开大地图$/)
  tips.learn('map')
  assert.equal(tips.tick(1100,{}),null)
  assert.match(tips.tick(1450,{}).text,/菜单.*「试驾跑车」/)
  assert.match(tips.tick(1500,{touch:false}).text,/按 H.*中键.*轮盘.*松开确认/)
})

test('the current brake hint follows rotation and device without restarting',()=>{
  const tips=createLessons(null,'assist',true)
  tips.learn('rules')
  tips.learn('gas')
  const assist={...driving,assist:true,touch:true}
  assert.match(tips.tick(0,assist).text,/「刹车」.*点方向.*双拇指/)
  assert.match(tips.tick(1000,driving).text,/「刹车」.*停稳后可倒车/)
  assert.match(tips.tick(2000,{...assist,touch:false}).text,/按住 S/)
  assert.match(tips.tick(4000,assist).text,/点方向/)
  assert.equal(tips.tick(5000,assist),null)
})

test('首驾区分撞人计次和普通违规，转向文案跟随实际输入模式',()=>{
  const tips=createLessons(null,'first-drive',true)
  const rules=tips.tick(0,driving)
  assert.match(rules.text,/工作日.*8–19.*撞人全天计次.*逃逸计两次.*累计三次停驾/)
  assert.equal(tips.tick(5000,driving),null)
  const turn=(time,steer)=>tips.tick(time,{...driving,settings:{steer}}).text
  assert.match(turn(6200,'stick'),/左右推摇杆.*按住「油门」/)
  assert.match(turn(7000,'buttons'),/「左转」.*「右转」.*「油门」/)
  assert.match(turn(8100,'tilt'),/倾斜.*转向.*「油门」/)
  assert.match(tips.tick(8200,{...driving,touch:false}).text,/按住 W.*A \/ D 转向/)
  assert.equal(tips.tick(11200,driving),null)
})

test('单手辅助跳过油门，提示起步和刹停。小屏按短句换行最多两行',()=>{
  const tips=createLessons(null,'portrait',true)
  const assist={...driving,assist:true}
  const rules=tips.tick(0,assist)
  tips.tick(5000,assist)
  const brake=tips.tick(6200,assist)
  assert.equal(brake.id,'brake')
  assert.match(brake.text,/点方向起步.*按住转向.*「刹车」.*点方向继续/)
  assert.doesNotMatch(brake.text,/油门|手刹/)
  tips.tick(11200,assist)
  const exit=tips.tick(12400,assist)
  assert.match(exit.text,/点一次「下车」.*正在刹车.*再点会取消/)
  assert.match(tips.tick(12500,{...driving,touch:false}).text,/按一次 F.*正在刹车.*再按会取消/)
  // 320px portrait, 12px gutters and padding on both sides, 1px border.
  for(const {text} of [rules,brake,exit]){
    let lines=1,width=0
    for(const part of text.match(/[^，。]*[，。]|[^，。]+/g)){
      const size=[...part].length*13
      assert.ok(size<=270)
      if(width+size>270){lines++;width=0}
      width+=size
    }
    assert.ok(lines<=2,text)
  }
})

test('指南分清两种轮盘、两种上车和两种下车提示',()=>{
  const rows=new Map(movementControls.map(([key,...copy])=>[key,copy]))
  const [wheel,pose]=rows.get('中键 / Y')
  assert.match(wheel,/中键.*快捷.*松开确认.*步行按 Y.*动作轮盘/)
  assert.match(pose,/轻点「动作」.*长按.*滑铲.*歪头.*「返回」.*跳跃.*视角/)
  assert.match(rows.get('人物特写')[1],/停止带路.*松开摇杆.*站稳.*双指缩放/)
  assert.match(rows.get('试驾')[1],/菜单.*试驾跑车.*走近.*「上车」/)
  const [guest,invite]=rows.get('坐副驾')
  assert.match(guest,/发出后 15 秒内按 I 接受.*坐上后按 F/)
  assert.match(invite,/发出后 15 秒内.*邀请卡.*「上车」/)
  for(const line of rows.get('F 下车'))assert.match(line,/一次.*正在刹车.*等停稳.*取消/)
  for(const line of rows.get('车门受阻'))assert.match(line,/没有安全位置.*福田站.*车留原地/)
  for(const line of rows.get('检修'))assert.match(line,/受损 30 秒后免费修复，上下车不重计/)
  for(const line of rows.get('S'))assert.match(line,/刹车.*停稳后继续按住倒车/)
  for(const line of rows.get('B → 拍照'))assert.match(line,/取景.*快门.*保存到本机/)
})

test('phone photography, local friends and live company are discoverable before advanced moves',()=>{
  const rows=new Map(movementControls.map(([key,...copy])=>[key,copy]))
  assert.equal(rows.size,movementControls.length)
  for(const [key,desktop,touch] of movementControls){
    assert.ok(key&&desktop&&touch)
    assert.doesNotMatch(touch,/[A-Z]|中键|右键|左键|空格|方向键/)
  }
  assert.match(rows.get('B → 拍照')[1],/菜单.*手机.*拍照.*拖动/)
  assert.match(rows.get('P')[0],/拍照模式.*Esc/)
  assert.ok(rows.get('街坊合影').every(text=>text.includes('在这里合影')))
  assert.match(rows.get('Shift + K')[1],/手机.*联系朋友.*一起逛深圳/)
  assert.ok(rows.get('Enter').every(text=>/连线后.*同行.*私聊.*今晚想去哪/.test(text)))
  assert.match(rows.get('反引号 `')[0],/私聊.*按住 `.*一起听首歌/)
  assert.match(rows.get('反引号 `')[1],/私聊.*按住话筒.*一起听首歌/)
  assert.match(rows.get('随身物品')[1],/收起.*拿出.*切换/)
  assert.ok([...rows.keys()].indexOf('Shift + K')<[...rows.keys()].indexOf('C'))
})

test('advanced foot tips follow the basic sequence and learn from actual movement',()=>{
  const storage=store(),tips=createLessons(storage,'foot',false)
  const walk={...walking,x:0,z:0}
  for (const id of ['move','look','interact','tasks','map']) tips.learn(id)
  assert.equal(tips.tick(0,walk).id,'board')
  tips.learn('board')
  assert.equal(tips.tick(10,walk),null)
  assert.match(tips.tick(360,walk).text,/奔跑.*C.*滑铲/)
  observeActions(tips.learn,walk,{...walk,blocked:true,slide:true})
  assert.equal(tips.has('slide'),false)
  observeActions(tips.learn,walk,{...walk,slide:true})
  assert.equal(tips.tick(400,walk),null)
  assert.match(tips.tick(750,walk).text,/滑铲中.*空格.*滑铲跳/)
  assert.match(tips.tick(800,{...walk,touch:true}).text,/返回.*跳跃/)
  observeActions(tips.learn,walk,{...walk,slideJump:true})
  assert.equal(tips.tick(820,walk),null)
  assert.match(tips.tick(1170,walk).text,/左歪头.*右歪头/)
  assert.match(tips.tick(1180,{...walk,touch:false}).text,/Z.*左侧倾.*X.*右侧倾/)
  observeActions(tips.learn,walk,{...walk,lean:true})
  // All movement is learned. A skipped invitation has one free slot left.
  assert.equal(createLessons(storage,'foot',false).tick(0,walk).id,'invite')
  assert.equal(createLessons(storage,'foot',false).tick(0,walk),null)
  assert.deepEqual(movementControls.slice(0,2).map(row=>row[0]),['WASD','Shift / 空格'])
  assert.deepEqual(movementControls.slice(-3).map(row=>row[0]),['C','C → 空格','Z / X'])
})

test('5 seconds per tip, skip ignored tips this session only, no forced steps',()=>{
  const s=store(), tips=createLessons(s,'one',true)
  assert.equal(tips.tick(0,walking).id,'move')
  assert.equal(tips.tick(4999,walking).id,'move')
  assert.equal(tips.tick(5000,walking),null)
  assert.equal(tips.tick(6199,walking),null)
  assert.equal(tips.tick(6200,walking).id,'look')
  assert.equal(createLessons(s,'one',true).tick(0,walking).id,'move')
  tips.learn('look')
  assert.equal(tips.tick(6400,walking),null)
  assert.equal(tips.tick(6750,walking).id,'interact')
})

test('learn out of order, profile isolation, corrupted and unavailable storage',()=>{
  const s=store(), a=createLessons(s,'a',false)
  for (const id of ['map','move','tasks','interact','look']) a.learn(id)
  assert.match(createLessons(s,'a',false).tick(0,walking).text,/按 F/)
  assert.match(createLessons(s,'a',true).tick(0,walking).text,/点「上车」/)
  assert.match(createLessons(s,'a',false).tick(0,{}).text,/按 H/)
  assert.equal(createLessons(s,'b',false).tick(0,walking).id,'move')
  s.setItem('a','{')
  assert.equal(createLessons(s,'a',false).has('look'),false)
  const offline=createLessons(null,'a',true)
  offline.learn('move')
  assert.equal(offline.tick(0,walking).id,'look')
})

test('timer pauses for toast and menu, immediate arrival preempts, boarding removes it',()=>{
  const tips=createLessons(store(),'test',true)
  tips.tick(0,walking)
  tips.tick(2000,walking)
  assert.equal(tips.tick(2100,{toast:true}),null)
  assert.equal(tips.tick(7200,{hidden:true}),null)
  assert.equal(tips.tick(9000,walking).id,'move')
  assert.equal(tips.tick(11999,walking).id,'move')
  assert.equal(tips.tick(12000,walking),null)
  tips.arrive('已到')
  assert.deepEqual(tips.tick(12001,{called:true,toast:true}),{id:'arrival',text:'已到'})
  assert.equal(tips.tick(12002,driving).id,'rules')
  assert.equal(tips.tick(17001,driving).id,'rules')
  assert.equal(tips.tick(17002,driving),null)
  assert.ok(tips.has('rules'))
  assert.equal(tips.tick(18202,driving).id,'gas')
  tips.learn('gas')
  tips.tick(18300,driving)
  assert.equal(tips.tick(18650,driving).id,'brake')
  assert.equal(tips.tick(18700,{...driving,broken:true}),null)
  assert.equal(tips.tick(19050,{...driving,broken:true}).id,'exit')
})

test('a successful action is required even while lessons are out of order',()=>{
  const learned=new Set()
  const check=(prev,now)=>observeActions(id=>learned.add(id),prev,now)
  const walk={x:0,z:0,yaw:0,pitch:0,panel:null}
  check(walk,{...walk,x:.2,yaw:1,interacting:true})
  check(walk,{...walk,x:12,moving:true})
  check(walk,{...walk,panel:'step'})
  check(driving,walk)
  assert.equal(learned.size,0)
  check(walk,{...walk,x:.1,moving:true})
  check(walk,{...walk,pitch:.03,dragging:true})
  check(walk,{...walk,panel:'shop',near:'shop'})
  check(walk,{...walk,panel:'map'})
  check(walk,{...walk,taskOpen:true})
  check(walk,{...driving,assist:true,gas:true})
  assert.ok(!learned.has('gas'))
  check(driving,{...driving,gas:true,brake:true})
  check(driving,{...walk,exiting:true})
  assert.deepEqual([...learned],['move','look','interact','map','tasks','board','gas','brake','exit'])
})

test('device switch updates the active instruction without restarting its timer',()=>{
  const tips=createLessons(store(),'switch',false)
  assert.match(tips.tick(0,walking).text,/WASD/)
  assert.match(tips.tick(3200,{...walking,touch:true}).text,/摇杆/)
  assert.equal(tips.tick(5000,walking),null)
})

test('a ten-minute idle session never learns a skill or repeats a timed-out tip',()=>{
  const tips=createLessons(store(),'idle',true), ids=[]
  let previous
  for (let t=0;t<=600000;t+=250) {
    const tip=tips.tick(t,{driving:false})
    if (tip && tip!==previous) ids.push(tip.id)
    previous=tip
  }
  assert.deepEqual(ids,['move','look','interact','tasks','map','call'])
  assert.ok(ids.every(id=>!tips.has(id)))
  assert.equal(tips.tick(600100,walking).id,'board')
})
