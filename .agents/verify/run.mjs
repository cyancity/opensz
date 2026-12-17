import assert from 'node:assert/strict'
import {mkdir, mkdtemp, writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import sharp from 'sharp'
import {launch} from './launch.mjs'
import {journey,tour} from './journey.mjs'
import {shopJourney} from './shopJourney.mjs'

export const scenarios = [...tour,'shops']
const evidence = new Set(['task-accept','map-open','map-pin','map-restore','drive-enter',
  'drive-exit','mod-play','mod-stop','mod-install','mod-library','mod-confirm-remove','privacy-feedback','privacy-remove','privacy-settings',
  'roof-plot','roof-walk','roof-avenue','roof-next','roof-return'])
const timeout = process.env.CI ? 120000 : 45000

async function capture(page, path, inspect = false) {
  const bytes = await page.screenshot({path,type:'jpeg',quality:81,timeout})
  if (!inspect) return
  const image = await sharp(bytes).resize(64,36,{fit:'fill'}).removeAlpha().greyscale().raw().toBuffer()
  // Exclude the HUD corners. A present canvas with a discarded frame still fails.
  const middle = Array.from(image).filter((v,i) => i%64>=16 && i%64<48 && i>=64*8 && i<64*28)
  assert.ok(Math.max(...middle)-Math.min(...middle)>16,'Blank scene')
}

export async function verify(feature='all', mobile='desktop', {preview=launch,root='inbox/verification'}={}) {
  assert.ok([...scenarios, 'all', 'doctor'].includes(feature),'Unknown feature')
  assert.ok(['desktop','portrait','landscape','tablet'].includes(mobile),'Unknown viewport')
  await mkdir(root,{recursive:true})
  const dir=await mkdtemp(join(root,feature+'-'+mobile+'-'))
  const start=Date.now()
  let session, action='doctor', stage='doctor'
  const result={feature, mobile, outcome:'infrastructure', step:'doctor', faults:[],
    stats:{requests:0}, timeline:[], evidence:[]}
  const record = name => result.timeline.push({ms:Date.now()-start,name})
  async function photo(id, inspect=false) {
    const name=String(result.evidence.length+1).padStart(2,'0')+'-'+id+'.jpg'
    await capture(session.page,join(dir,name),inspect)
    result.evidence.push(name)
  }
  async function check(id) {
    const before=id.startsWith('before-')
    if (before) action=id.slice(7)
    record(id)
    if (before) console.log('  '+action)
    if (evidence.has(action)) await photo(id)
    assert.deepEqual(result.faults,[], 'Browser failure')
  }
  try {
    session=await preview({touch:mobile!=='desktop',mobile,faults:result.faults,stats:result.stats})
    const {page,url}=session
    record('launch')
    await page.goto(url,{waitUntil:'domcontentloaded',timeout})
    await page.getByRole('button',{name:'游戏菜单',exact:true}).waitFor({state:'visible',timeout})
    await page.locator('.sz-entry').waitFor({state:'hidden',timeout})
    await page.waitForFunction(()=>Boolean([...document.querySelectorAll('canvas')]
      .some(c=>c.width>120 && c.height>120 && c.getContext('webgl2'))),null,{timeout})
    await photo('street',true)
    assert.deepEqual(result.faults,[])
    record('doctor-passed')
    stage='journey'
    // Shop visits reset the QA profile. Keep them out of the six-part tour
    // and use their timed action frames instead of pausing before each input.
    if (feature==='shops') await shopJourney({page,url,mobile,check,photo:name=>photo('shops-'+name)})
    else if (feature!=='doctor') await journey({page,feature,check})
    stage='end'
    await photo('complete',true)
    assert.deepEqual(result.faults,[])
    result.outcome='passed'
    result.step='complete'
  } catch(error) {
    const infrastructure = stage!=='journey'||action==='doctor'||
      result.faults.some(f=>/crash|http|error/.test(f)) || /screenshot|has been closed/i.test(error.message)
    result.outcome=infrastructure?'infrastructure':'failed'
    result.step=action
    result.category=error.code==='ERR_ASSERTION'?'assertion':error.name==='TimeoutError'?'timeout':'runtime'
    console.error(error.stack?.split('\n').slice(0,9).join('\n').slice(0,760))
    if (session) await photo('failure').catch(()=>{})
  } finally {
    try { await session?.close() } catch {
      result.faults.push('cleanup')
      result.outcome='infrastructure'
    }
    record('cleanup')
    result.ms=Date.now()-start
    await writeFile(join(dir,'state.json'),JSON.stringify(result,null,2)+'\n')
    console.log(feature,mobile,result.outcome,result.step,dir)
  }
  return {...result,dir}
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const result=await verify(process.argv[2],process.argv[3])
  if (result.outcome!=='passed') process.exitCode=result.outcome==='failed'?1:2
}
