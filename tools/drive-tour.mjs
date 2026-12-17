// Real W/S inputs against an isolated local QA save. No game state imports.
// PowerShell: $env:CITY_CHANNEL='chrome'; $env:CITY_PORT='5173'; node tools/drive-tour.mjs
// node tools/drive-tour.mjs --self-test  (no browser, server, network or writes)
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {setTimeout as sleep} from 'node:timers/promises'
import {fileURLToPath} from 'node:url'

const routes=[
  {spot:'eastbound',title:'投资大厦至福田站 · 深南大道东行',seed:1,dir:1,target:75,speed:11},
  {spot:'fuhua',title:'会展中心北广场 · 福华三路西行',seed:0,dir:-1,target:68,speed:8.6},
  {spot:'pingan',title:'平安金融中心商场 · 西行穿连廊',seed:0,dir:-1,target:95,speed:12.5},
]
const folder=new URL('../inbox/drive-tour/',import.meta.url)
const viewport={width:1440,height:810}
const tidy=e=>String(e?.message??e).split('\n')[0].replace(/[?#]\S*/g,'').slice(0,200)
const decimal=(_,n)=>typeof n==='number'&&Number.isFinite(n)?+n.toFixed(3):n
const report={
  viewport,units:'x 向东、z 向南，位置和里程为米，速度为米/秒，yaw 为弧度，车损为百分比。',
  limits:[
    'QA 沿既有车道选择空隙并测距，实际按 W 巡航、按 S 减速、松键滑停。不转向、不干预车流和交通灯。',
    '逐个动画帧检查 QA 暴露的静态车身穿模，无法排除帧间接触、车顶穿插或未建碰撞体的物件。',
    '车损、扣血或停滞可能来自动态交通。一次未通过不能直接判定为静态道路阻塞。',
    '截图仅在捕获时隐藏 HUD。保留游戏自动画质、视角、时间和实时车流，画面并非固定种子回放。',
  ],results:[],
}

// Runs on the page. Observe frames even while Playwright is taking a screenshot.
// The returned closure has no access to keyboard or vehicle setters.
function observe(){
  const first=window.__cityQA.read()
  const data={first,last:first,frames:0,travel:0,progress:0,peakSpeed:0,maxDrift:0,
    minHp:first.hp,maxWear:first.wear,penetration:null,notReady:0,invalid:null}
  const sn=Math.sin(first.yaw),cs=Math.cos(first.yaw)
  let frame
  function tick(){
    try{
      const p=window.__cityQA.read()
      data.frames++
      if(![p.x,p.z,p.yaw,p.speed,p.wear,p.hp].every(Number.isFinite)||
        typeof p.penetration!=='boolean')throw Error('QA 采样值异常')
      if(!p.driving)throw Error('途中离开驾驶模式')
      if(!p.ready)data.notReady++
      if(p.penetration && !data.penetration)data.penetration={frame:data.frames,x:p.x,z:p.z}
      data.peakSpeed=Math.max(data.peakSpeed,p.speed)
      data.minHp=Math.min(data.minHp,p.hp)
      data.maxWear=Math.max(data.maxWear,p.wear)
      data.travel+=Math.hypot(p.x-data.last.x,p.z-data.last.z)
      data.progress=(p.x-first.x)*sn+(p.z-first.z)*cs
      data.maxDrift=Math.max(data.maxDrift,Math.abs((p.x-first.x)*cs-(p.z-first.z)*sn))
      data.last=p
      frame=requestAnimationFrame(tick)
    }catch(e){data.invalid=e.message}
  }
  tick()
  return stop=>{
    if(stop)cancelAnimationFrame(frame)
    return {...data,gap:window.__cityQA.trafficClearance()}
  }
}

function issues(row){
  const {data,route,brake,shots}=row
  const bad=[]
  if(row.error)bad.push(row.error)
  if(row.errors?.length)bad.push('浏览器或网络异常')
  if(!data)return [...bad,'没有有效采样']
  if(data.invalid)bad.push(data.invalid)
  if(data.penetration || data.first.penetration)bad.push('车身进入静态结构层')
  if(data.notReady || !data.first.ready || data.frames<5)bad.push('采样期间街景未就绪')
  if(!data.first.driving || !data.last.driving)bad.push('未保持驾驶状态')
  if(Math.sin(data.first.yaw)*route.dir<.98)bad.push('QA 车头朝向不符')
  if(data.maxWear>data.first.wear || data.minHp<data.first.hp ||
      data.first.hp<100 || data.first.wear>0)bad.push('车损或扣血')
  if(data.progress<route.target || data.peakSpeed<4)bad.push('前进距离或速度不足')
  if(data.maxDrift>2.5)bad.push('偏离初始航向超过 2.5 米')
  if(!brake || brake.speed<1 || Math.abs(data.last.speed)>.2 || !row.stopped)
    bad.push('未完成可验证的制动停车')
  if(!shots.before || !shots.after)bad.push('缺少对照截图')
  if(route.spot==='pingan'){
    // Footprint near z = -208 m extends from x = -402 to -452.2 m.
    // Include the 2.2 m rear overhang before calling the passage clear.
    if(data.first.x<=-399 || !shots.under || !row.under || row.under.x> -402 || row.under.x< -452.2 ||
      data.last.x> -454.5 || Math.abs(data.last.z+208)>4)bad.push('未确认整车穿过连廊')
  }
  return bad
}

async function isolate(context,note,origin){
  await context.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url())
    if(url.origin!==origin || !['GET','HEAD'].includes(req.method())){
      note('已拦截非本地读取或写入请求')
      return route.abort()
    }
    if(url.pathname==='/community-announcements')return route.fulfill({json:{items:[]}})
    if(url.pathname==='/feedback/options')return route.fulfill({json:{publicIntake:false}})
    if(['/npc-library','/feedback'].includes(url.pathname)){
      note('已拦截非驾驶服务')
      return route.abort()
    }
    return route.continue()
  })
  // Isolate Vite HMR so another edit cannot reload the page mid-route.
  await context.routeWebSocket('**/*',socket=>{
    const url=new URL(socket.url())
    if(url.origin===origin.replace('http:','ws:') && url.pathname==='/')
      socket.send('{"type":"connected"}')
    else {note('已拦截其他 WebSocket');socket.close()}
  })
}

