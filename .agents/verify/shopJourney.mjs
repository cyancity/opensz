import assert from 'node:assert/strict'

// Both entry points drive the same controls. Each shop seeds only the QA
// profile before navigation, so it runs separately from the chained tour.
export const shopSuites = ['all','tea','burger','poor']
export async function shopJourney({page,url,mobile,suite='all',check,photo}) {
  assert.ok(shopSuites.includes(suite))
  const touch=mobile!=='desktop'
  async function step(id,action) {
    if(!check)return action()
    await check('before-shops-'+id)
    try{return await action()}
    finally{await check('after-shops-'+id)}
  }
  const open=new URL(url)
  open.searchParams.delete('npc')
  const key='opensz-save-v1:qa-cloud'
  const el=s=>page.locator(s)
  const button=name=>page.getByRole('button',{name,exact:true})
  const press=async target=>touch?target.tap():target.click()
  const keypress=(key,label)=>touch?press(button(label)):page.keyboard.press(key)
  const save=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key)
  const snap=async(name,delay=0)=>{
    if(!photo)return
    if(delay)await page.waitForTimeout(delay)
    await photo(name)
  }
  page.setDefaultTimeout(25000)
  async function clearOfControls(){
    const hits=await page.evaluate(()=>{
      const rect=document.querySelector('.hand-actions').getBoundingClientRect()
      const controls=document.querySelectorAll('.sz-touch-stick,.sz-touch-actions button,.szhud-hint')
      return Array.from(controls).filter(el=>{
        const r=el.getBoundingClientRect()
        return r.width>0&&Math.min(rect.right,r.right)>Math.max(rect.left,r.left)&&
          Math.min(rect.bottom,r.bottom)>Math.max(rect.top,r.top)
      }).map(el=>el.getAttribute('aria-label')||el.className)
    })
    assert.deepEqual(hits,[],'item actions must not collide with movement, camera or hints')
  }

  async function enter(name,pos,viewYaw,money=200){
    const v=new URL(open)
    v.hash=name
    await page.addInitScript(({key,name,state})=>{
      if(location.hash==='#'+name)localStorage.setItem(key,JSON.stringify(state))
    },{key,name,state:{spawnV:3,pos,viewYaw,minute:635,day:2,money,hp:68}})
    await page.goto(v.href,{waitUntil:'domcontentloaded',timeout:60000})
    await button('游戏菜单').waitFor({timeout:60000})
    await el('.sz-entry').waitFor({state:'hidden',timeout:60000})
    await el('.szhud-hint').first().waitFor({state:'attached'})
    if(touch){
      const trigger=el('[data-key=KeyE][data-accent]')
      await trigger.waitFor()
      assert.match(await trigger.innerText(),name==='mcd'?/麦当劳/:/奈雪/)
    }
    await snap(name,600)
    console.log(name, (await el('.szhud-hint').first().innerText()).slice(0,40))
  }
  const home=el('.hand-phone[open][data-page=start]')
  const friends=el('.hand-phone[open][data-page=friends]')
  const sheet=el('dialog.meet-sheet[open]')
  async function phone(){
    if(touch){
      await press(button('游戏菜单'))
      await press(el('[data-tool=phone]'))
    }else await page.keyboard.press('b')
    await home.waitFor()
  }
  async function openFriends(){
    await press(home.getByRole('button',{name:'联系朋友',exact:true}))
    await friends.waitFor()
  }
  async function purchase(expected,id,cost){
    await el('.hand-shop[open]').waitFor()
    assert.match(await el('#shop-name').innerText(),expected)
    await snap(id+'-menu',310)
    const balance=(await save()).money
    await press(el('.hand-row button').first())
    await el('.hand-receipt').waitFor()
    await snap(id+'-payment',310)
    await el('.hand-actions[data-using=""]').waitFor()
    assert.equal((await save()).money,balance-cost)
    await clearOfControls()
    await snap(id+'-holding',70)
    const order=await save()
    assert.equal(order.ledger[0].amount,-cost)
    return order
  }
  async function use(action,delay,id){
    const bar=el('.hand-actions')
    const trigger=el('[data-action='+action+']')
    await press(trigger)
    await el('.hand-actions[data-using='+action+']').waitFor()
    await snap(id+'-'+action,delay)
    await bar.and(el('[data-using=""]')).waitFor()
  }
  async function tea(){
    await step('tea-entry',()=>enter('tea',[110.0461,-131.068],2.3818299))
    await step('tea-phone',async()=>{
      await phone()
      await snap('phone',640)
      await press(home.getByRole('button',{name:/奈雪.*选购$/}))
    })
    const order=await step('tea-order',()=>purchase(/奈雪/,'tea',18))
    await step('tea-shake',()=>use('shake',430,'tea'))
    await step('tea-sip',()=>use('sip',870,'tea'))
    await step('tea-view',async()=>{
      await keypress('v','视角')
      await snap('tea-first',650)
      await clearOfControls()
    })
    await step('first-sip',()=>use('sip',810,'first'))
    await step('first-shake',()=>use('shake',375,'first'))
    await step('tea-stow',async()=>{
      await press(el('[data-action=stow]'))
      await el('[data-action=take]').waitFor()
      await press(el('[data-action=take]'))
      await el('.hand-actions[data-using=""]').waitFor()
    })
    await step('ledger',async()=>{
      await phone()
      await snap('phone-first',615)
      await press(el('.phone-money'))
      assert.equal(await el('.hand-phone[open][data-page=money] .phone-money b').innerText(),'¥182')
      await snap('ledger')
      await press(button('返回手机首页'))
    })
    await step('camera',async()=>{
      await press(button('拍照'))
      await el('.phone-frame').waitFor()
      await press(button('自拍'))
      await snap('selfie',440)
      await press(button('街景'))
      await snap('finder',360)
      await press(button('按下快门'))
      await el('.phone-shot').waitFor()
      const shot=await el('.phone-shot').evaluate(async img=>{
        await img.decode()
        const probe=document.createElement('canvas')
        probe.width=32;probe.height=18
        const ctx=probe.getContext('2d')
        ctx.drawImage(img,0,0,32,18)
        const data=ctx.getImageData(0,0,32,18).data
        const colors=new Set()
        for(let i=0;i<data.length;i+=4)colors.add(data[i]*65536+data[i+1]*256+data[i+2])
        return {width:img.naturalWidth,jpg:img.src.startsWith('data:image/jpeg'),colors:colors.size}
      })
      assert.ok(shot.colors>24,'photo is blank')
      assert.ok(shot.jpg&&shot.width>120)
      await snap('photo-preview',300)
    })
    await step('download',async()=>{
      await press(button('重拍'))
      await page.keyboard.press('ArrowUp')
      await press(button('按下快门'))
      await el('.phone-shot').waitFor()
      const download=page.waitForEvent('download')
      await press(el('.phone-save a'))
      assert.equal(await (await download).failure(),null)
      await press(button('返回手机首页'))
    })
    await step('together',async()=>{
      await openFriends()
      await snap('friends')
      await press(friends.getByRole('button',{name:/^一起逛深圳/}))
      // Inspect the default lobby without starting a connection.
      const lobby=el('dialog.meet-sheet[open][data-stage=idle] .meet-invite')
      await lobby.getByRole('button',{name:'生成双人邀请',exact:true}).waitFor()
      assert.equal(await lobby.getByRole('checkbox').isChecked(),false)
      assert.equal(await el('.hand-phone[open]').count(),0)
      assert.equal(await el('.szd').count(),0)
      await snap('together',300)
      await press(sheet.getByRole('button',{name:'收起同行面板',exact:true}))
      await sheet.waitFor({state:'hidden'})
    })
    await step('contacts',async()=>{
      // Closing the lobby returns to the street.
      await phone()
      await openFriends()
      await press(friends.getByRole('button',{name:/^联系街坊/}))
      const contact=el('.szd[data-list=true] .szd-results button[data-npc-friend]').first()
      await contact.waitFor()
      assert.equal(await sheet.count(),0)
      await snap('contacts',300)
      // Narrow layouts hide the offline notice until a chat is selected.
      await press(contact)
      const notice=el('.szd[data-list=false] .szd-notice')
      await notice.waitFor()
      assert.match(await notice.innerText(),/^离线对话/)
      assert.equal((await save()).money,182)
      assert.equal((await save()).hp,order.hp)
    })
  }
  async function burger(){
    await step('burger-entry',()=>enter('mcd',[-112,-80.9],-3.127184))
    const order=await step('burger-order',async()=>{
      await keypress('e','交互')
      return purchase(/麦当劳/,'mcd',22)
    })
    await step('burger-lift',()=>use('lift',440,'bag'))
    await step('burger-view',async()=>{
      await keypress('v','视角')
      await snap('bag-first',650)
      await clearOfControls()
    })
    await step('first-lift',async()=>{
      await use('lift',465,'first')
      assert.equal((await save()).money,178)
      assert.equal((await save()).hp,order.hp)
    })
  }
  async function poor(){
    await step('poor-entry',()=>enter('insufficient',[110.0461,-131.068],2.3818299,12))
    await step('insufficient',async()=>{
      await keypress('e','交互')
      await el('.hand-shop[open]').waitFor()
      assert.ok(await el('.hand-row button').first().isDisabled())
      await snap('not-enough',300)
      await press(button('关闭商店'))
      assert.equal((await save()).money,12)
      assert.equal(await el('.hand-actions').count(),0)
    })
  }
  for(const [name,test] of Object.entries({burger,tea,poor})){
    if(suite!=='all'&&suite!==name)continue
    await page.goto('about:blank')
    await test()
    console.log('pass',mobile,name)
  }
}
