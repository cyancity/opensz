// Standalone, serial UI regression against the local Vite dev server only.
// PowerShell: $env:CITY_CHANNEL='chrome'; $env:CITY_PORT='5173'; node tools/hud-smoke.mjs
// Optional CITY_HUD_ROUNDS=0 repeats until stopped, CITY_HUD_INTERVAL_MS=900000.
// No installation, user browser profile, credentials or actual submissions.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {setTimeout as sleep} from 'node:timers/promises'
import {chromium} from 'playwright'

function integer(name,fallback,min,max) {
  const raw = process.env[name] ?? String(fallback)
  const n = Number(raw)
  assert.ok(/^\d+$/.test(raw) && Number.isSafeInteger(n) && n >= min && n <= max,name + ' is out of range')
  return n
}
const origin = 'http://127.0.0.1:' + integer('CITY_PORT',5173,1,65535)
const channel = process.env.CITY_CHANNEL || undefined
assert.ok(!channel || channel === 'chrome','CITY_CHANNEL must be chrome or unset')
const rounds = integer('CITY_HUD_ROUNDS',1,0,100000)
const interval = integer('CITY_HUD_INTERVAL_MS',900000,60000,86400000)
const evidence = new URL('../inbox/hud-smoke/',import.meta.url)
const stop = new AbortController()
const output = data => console.log(JSON.stringify(data))
const clean = e => String(e?.message ?? e).replace(/\x1b\[[0-9;]*m/g,'').split('\n').slice(0,10).join(' ').replace(/[?#]\S*/g,'').slice(0,720)
const suites = [
  {touch:true,sizes:[[390,844],[844,390],[820,1180],[1180,820]]},
  {touch:false,sizes:[[1440,900]]},
]

async function isolate(context,violations) {
  await context.route('**/*',route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin !== origin || !['GET','HEAD'].includes(request.method())) {
      violations.push(url.origin === origin ? 'unexpected write' : 'external request')
      return route.abort()
    }
    if (url.pathname === '/community-announcements') return route.fulfill({json:{items:[]}})
    if (url.pathname === '/feedback/options') return route.fulfill({json:{publicIntake:false}})
    if (['/npc-library','/feedback'].includes(url.pathname)) {
      violations.push('unexpected service call')
      return route.abort()
    }
    return route.continue()
  })
  await context.routeWebSocket('**/*',socket => {
    // A source save by a developer must not reload a test in the middle of
    // an interaction. Acknowledge only Vite's local development socket.
    const url = new URL(socket.url())
    if (url.origin === origin.replace('http:','ws:') && url.pathname === '/') socket.send('{"type":"connected"}')
    else {violations.push('external socket'); socket.close()}
  })
}

async function run(browser,suite,round) {
  const {touch,sizes} = suite
  const context = await browser.newContext({
    hasTouch:touch,isMobile:touch,deviceScaleFactor:1,serviceWorkers:'block',acceptDownloads:false,
    viewport:{width:sizes[0][0],height:sizes[0][1]},
  })
  const errors = []
  await isolate(context,errors)
  const page = await context.newPage()
  page.setDefaultTimeout(5500)
  page.on('pageerror',e => errors.push(clean(e)))
  page.on('crash',() => errors.push('renderer crash'))
  const el = s => page.locator(s)
  const button = name => page.getByRole('button',{name,exact:true})
  const press = item => touch ? item.tap() : item.click()
  const click = name => press(button(name))
  const visible = s => el(s).waitFor({state:'visible'})
  const gone = s => el(s).waitFor({state:'hidden'})
  const esc = () => page.keyboard.press('Escape')
  const test = {round,touch,viewport:sizes[0],step:'load'}
  let progress
  const openMenu = async () => {await click('游戏菜单'); await visible('.city-drawer')}
  async function tool(key) {
    let item = el('.city-bar [data-tool="'+key+'"]')
    if (!await item.isVisible()) {
      await openMenu()
      item = el('.city-drawer [data-tool="'+key+'"]')
    }
    await press(item)
    await gone('.city-drawer')
  }

  async function street() {
    await visible('.city-square')
    await visible('button.szhud-minimap')
    if (touch) await visible('.sz-touch-stick')
    const check = await page.evaluate(touch => {
      const issue = []
      const visible = x => x.getClientRects().length && getComputedStyle(x).visibility !== 'hidden'
      const leftover = 'dialog[open],.szd-overlay,.life-mask,.szhud-overlay,.city-drawer,.life-track,.szhud-status,.mod-status,.szd-meet,.sfb-launch,.szscript-fab,#photo-btn'
      for (const node of document.querySelectorAll(leftover)) if (visible(node)) issue.push('leftover ' + node.className)
      const targets = ['.city-balance','.city-task-toggle','.city-square','button.szhud-minimap']
      if (touch) targets.push('.sz-touch-stick','[data-slot=view]','[data-slot=left]','[data-slot=right]')
      if (!!document.querySelector('.sz-touch') !== touch) issue.push('incorrect controls')
      for (const key of targets) {
        const node = document.querySelector(key)
        if (!node || !visible(node)) {issue.push('missing ' + key); continue}
        const r = node.getBoundingClientRect()
        if (r.x < -1 || r.y < -1 || r.right > innerWidth+1 || r.bottom > innerHeight+1) issue.push('clipped ' + key)
        if (touch && Math.min(r.width,r.height) < 43.95) issue.push('small ' + key)
        if (!node.contains(document.elementFromPoint(r.x + r.width/2,r.y + r.height/2))) issue.push('covered ' + key)
      }
      return issue
    },touch)
    assert.deepEqual(check,[])
    assert.deepEqual(errors,[])
  }

  async function dimensions(selector) {
    const bad = await el(selector).evaluateAll(nodes => nodes.filter(node => node.getClientRects().length)
      .filter(node => Math.min(node.offsetHeight,node.offsetWidth) < 44)
      .map(node => [node.getAttribute('aria-label') || node.textContent,node.offsetWidth,node.offsetHeight]))
    if (touch) assert.deepEqual(bad,[])
  }

  async function HUD(first) {
    test.step = 'street'
    await street()
    test.step = 'drawer'
    await openMenu()
    await dimensions('.city-grid button')
    assert.equal(await el('.city-tools [aria-expanded=true]').count(),1)
    await click('收起菜单')
    await gone('.city-drawer')
    if (first) {
      await openMenu(); await click('收起小地图与提示'); await gone('button.szhud-minimap')
      await openMenu(); await click('显示小地图与提示'); await visible('button.szhud-minimap')
    }
    test.step = 'status'
    await click('展开状态')
    await visible('.szhud-status')
    assert.equal(await el('.szhud-status .szhud-bar-row').count(),4)
    await click('收起状态')
    await gone('.szhud-status')
    test.step = 'job'
    if (first) {
      await click('展开任务'); await visible('.life-track .life-intro')
      await click('收起任务')
      await tool('jobs')
      const task = el('.life-job').filter({hasText:'福田站迎宾'})
      await press(task.getByRole('button',{name:'接受委托',exact:true}))
      if (await el('.life-panel').isVisible()) await esc()
      await gone('.life-mask')
    }
    await click('展开任务')
    const label = await el('.life-route .life-row small').innerText()
    assert.match(label,/福田站迎宾.*1\s*\/\s*\d+/)
    progress ??= label
    assert.equal(label,progress)
    await click('收起任务')
    await gone('.life-track')
  }

  // Check the actual painted blue player arrow, independent of game internals.
  async function mapScale() {
    return el('.city-atlas>canvas').evaluate(canvas => {
      const marker = canvas.getContext('2d').getImageData(Math.floor(canvas.width/2)-3,Math.floor(canvas.height/2)-3,7,7).data
      let blue = 0
      for (let i=0;i<marker.length;i+=4) {
        if (marker[i]<75 && marker[i+1]>=105 && marker[i+1]<165 && marker[i+2]>225) blue++
      }
      const ruler = document.querySelector('.atlas-title i')
      const meters = parseFloat(ruler.textContent) * (ruler.textContent.includes('km') ? 1000 : 1)
      return {blue,scale:parseFloat(ruler.style.width)/meters}
    })
  }
  async function map() {
    test.step = 'map-focus'
    await click('打开大地图')
    await visible('.city-atlas')
    await page.waitForFunction(() => document.querySelector('.atlas-title i')?.textContent)
    await dimensions('.atlas-tools button')
    const local = await mapScale()
    assert.ok(local.blue >= 4 && local.scale > .45,'not centered at city-block zoom')
    test.mapPixelsPerMeter = Number(local.scale.toFixed(3))
    await click('全城')
    assert.ok((await mapScale()).scale < local.scale * .85,'city zoom did not change')
    await click('回到我的位置')
    const back = await mapScale()
    assert.ok(back.blue >= 4 && Math.abs(back.scale-local.scale) < .05,'failed to recenter')
    test.step = 'map-marker'
    const canvas = el('.city-atlas>canvas')
    const box = await canvas.boundingBox()
    const position = {x:Math.round(box.width*.63),y:Math.round(box.height*.46)}
    if (touch) await canvas.tap({position})
    else await canvas.click({position,button:'right'})
    await visible('.atlas-menu')
    await press(page.getByRole('menuitem',{name:'取消'}))
    await canvas.click({position,button:'middle'})
    await visible('.atlas-pin')
    await gone('.atlas-menu')
    await click('关闭地图')
    await click('展开任务')
    assert.match(await el('.life-pending').innerText(),/委托已保留/)
    await click('收起任务')
    await click('打开大地图')
    await click('恢复任务导航')
    await gone('.atlas-pin')
    await visible('.atlas-job')
    await click('关闭地图')
    await click('展开任务')
    assert.equal(await el('.life-route .life-row small').innerText(),progress)
    await click('收起任务')
    await street()
  }

  async function dialogs() {
    test.step = 'report-preview'
    await tool('flag')
    await visible('.sfb-form')
    await page.waitForFunction(() => {
      const img = document.querySelector('.sfb-form img')
      return img?.complete && img.naturalWidth && img.src.startsWith('data:image/jpeg;base64,')
    },null,{timeout:10000})
    // A valid JPEG can still be a black frame from a discarded WebGL buffer.
    const shot = await el('.sfb-form img').evaluate(img => {
      const canvas = document.createElement('canvas')
      canvas.width = 24
      canvas.height = 16
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img,0,0,24,16)
      const bytes = ctx.getImageData(0,0,24,16).data
      let min = 255,max = 0
      for (let i=0;i<bytes.length;i+=4) {
        const light = (bytes[i]+bytes[i+1]+bytes[i+2])/3
        min = Math.min(min,light)
        max = Math.max(max,light)
      }
      return {width:img.naturalWidth,height:img.naturalHeight,range:max-min}
    })
    test.preview = [shot.width,shot.height]
    assert.ok(shot.range > 8 && Math.max(...test.preview) <= 1280,'empty or oversized feedback image')
    assert.equal(await el('.sfb-form input:checked').count(),0)
    assert.ok(await el('.sfb-submit').isDisabled())
    await click('移除截图')
    await gone('.sfb-form img')
    await click('关闭帮助')
    await street()
    test.step = 'npc-settings'
    await tool('chat')
    await visible('.szd-chat')
    await click('对话设置')
    await visible('.npc-provider[open]')
    assert.equal(await el('.npc-provider input:checked').count(),0)
    assert.ok(await el('.npc-provider .np-apply').isDisabled())
    await click('关闭设置')
    await visible('.szd-chat')
    await press(el('.szd-chat .szd-close'))
    await street()
    test.step = 'settings'
    await tool('display')
    await visible('.ds-panel[open]')
    await click('画面质量')
    await click('性能')
    await click('镜头手感')
    await click('街坊对话与隐私设置')
    await visible('.npc-provider[open]')
    await esc()
    await street()
    test.step = 'mod-preview'
    await tool('mod')
    await click('使用示例')
    await click('允许并试玩')
    await visible('.mod-status')
    await press(el('.mod-status'))
    await click('停用预览')
    await gone('.mod-status')
    await click('展开任务')
    assert.equal(await el('.life-route .life-row small').innerText(),progress)
    await click('收起任务')
    await street()
  }

  try {
    await page.goto(origin+'/?map=sz&profile=qa-ui&qa=1&npc=1&touch='+Number(touch),
      {waitUntil:'domcontentloaded',timeout:35000})
    await page.waitForFunction(() => window.__cityQA?.read().ready,null,{timeout:55000})
    if (!touch) {
      test.step = 'desktop-help'
      await page.keyboard.press('Tab')
      await visible('.sfb[open]')
      await esc()
    }
    for (const [i,[width,height]] of sizes.entries()) {
      test.viewport = [width,height]
      delete test.preview
      delete test.mapPixelsPerMeter
      test.step = 'rotate'
      if (i) {
        await openMenu()
        await page.setViewportSize({width,height})
        await page.waitForFunction(([w,h]) => innerWidth === w && innerHeight === h,[width,height])
        await visible('.city-drawer')
        await click('收起菜单')
      }
      await HUD(i === 0)
      await map()
      await dialogs()
      output({...test,ok:true,step:'complete'})
    }
  } catch(e) {
    if (stop.signal.aborted) return false
    const name = (touch ? 'touch-' : 'desktop-') + test.viewport.join('x')
    const result = {...test,ok:false,error:clean(e),errors:errors.slice(0,6)}
    await mkdir(evidence,{recursive:true})
    try {
      await page.screenshot({path:fileURLToPath(new URL(name+'.jpg',evidence)),type:'jpeg',quality:82,timeout:3500})
      result.screenshot = name+'.jpg'
    } catch {result.screenshot = null}
    await writeFile(new URL(name+'.json',evidence),JSON.stringify(result,null,2)+'\n')
    output(result)
    return false
  } finally {await context.close().catch(()=>{})}
  return true
}

let browser
for (const signal of ['SIGINT','SIGTERM']) process.once(signal,() => {
  stop.abort()
  browser?.close().catch(()=>{})
})
for (let round=1; !stop.signal.aborted && (!rounds || round<=rounds); round++) {
  try {
    browser = await chromium.launch({channel,headless:true,args:['--disable-background-networking',
      ...(channel ? ['--enable-gpu'] : ['--enable-unsafe-swiftshader'])]})
    for (const suite of suites) {
      if (stop.signal.aborted) break
      if (!await run(browser,suite,round)) process.exitCode=1
    }
  } finally {await browser?.close().catch(()=>{});browser=undefined}
  if (!rounds || round<rounds) await sleep(interval,undefined,{signal:stop.signal}).catch(()=>{})
}