async function capture(page,row,key){
  const file=row.route.spot+'-'+key+'.jpg'
  const jpeg=await page.screenshot({
    type:'jpeg',quality:92,timeout:9000,
    style:'body :not(:has(canvas[data-engine])):not(canvas[data-engine]){visibility:hidden!important} canvas[data-engine]{visibility:visible!important}',
  })
  const {default:sharp}=await import('sharp')
  const pixels=await sharp(jpeg).resize(32,18).greyscale().raw().toBuffer()
  assert.ok(Math.max(...pixels)-Math.min(...pixels)>12,'截图空白 '+file)
  await writeFile(new URL(file,folder),jpeg)
  row.shots[key]=file
}

async function travel(page,row){
  const {route}=row
  const start=performance.now()
  let monitor,held='',changed=start,mark=0
  const elapsed=()=>Math.round(performance.now()-start)
  async function key(next=''){
    if(next===held)return
    if(held)await page.keyboard.up(held)
    held=next
    if(held)await page.keyboard.down(held)
    row.keys.push({ms:elapsed(),key:held||'release'})
  }
  async function sample(ms=85){
    if(ms)await sleep(ms)
    const q=row.data=await monitor.evaluate(read=>read())
    if(q.invalid)throw Error(q.invalid)
    if(q.penetration)throw Error('检测到穿模，停止输入')
    if(!Number.isFinite(q.gap?.front))throw Error('缺少实时车距')
    row.initialGap??=q.gap
    row.closest=Math.min(row.closest??Infinity,q.gap.front)
    if(q.progress>=mark+5 || !row.samples.length){
      mark=q.progress
      changed=performance.now()
      row.samples.push({ms:elapsed(),forward:q.progress,...q.last,gap:q.gap})
    }
    return q
  }

  // A hung renderer can also hang evaluate(). Closing its page bounds that
  // wait without allowing a stalled, still-driving tab to run in parallel.
  const timeout=setTimeout(()=>{
    row.error='页面或行驶超时'
    page.close().catch(()=>{})
  },70000)
  try{
    row.stage='place'
    const ok=await page.evaluate(p=>window.__cityQA.place(p),{kind:'car',spot:route.spot,seed:route.seed})
    assert.equal(ok,true,'QA 放车失败')
    await page.waitForFunction(()=>{
      const q=window.__cityQA.read(),c=document.querySelector('canvas[data-engine]')
      return q.ready && q.driving && q.fps>0 && c?.width && c.height && c.clientWidth && c.clientHeight
    },null,{timeout:18000})
    monitor=await page.evaluateHandle(observe)
    const {first}=await sample(0)
    assert.ok(first.driving && first.ready && !first.penetration,'起点未就绪或车身穿模')
    assert.ok(Math.sin(first.yaw)*route.dir>.98,'起点方向异常')
    row.stage='before'
    await sleep(700)
    await capture(page,row,'before')
    let q=await sample(0)
    changed=performance.now()
    row.stage='cruise'
    const target=route.spot==='pingan'?Math.max(route.target,first.x+455):route.target
    while(q.progress<target){
      if(performance.now()-changed>(q.gap.front<15?18500:6500))throw Error('前进不足 5 米，请区分排队和道路阻塞')
      if(q.maxDrift>2.5)throw Error('车辆已偏离直行路线')
      if(route.spot==='pingan' && !row.under && q.last.x<=-421){
        await key()
        row.under=q.last
        await capture(page,row,'under')
      }else if(q.gap.front<4+q.last.speed*.6+q.last.speed**2/18){
        await key(q.last.speed>3?'s':'')
      }else if(q.gap.front<7+q.last.speed*1.05)await key()
      else if(q.last.speed<route.speed-1.6)await key('w')
      else if(q.last.speed>=route.speed)await key()
      q=await sample()
    }

    // A full stop from cruising speed with S alone decelerates around 20 m/s².
    // Give following traffic time to react by coasting before the final brake.
    // S becomes reverse below 0.5 m/s. Release early, then verify rest twice.
    row.stage='brake'
    await key()
    row.coast=q.last
    if(q.gap.rear<25){
      while(q.last.speed>3.2 && q.gap.front>4+q.last.speed**2/5)q=await sample(60)
    }
    row.brake=q.last
    await key('s')
    do{q=await sample(32)}while(q.last.speed>2.5)
    await key()
    const stopAt=performance.now()
    let parked
    while(performance.now()-stopAt<6000){
      q=await sample(140)
      if(Math.abs(q.last.speed)>.2){parked=null;continue}
      if(parked && q.frames>parked.frames &&
        Math.hypot(q.last.x-parked.last.x,q.last.z-parked.last.z)<.07){
        row.stopped=true
        break
      }
      parked=q
    }
    row.stage='after'
    await capture(page,row,'after')
    row.stage='complete'
  }catch(e){
    row.error??=tidy(e)
    await key().catch(()=>{})
    if(!page.isClosed())await capture(page,row,'failure').catch(()=>{})
  }finally{
    await key().catch(()=>{})
    if(monitor){
      try{row.data=await monitor.evaluate(read=>read(true))}catch(e){row.error??=tidy(e)}
      await monitor.dispose().catch(()=>{})
    }
    clearTimeout(timeout)
    row.ms=elapsed()
  }
  row.issues=issues(row)
  row.ok=row.issues.length===0
}

