// 美术变体对比截图：同一出生点、同一时间，按 ?art= 切换。用法：
// node tools/art-shot.mjs <label> [art] [width]
import {createRequire} from 'node:module'
import {mkdirSync} from 'node:fs'
const {chromium}=createRequire(import.meta.url)('playwright')
const [label='shot',art='',w='1920']=process.argv.slice(2)
const device=process.env.ART_DEVICE||''
const phone={portrait:{width:390,height:844},landscape:{width:844,height:390}}[device]
const width=phone?phone.width:Number(w),height=phone?phone.height:Math.round(width*9/16)
const out=(process.env.ART_OUT||'../opensz-art-shots')+'/'+label
mkdirSync(out,{recursive:true})
const url=process.env.ART_URL||'http://127.0.0.1:5190/'
const spots={
  walk:{pos:[-91.55,-195.51],yaw:-1.046},
  plaza:{pos:[-2.2,-236.2],yaw:.015},
}
const only=(process.env.ART_SPOTS||'walk,plaza').split(',')
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu']})
try{
  for(const name of only){
    const s=spots[name]
    const context=await browser.newContext(phone?{viewport:{width,height},deviceScaleFactor:3,isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'}:{viewport:{width,height},deviceScaleFactor:1})
    const page=await context.newPage()
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message.slice(0,200)))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
    await page.addInitScript(({s,phone})=>{
      if(!phone)localStorage.setItem('opensz-display-v1',JSON.stringify({preset:'3',distance:3,traffic:3,effects:3,shadows:3,aa:'auto',scale:1,curve:'linear'}))
      localStorage.setItem('opensz-save-v1:art',JSON.stringify({spawnV:3,pos:s.pos,yaw:s.yaw,minute:640,money:200}))
    },{s,phone:!!phone})
    await page.goto(url+'?profile=art&perf=1'+(phone?'':'&touch=0')+'&map=sz'+(art?'&art='+art:''),{waitUntil:'domcontentloaded',timeout:35000})
    await page.waitForFunction(()=>window.__szMetrics?.draws>10,null,{timeout:30000})
    await page.locator('.sz-entry').waitFor({state:'hidden',timeout:30000})
    await page.waitForTimeout(Number(process.env.ART_WARM)||4000)
    const m=await page.evaluate(()=>({fps:Math.round(__szMetrics.fps),gpu:+__szMetrics.gpu.toFixed(2),draws:__szMetrics.draws,tris:__szMetrics.triangles}))
    await page.screenshot({path:`${out}/${name}.jpg`,type:'jpeg',quality:90})
    console.log(label,name,JSON.stringify(m),errors.length?errors.slice(0,3):'')
    await context.close()
  }
}finally{await browser.close()}
