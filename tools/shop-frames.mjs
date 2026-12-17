// 先 npm run build 并 npm run preview，再运行 node tools/shop-frames.mjs [本机试玩地址]。
// 动态测试使用独立浏览器存档，采样期间不录屏、不截屏，避免额外像素读回干扰计时。
import {chromium} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const url=new URL(process.argv[2]||'http://127.0.0.1:4173/')
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname),'only run against a local build')
url.search='?map=sz&profile=bench-shop&perf=1&touch=0'
const browser=await chromium.launch({channel:process.env.CITY_CHANNEL||'chrome',headless:true,args:['--enable-gpu']})
const width=3840,height=2160
const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1})
const faults=[]
page.on('pageerror',e=>faults.push(e.message))
page.on('response',r=>{if(r.status()>=400)faults.push([r.status(),r.url()])})
const el=sel=>page.locator(sel)
const click=label=>page.getByRole('button',{name:label,exact:true}).click()
const press=key=>page.keyboard.press(key)
const wait=ms=>page.waitForTimeout(ms)
const results=[]
async function sample(name,act){
  await page.evaluate(()=>new Promise(resolve=>{
    const canvas=document.querySelector('canvas[data-engine]')
    let last
    const s=window.bench={ms:[],sizes:new Set(),active:true}
    function tick(t){
      if(!s.active)return
      s.sizes.add([canvas.width,canvas.height].join('x'))
      if(last!==undefined)s.ms.push(t-last)
      else resolve()
      last=t
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }))
  await act()
  const {ms,sizes,draws}=await page.evaluate(()=>{
    const s=window.bench
    s.active=false
    return {ms:s.ms,sizes:Array.from(s.sizes),draws:window.__szMetrics.draws}
  })
  assert.deepEqual(sizes,['3840x2160'])
  assert.ok(ms.length>10)
  const total=ms.reduce((a,b)=>a+b,0)
  const sorted=[...ms].sort((a,b)=>a-b)
  const fmt=n=>+n.toFixed(2)
  const q=t=>fmt(sorted[Math.floor((sorted.length-1)*t)])
  const stats={name,sizes,draws,n:ms.length,fps:fmt(1000*ms.length/total),p50:q(.5),p95:q(.95),p99:q(.99),max:q(1),over20:ms.filter(t=>t>20).length}
  console.log(JSON.stringify(stats))
  results.push({...stats,ms:ms.map(fmt)})
}
async function act(key,action){
  await press(key)
  await el('.hand-actions[data-using='+action+']').waitFor()
  await el('.hand-actions[data-using=""]').waitFor()
}
try{
  await page.addInitScript(()=>{
    localStorage.setItem('opensz-display-v1',JSON.stringify({preset:'3',distance:3,traffic:3,effects:3,shadows:3,aa:'auto',scale:1}))
    localStorage.setItem('opensz-save-v1:bench-shop',JSON.stringify({spawnV:3,pos:[110.0461,-131.068],viewYaw:2.3818299,minute:635,day:2,money:200,hp:68}))
  })
  await page.goto(url.href,{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__szMetrics?.draws>10)
  await el('.sz-entry').waitFor({state:'hidden'})
  await el('.szhud-hint').first().waitFor({state:'attached'})
  await wait(2300)
  await sample('buy',async()=>{
    await press('e')
    await el('.hand-shop[open]').waitFor()
    assert.match(await el('#shop-name').innerText(),/奈雪/)
    await wait(500)
    await el('.hand-row button').first().click()
    await el('.hand-receipt').waitFor()
    await el('.hand-actions[data-using=""]').waitFor()
    await wait(660)
  })
  await sample('third-person',async()=>{
    await page.keyboard.down('d')
    await act('r','sip')
    await page.keyboard.up('d')
    await page.keyboard.down('a')
    await act('t','shake')
    await page.keyboard.up('a')
    await wait(700)
  })
  await sample('first-person',async()=>{
    await press('v')
    await wait(600)
    await act('t','shake')
    await act('r','sip')
    await wait(660)
  })
  await sample('phone',async()=>{
    await press('b')
    await el('.hand-phone[open]').waitFor()
    await wait(450)
    await click('拍照')
    await el('.phone-frame').waitFor()
    await click('自拍')
    await wait(650)
    await click('街景')
    await press('ArrowUp')
    await wait(700)
  })
  await sample('shutter',async()=>{
    await click('按下快门')
    await el('.phone-shot').evaluate(img=>img.decode())
    await wait(1260)
  })
  assert.deepEqual(faults,[])
  const renderer=await page.evaluate(()=>{
    const gl=document.querySelector('canvas[data-engine]').getContext('webgl2')
    const ext=gl.getExtension('WEBGL_debug_renderer_info')
    return ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unknown'
  })
  mkdirSync('inbox/look',{recursive:true})
  writeFileSync('inbox/look/shop-frames.json',JSON.stringify({renderer,browser:browser.version(),results},null,2)+'\n')
} finally{
  await browser.close()
}