function print(row){
  const q=row.data
  console.log(JSON.stringify({
    route:row.route.spot,ok:row.ok,stage:row.stage,
    first:q?.first,brake:row.brake,last:q?.last,forwardM:q?.progress,travelM:q?.travel,
    minHp:q?.minHp,maxWear:q?.maxWear,penetration:q?.penetration,
    issues:row.issues,errors:row.errors,shots:row.shots,
  },decimal))
}

async function run(){
  const port=process.env.CITY_PORT||'5173',channel=process.env.CITY_CHANNEL||undefined
  assert.ok(/^\d+$/.test(port) && +port>=1 && +port<=65535,'CITY_PORT 无效')
  assert.ok(!channel || ['chrome','chromium'].includes(channel),'CITY_CHANNEL 仅支持 chrome、chromium 或留空')
  const origin='http://127.0.0.1:'+Number(port)
  const url=origin+'/?map=sz&qa=1&profile=qa-drive&touch=0'
  Object.assign(report,{url,channel:channel||'bundled',started:new Date().toISOString(),errors:[]})
  const save=()=>writeFile(new URL('report.json',folder),JSON.stringify(report,decimal,2)+'\n')
  await mkdir(folder,{recursive:true})
  await save()
  let browser,current=report
  const note=msg=>{
    const what=tidy(msg)
    if(current.errors.length<10 && !current.errors.includes(what))current.errors.push(what)
  }
  const interrupt=()=>{
    report.interrupted=true
    browser?.close().catch(()=>{})
  }
  for(const s of ['SIGINT','SIGTERM'])process.once(s,interrupt)
  try{
    const {chromium}=await import('playwright')
    browser=await chromium.launch({channel,headless:true,args:['--disable-background-networking',
      channel?'--enable-gpu':'--enable-unsafe-swiftshader']})
    const context=await browser.newContext({viewport,deviceScaleFactor:1,serviceWorkers:'block',
      acceptDownloads:false,hasTouch:false,isMobile:false})
    await isolate(context,note,origin)
    let page
    for(const route of routes){
      if(report.interrupted)break
      const row=current={route,stage:'load',errors:[],shots:{},samples:[],keys:[]}
      report.results.push(row)
      try{
        if(!page || page.isClosed()){
          page=await context.newPage()
          page.on('pageerror',e=>note('JS '+tidy(e)))
          page.on('crash',()=>note('渲染进程退出'))
          page.on('console',m=>{if(m.type()==='error')note('console '+m.text())})
          page.on('response',r=>{if(r.status()>=400)note('HTTP '+r.status()+' '+new URL(r.url()).pathname)})
          await page.goto(url,{waitUntil:'domcontentloaded',timeout:35000})
          await page.waitForFunction(()=>window.__cityQA?.read().ready,null,{timeout:55000})
        }
        assert.equal(new URL(page.url()).searchParams.get('profile'),'qa-drive')
        await travel(page,row)
      }catch(e){
        row.error=tidy(e)
        row.ok=false
        row.issues=issues(row)
        await page?.close().catch(()=>{})
      }
      print(row)
      current=report
      await save()
    }
    await context.close()
  }catch(e){
    current=report
    note(e)
  }finally{
    await browser?.close().catch(()=>{})
    for(const s of ['SIGINT','SIGTERM'])process.off(s,interrupt)
    report.ok=!report.interrupted && !report.errors.length &&
      report.results.length===routes.length && report.results.every(row=>row.ok)
    await save()
    console.log(JSON.stringify({ok:report.ok,report:'inbox/drive-tour/report.json',errors:report.errors,limits:report.limits}))
    if(!report.ok)process.exitCode=1
  }
}

function selfTest(){
  for(const route of routes){
    const data={
      first:{x:-360,hp:100,wear:0,ready:true,driving:true,yaw:route.dir*Math.PI/2},
      last:{x:-460,z:-208,speed:0,driving:true},minHp:100,maxWear:0,frames:200,
      progress:100,peakSpeed:10,maxDrift:0,
    }
    const row={route,data,brake:{speed:10},stopped:true,under:{x:-421},shots:{before:'a',under:'b',after:'c'}}
    assert.deepEqual(issues(row),[])
    for(const patch of [{penetration:{frame:3}},{progress:-100},{minHp:96},{maxWear:3},
      {notReady:1},{maxDrift:6},{last:{...data.last,speed:-3}}])
      assert.ok(issues({...row,data:{...data,...patch}}).length)
    assert.ok(issues({...row,stopped:false}).length)
    if(route.spot==='pingan')assert.ok(issues({...row,data:{...data,last:{...data.last,x:-448}}}).length)
  }
  console.log('通过三条路线的结果判定自测，未启动浏览器。')
}

if(process.argv.includes('--self-test'))selfTest()
else await run()
