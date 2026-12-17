import {launch} from './launch.mjs'
import {shopJourney,shopSuites} from './shopJourney.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'

const mobile=process.argv[2]||'desktop',touch=mobile!=='desktop'
const faults=[],stats={requests:0}
const out=process.env.SHOP_PROOF
const suite=process.argv[3]||'all'
assert.ok(['desktop','landscape','portrait','tablet'].includes(mobile))
assert.ok(shopSuites.includes(suite))
const {page,url,close}=await launch({touch,mobile,faults,stats})
const photo=out?name=>page.screenshot({path:join(out,mobile+'-'+name+'.jpg'),quality:92}):null

try{
  if(out)await mkdir(out,{recursive:true})
  await shopJourney({page,url,mobile,suite,photo})
  assert.deepEqual(faults,[])
  console.log('ok',mobile,stats.requests)
}catch(err){
  if(photo)await photo('problem').catch(()=>{})
  console.error((await page.locator('body').innerText().catch(()=>'' )).slice(0,280),faults)
  throw err
}finally{await close()}
