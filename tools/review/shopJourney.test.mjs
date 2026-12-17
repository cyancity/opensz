import test from 'node:test'
import assert from 'node:assert/strict'
import {shopJourney} from '../../.agents/verify/shopJourney.mjs'

// Exercise the shared driver without a browser, real storage or a connection.
async function runTea({touch=false,network=false,notice='离线对话 · 聊天和回忆仅在本机存档',amount=-18}={}){
  const home='.hand-phone[open][data-page=start]',friends='.hand-phone[open][data-page=friends]'
  const sheet='dialog.meet-sheet[open]',lobby=sheet+'[data-stage=idle] .meet-invite'
  const contact='.szd[data-list=true] .szd-results button[data-npc-friend]'
  const labels={
    [home]:['你在这里 奈雪的茶 选购','联系朋友','城市漫游','城市相册'],
    [friends]:['一起逛深圳 和真人朋友连线','联系街坊 游戏好友','分享地标'],
    [sheet]:['收起同行面板'],[lobby]:['生成双人邀请']
  }
  const actions=[],photos=[],checks=[]
  let paid=false,visible=false
  function target(id){
    return {
      first(){return this},and(){return this},
      getByRole(role,{name,exact}={}){
        if(role==='checkbox'){
          assert.equal(id,lobby)
          return {isChecked:async()=>network}
        }
        assert.equal(role,'button')
        const matches=labels[id].filter(s=>exact?s===name:name.test(s))
        assert.equal(matches.length,1)
        return target(matches[0])
      },
      async waitFor(options){
        if(id===sheet&&options?.state==='hidden')assert.equal(visible,false)
        if(id==='生成双人邀请')assert.ok(visible)
      },
      async count(){return Number(id===sheet&&visible)},
      async innerText(){
        if(id==='.hand-phone')return '钱包明细 余额 ¥182'
        if(id==='.hand-phone[open][data-page=money] .phone-money b')return '¥182'
        if(id==='.szd[data-list=false] .szd-notice')return notice
        return '奈雪的茶'
      },
      async evaluate(){return {jpg:true,width:640,colors:128}},
      async [touch?'tap':'click'](){
        assert.notEqual(id,'.hand-phone .phone-line','Shop, journal and album share this selector')
        actions.push(id)
        if(id==='.hand-row button')paid=true
        if(id.startsWith('一起逛深圳'))visible=true
        if(id==='收起同行面板')visible=false
      }
    }
  }
  const page={
    setDefaultTimeout(){},async waitForTimeout(){},async goto(){},async addInitScript(){},
    locator:target,getByRole:(_,opts)=>target(opts.name),
    keyboard:{press:async key=>actions.push(key)},
    async waitForEvent(){return {failure:async()=>null}},
    async evaluate(_,key){
      if(!key)return []
      return paid?{money:182,hp:73,ledger:[{amount}]}:{money:200,hp:68}
    }
  }
  await shopJourney({page,url:'http://localhost/?profile=qa-cloud',suite:'tea',
    mobile:touch?'portrait':'desktop',...(!touch&&{
      check:id=>checks.push(id),photo:id=>photos.push(id)
    })})
  assert.ok(actions.includes('你在这里 奈雪的茶 选购'))
  assert.deepEqual(actions.slice(actions.lastIndexOf('返回手机首页')+1),[
    '联系朋友','一起逛深圳 和真人朋友连线','收起同行面板',
    ...(touch?['游戏菜单','[data-tool=phone]']:['b']),
    '联系朋友','联系街坊 游戏好友',contact
  ])
  if(!touch){
    assert.deepEqual(photos.slice(-3),['friends','together','contacts'])
    assert.deepEqual(checks.slice(-4),['before-shops-together','after-shops-together',
      'before-shops-contacts','after-shops-contacts'])
  }
}

test('Tea opens the idle lobby, closes it and reopens the phone for offline contacts',async()=>{
  await runTea()
  await runTea({touch:true})
})

test('Tea rejects a wrong debit, enabled network option or online chat',async()=>{
  await assert.rejects(runTea({amount:-17}),{actual:-17,expected:-18})
  await assert.rejects(runTea({network:true}),{actual:true,expected:false})
  await assert.rejects(runTea({notice:'AI 对话'}),{actual:'AI 对话'})
})
