import test from 'node:test'
import assert from 'node:assert/strict'
import {createWhispers} from './whispers.js'

const frame={scene:'street',x:5,y:.075,z:2,yaw:0,pitch:0,look:0,height:180,
  pose:1,car:0,gesture:0,left:0,right:0}

function setup(){
  let time=0
  const h={pings:[],moves:[],packets:[],talks:0,stops:0,closes:0}
  const w=h.w=createWhispers({now:()=>time,
    patch:change=>{h.view=change.voice},
    ping:value=>h.pings.push(value),move:value=>h.moves.push(value)})
  h.stream=()=>({
    send(packet){
      if(h.backpressure)return false
      h.packets.push(packet)
      return true
    },
    async startTalk(){h.talks++;return h.permission?.promise??true},
    stopTalk(){h.stops++;w.event({op:'microphone',active:false,pending:false,reason:'released'})},
    setMuted(muted){w.event({op:'speaker',muted,blocked:false})},
    async resumeAudio(){w.event({op:'speaker',muted:false,blocked:false});return true},
    close(){h.closes++},
  })
  h.open=()=>w.event({op:'open'})
  h.tick=ms=>{time+=ms;w.expire()}
  h.receive=value=>w.event({op:'data',value})
  h.chat=value=>h.receive({op:'chat',value})
  w.bind(h.stream())
  return h
}

test('只接受本机接收端的音量事件，私聊伪包、对方静音、阻止播放和换人均不可让音乐让位',()=>{
  const h=setup(),w=h.w
  const activity=()=>w.event({op:'receiving',active:true})
  activity()
  assert.equal(h.view.receiving,false)
  h.open()
  h.receive({op:'receiving',value:true})
  assert.equal(h.view.receiving,false)
  activity()
  assert.equal(h.view.receiving,true)
  assert.equal(h.view.active,false)
  w.mute()
  activity()
  assert.equal(h.view.receiving,false)
  w.mute()
  w.event({op:'speaker',muted:false,blocked:true})
  activity()
  assert.equal(h.view.receiving,false)
  w.event({op:'speaker',muted:false,blocked:false})
  activity()
  assert.equal(h.view.receiving,true)
  w.bind(h.stream())
  assert.equal(h.view.receiving,false)
  assert.deepEqual(h.packets,[])
  assert.equal(h.talks,0)
})

test('通道未开、已挂断或积压时不补发，不提前开麦，不显示未送达文字',async()=>{
  const h=setup(),w=h.w
  assert.equal(await w.press(),false)
  assert.equal(w.say('尚未连接'),false)
  h.chat('迟到的旧包')
  assert.equal(h.view.log.length,0)
  assert.equal(h.talks,0)
  h.open()
  h.backpressure=true
  assert.equal(w.say('未送达'),false)
  assert.equal(h.view.log.length,0)
  h.backpressure=false
  assert.equal(w.say('  这条送达  '),true)
  assert.deepEqual(h.packets,[{op:'chat',value:'这条送达'}])
  w.bind(null)
  h.chat('离线')
  assert.equal(w.say('离线'),false)
  assert.equal(await w.press(),false)
  assert.equal(h.closes,1)
  assert.deepEqual(h.view.log,[])
  assert.equal(h.packets.length,1)
})

test('未读最多 45 秒，已读与自己发出的各 18 秒，看到气泡只能缩短截止时间',()=>{
  const h=setup(),w=h.w
  h.open()
  h.chat('稍后看')
  assert.equal(h.view.unread,1)
  h.tick(1500)
  w.say('我发的')
  assert.deepEqual(h.view.log.map(m=>[m.mine,m.read,m.until]),[[false,false,45000],[true,true,19500]])
  h.tick(17999)
  assert.equal(h.view.log.length,2)
  h.tick(1)
  assert.equal(h.view.log.length,1)
  w.seen([h.view.log[0].id])
  assert.equal(h.view.log[0].until,37500)
  assert.equal(h.view.unread,0)
  h.tick(100)
  h.chat('面板内收到')
  assert.equal(h.view.log[1].until,64600)
  w.seen([h.view.log[1].id])
  assert.equal(h.view.log[1].until,37600)
  h.chat('晚读不延长')
  assert.equal(h.view.unread,1)
  h.tick(18000)
  assert.deepEqual(h.view.log.map(r=>r.text),['晚读不延长'])
  h.tick(26999)
  w.seen([h.view.log[0].id])
  assert.equal(h.view.log[0].until,64600)
  h.tick(1)
  assert.deepEqual(h.view.log,[])
  h.chat('无人读')
  h.tick(45000)
  assert.equal(h.view.unread,0)
  assert.deepEqual(h.view.log,[])
})

