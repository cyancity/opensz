// 使用隔离 Chrome 配置、CSS 与 WebGL 屏幕同分辨率，不修改玩家存档。
// 运行前启动 npm run dev。用本地 playwright（或全局 CLI 所带 playwright）执行。
import {createRequire} from 'node:module'
import {mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs'
import {districtViews} from '../src/perf/districtViews.js'
import {fixedViews} from '../src/perf/fixedViews.js'
const {chromium}=createRequire(import.meta.url)('playwright')
const label=process.argv[2]||'trial'
if(!/^[a-z0-9_-]+$/i.test(label))throw Error('invalid label')
const count=Number(process.env.LOOK_N)||180
const width=Number(process.env.LOOK_WIDTH)||3840,height=Math.round(width*9/16)
const root=(process.env.LOOK_OUTPUT||'inbox/look')+'/'+label
mkdirSync(root,{recursive:true})
const url=process.env.LOOK_URL||'http://127.0.0.1:5173/'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu']})
const hud=process.env.LOOK_HUD==='1'
const report={hud,width,height,frames:count,renderer:'',browser:browser.version(),preset:'high',views:{}}
if(process.env.LOOK_ONLY&&existsSync(root+'/frame-times.json')){
  const last=JSON.parse(readFileSync(root+'/frame-times.json'))
  if(!!last.hud!==hud||last.frames!==count||last.width!==width||last.browser!==browser.version())throw Error('Mismatched partial run')
  report.views=last.views
}
const fmt=n=>Math.round(n*100)/100
try{
for(const [name,view] of Object.entries(process.env.LOOK_DISTRICT==='1'?districtViews:fixedViews)){
  if(process.env.LOOK_ONLY&&!process.env.LOOK_ONLY.split(',').includes(name))continue
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1})
  const page=await context.newPage()
  const errors=[]
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url().slice(-120))})
  page.on('pageerror',e=>errors.push(e.message.slice(0,320)))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,340))})
  await page.addInitScript(({pos,name})=>{
    localStorage.setItem('opensz-display-v1',JSON.stringify({preset:'3',distance:3,traffic:3,effects:3,shadows:3,aa:'auto',scale:1,curve:'linear'}))
    localStorage.setItem('opensz-save-v1:look',JSON.stringify({spawnV:3,pos:[pos[0],pos[2]],minute:640,money:200}))
  },{pos:view.pos,name})
  const roof=name==='roof'||name==='showroom'
  await page.goto(url+'?profile=look&perf=1&touch=0&lookshot='+name+(process.env.LOOK_ARGS||'')+'&map='+(roof?(name==='roof'?'garage&view=city':'garage&view=stage'):'sz'),{waitUntil:'domcontentloaded',timeout:35000})
  try{
    await page.waitForFunction(()=>window.__szMetrics?.draws>10,null,{timeout:19000})
  }catch(e){console.error(name,errors,(await page.locator('body').innerText()).slice(0,230));throw e}
  await page.locator('.sz-entry').waitFor({state:'hidden',timeout:19000})
  if(name==='showroom') {
    const stage=page.getByRole('button',{name:'车型展览',exact:true})
    if(await stage.getAttribute('aria-pressed')!=='true') await stage.click()
    await page.waitForFunction(()=>document.querySelector('[aria-label="车型展览"]')?.getAttribute('aria-pressed')==='true')
  }
  if(!hud)await page.addStyleTag({content:'body :not(:has(canvas[data-engine])):not(canvas[data-engine]){visibility:hidden!important} canvas[data-engine]{visibility:visible!important}'})
  await page.waitForTimeout(Number(process.env.LOOK_WARM)||2700)
  const sample=await page.evaluate(async count=>{
    const el=document.querySelector('canvas[data-engine]')
    const gl=el.getContext('webgl2'),ext=gl.getExtension('WEBGL_debug_renderer_info')
    const renderer=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'未开放'
    const frames=[],windows=[]
    let t0,last
    await new Promise(resolve=>{
      function step(t){
        if(!t0){t0=t;last=t}
        else{frames.push(t-last);last=t}
        if(frames.length%20===0)windows.push({...window.__szMetrics})
        if(frames.length>=count)resolve()
        else requestAnimationFrame(step)
      }
      requestAnimationFrame(step)
    })
    const total=last-t0
    frames.sort((a,b)=>a-b)
    const q=n=>frames[Math.floor(n*(count-1))]
    const pick=k=>windows.reduce((s,w)=>s+(w[k]||0),0)/windows.length
    const entries=[...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')].filter(x=>x.name.startsWith(location.origin+'/'))
    const bytes=rows=>rows.reduce((s,w)=>s+w.encodedBodySize,0)
    const totalBytes=bytes(entries)
    const jsBytes=bytes(entries.filter(e=>/\.js(?:\?|$)/.test(e.name)))
    const vehicle=entries.filter(e=>e.name.includes('/cars/glb/'))
    const firstFrameMs=windows.at(-1).firstFrameMs
    return {renderer,firstFrameMs,entryMs:window.__szEntryMs,tiles:window.__cityTiles,totalBytes,jsBytes,carBytes:bytes(vehicle),carFiles:vehicle.length,w:gl.drawingBufferWidth,h:gl.drawingBufferHeight,hz:1000*frames.length/total,
      meanMs:total/count,p50Ms:q(.5),p95Ms:q(.95),p99Ms:q(.99),slow:frames.filter(n=>n>20).length,
      draws:Math.round(pick('draws')),triangles:Math.round(pick('triangles')),gpuMs:pick('gpu'),heapMB:pick('heap'),aa:windows.at(-1).samples,glError:gl.getError()}
  },count)
  report.renderer=sample.renderer
  delete sample.renderer
  for(const k of Object.keys(sample))if(typeof sample[k]==='number')sample[k]=fmt(sample[k])
  sample.errors=errors
  if(sample.w!==width||sample.h!==height||sample.glError||errors.length)process.exitCode=1
  await page.screenshot({path:root+'/'+name+'.jpg',type:'jpeg',quality:92,timeout:18000})
  report.views[name]=sample
  writeFileSync(root+'/frame-times.json',JSON.stringify(report,null,2)+'\n')
  console.log(name,JSON.stringify(sample).slice(0,500))
  await context.close()
}
}finally{await browser.close()}