test('只读到一行就只缩短那一行，未读到的仍保留原截止时间，不发送回执',()=>{
  const h=setup(),w=h.w
  h.open()
  h.chat('第一行')
  h.chat('第二行')
  const [first,second]=h.view.log
  h.tick(9000)
  for(const ids of [true,null,[],[String(first.id)],[-1],Array(13).fill(first.id)])w.seen(ids)
  assert.equal(h.view.unread,2)
  w.seen([second.id,second.id])
  assert.equal(h.view.unread,1)
  assert.deepEqual(h.view.log.map(r=>r.until),[45000,27000])
  h.tick(1000)
  w.seen([second.id])
  assert.equal(h.view.log[1].until,27000)
  h.tick(17000)
  assert.deepEqual(h.view.log,[first])
  h.tick(17999)
  assert.equal(h.view.unread,1)
  h.tick(1)
  assert.equal(h.view.unread,0)
  assert.deepEqual(h.view.log,[])
  assert.deepEqual(h.packets,[])
})

test('只收精确的双字段包，拒绝额外信息、控制字符和超长文本，按 Unicode 码点计数',()=>{
  const h=setup(),w=h.w
  h.open()
  for(const invalid of [null,undefined,4,{},[],false,'','  ','\0','x\ny','x\x7f','x\u009f',
    'a\u202eb','a\u2067b','\ufeffx','茶'.repeat(141),'🧋'.repeat(141)]){
    assert.equal(w.say(invalid),false)
    h.chat(invalid)
  }
  for(const invalid of [
    {op:'chat',text:'bad'},{op:'chat',value:'bad',name:2},{op:'audio',value:'bad'},
    {op:'state',value:{...frame,profile:4}},{op:'state',value:frame,extra:true},
    {op:'ping',value:16},{op:'ping',value:'0'},[],null,'chat',
  ])h.receive(invalid)
  assert.deepEqual(h.packets,[])
  assert.deepEqual(h.moves,[])
  assert.deepEqual(h.pings,[])
  assert.deepEqual(h.view.log,[])
  const text='🧋'.repeat(140)
  assert.equal(w.say(text),true)
  h.chat(text)
  assert.equal(h.view.log.length,2)
  assert.equal(h.view.unread,1)
})

test('输入与输出、动作和短语分别限频，队列只保留最近 12 条，过期时正确清未读',()=>{
  const h=setup(),w=h.w
  h.open()
  for(let i=0;i<24;i++){
    h.chat(String(i))
    w.say(String(i))
    h.receive({op:'ping',value:0})
    h.receive({op:'state',value:frame})
  }
  assert.equal(h.packets.length,4)
  assert.equal(h.view.unread,4)
  assert.equal(h.pings.length,3)
  assert.equal(h.moves.length,12)
  h.tick(1000)
  h.receive({op:'ping',value:15})
  h.receive({op:'state',value:frame})
  assert.equal(h.pings.length,4)
  assert.equal(h.moves.length,13)
  for(let i=0;i<14;i++){
    h.chat('新'+i)
    h.tick(1000)
  }
  assert.equal(h.view.log.length,12)
  assert.equal(h.view.log[0].text,'新2')
  assert.equal(h.view.unread,12)
  h.tick(45000)
  assert.deepEqual(h.view.log,[])
  assert.equal(h.view.unread,0)
})

test('换对象时释放旧通话，丢弃迟到的按住说话结果、旧的已读状态及授权错误',async()=>{
  const h=setup(),w=h.w
  h.open()
  h.chat('在屏幕上')
  const oldId=h.view.log[0].id
  w.seen([oldId])
  h.permission=Promise.withResolvers()
  const pressing=w.press()
  assert.equal(h.talks,1)
  w.event({op:'microphone',pending:true,active:false,reason:'requesting'})
  assert.equal(h.view.pending,true)
  assert.equal(h.view.micError,'')
  w.event({op:'microphone',pending:false,active:false,reason:'denied'})
  assert.equal(h.view.micError,'denied')
  w.bind(h.stream())
  h.open()
  h.permission.resolve(true)
  assert.equal(await pressing,false)
  assert.equal(h.closes,1)
  assert.deepEqual(h.view,w.fresh())
  h.chat('新朋友')
  w.seen([oldId])
  assert.equal(h.view.unread,1)
  assert.equal(h.view.log[0].until,45000)
})

test('在数据通道前收到播放受阻事件时保留恢复按钮，静音与停麦独立，主动遗忘清空消息',async()=>{
  const h=setup(),w=h.w
  w.event({op:'speaker',blocked:true,muted:false})
  assert.equal(h.view.blocked,true)
  assert.equal(await w.press(),false)
  h.open()
  assert.equal(h.view.blocked,true)
  assert.equal(await w.speak(),true)
  assert.equal(h.view.blocked,false)
  w.mute()
  assert.equal(h.view.muted,true)
  assert.equal(h.talks,0)
  assert.equal(await w.press(),true)
  w.event({op:'microphone',active:true,pending:false,reason:'talking'})
  assert.equal(h.view.active,true)
  assert.equal(h.view.micError,'')
  w.release()
  assert.equal(h.view.active,false)
  assert.equal(h.view.muted,true)
  w.mute()
  assert.equal(h.view.muted,false)
  h.chat('不用保存')
  w.forget()
  assert.equal(h.stops,2)
  assert.equal(h.view.unread,0)
  assert.deepEqual(h.view.log,[])
})
