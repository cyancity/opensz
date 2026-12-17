import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import sharp from 'sharp'
import {verify,scenarios} from '../../.agents/verify/run.mjs'
import {tour} from '../../.agents/verify/journey.mjs'
import {shopJourney,shopSuites} from '../../.agents/verify/shopJourney.mjs'
import {plan} from '../../.agents/verify/changed.mjs'
import {eligible} from './triage.mjs'
import {reproduce} from './reproduce.mjs'

test('Shops are selectable from the issue form and verifier, separately from the six-step tour',async()=>{
  const template=await readFile(new URL('../../.github/ISSUE_TEMPLATE/bug.yml',import.meta.url),'utf8')
  const options=template.split('id: scenario')[1].split('validations:')[0]
  const choices=[...options.matchAll(/^\s*- (\w+)\s*$/gm)].map(row=>row[1])
  assert.deepEqual(tour,['tasks','map','drive','mod','privacy','roof'])
  assert.deepEqual(scenarios,[...tour,'shops'])
  assert.deepEqual(new Set(choices),new Set([...scenarios,'other']))
  assert.deepEqual(new Set(eligible),new Set(scenarios))
  assert.deepEqual(plan(['src/sz3/hand/Phone.jsx','src/sz3/content/shops.json']),['shops'])
  assert.deepEqual(plan(['src/sz3/hand/Phone.jsx','src/unmapped.js']),['all','shops'])
  assert.deepEqual(shopSuites,['all','tea','burger','poor'])
  await assert.rejects(shopJourney({suite:'unknown'}))
  await assert.rejects(reproduce('shops poor','desktop'))
})

test('Confirmed shop failures need a matching step and cannot trigger a purchase code reversal',async()=>{
  const failure={outcome:'failed',step:'shops-tea-order',category:'timeout'}
  for(const [next,outcome] of [[failure,'confirmed'],[{...failure,step:'shops-ledger'},'flaky']]){
    const reports=[failure,next]
    const run=task=>{assert.equal(task,'build');return true}
    const result=await reproduce('shops','landscape',async(feature,screen)=>{
      assert.deepEqual([feature,screen],['shops','landscape'])
      return reports.shift()
    },undefined,run)
    assert.deepEqual(result,{outcome,step:'shops-tea-order'})
    assert.equal(reports.length,0)
  }
})

// A synthetic frame and a scripted input failure exercise only the reporter.
// This does not assert that a shop renders or works in an actual browser.
test('A failed shop action retains its step, screenshot index and state in an isolated run',async t=>{
  const root=await mkdtemp(join(tmpdir(),'opensz-shop-test-'))
  t.after(()=>rm(root,{recursive:true,force:true}))
  const pixels=Buffer.alloc(64*36)
  pixels.fill(255,64*18)
  const frame=await sharp(pixels,{raw:{width:64,height:36,channels:1}}).jpeg().toBuffer()
  const errors=[]
  t.mock.method(console,'log',()=>{})
  t.mock.method(console,'error',message=>errors.push(message))
  const seed=[],visits=[]
  let closed=false
  const element={waitFor:async()=>{},first(){return this},innerText:async()=>'fixture'}
  const page={
    setDefaultTimeout(){}, waitForTimeout:async()=>{},waitForFunction:async()=>{},
    locator:()=>element,getByRole:()=>element,
    goto:async url=>visits.push(url),addInitScript:async(_,data)=>seed.push(data),
    screenshot:async({path})=>{await writeFile(path,frame);return frame},
    keyboard:{press:async key=>assert.fail('test input unavailable '+key)}
  }
  const preview=async()=>({page,url:'http://localhost/?npc=1&profile=qa-cloud',close:async()=>{closed=true}})
  const {dir,...result}=await verify('shops','desktop',{preview,root})
  assert.ok(closed)
  assert.equal(result.outcome,'failed')
  assert.equal(result.category,'assertion')
  assert.equal(result.step,'shops-burger-order')
  assert.match(errors[0],/test input unavailable e/)
  assert.equal(seed[0].key,'opensz-save-v1:qa-cloud')
  assert.equal(visits.at(-1),'http://localhost/?profile=qa-cloud#mcd')
  assert.deepEqual(result.evidence,['01-street.jpg','02-shops-mcd.jpg','03-failure.jpg'])
  assert.deepEqual((await readdir(dir)).sort(),[...result.evidence,'state.json'])
  assert.deepEqual(JSON.parse(await readFile(join(dir,'state.json'),'utf8')),result)
  assert.ok(result.timeline.some(t=>t.name==='before-shops-burger-order'))
  assert.equal(result.timeline.at(-1).name,'cleanup')
})

test('Standalone touch suite can still target insufficient balance without the other shop visits',async t=>{
  t.mock.method(console,'log',()=>{})
  const actions=[],shots=[],seeds=[]
  const element={waitFor:async()=>{},first(){return this},isDisabled:async()=>true,
    innerText:async()=>'奈雪',count:async()=>0}
  const page={
    setDefaultTimeout(){}, waitForTimeout:async()=>{},locator:()=>element,
    getByRole:(_,opts)=>({...element,tap:async()=>actions.push(opts.name)}),
    goto:async()=>{},addInitScript:async(_,data)=>seeds.push(data),
    evaluate:async()=>({money:12})
  }
  await shopJourney({page,url:'http://localhost/',mobile:'tablet',suite:'poor',photo:id=>shots.push(id)})
  assert.deepEqual(seeds.map(s=>[s.name,s.state.money]),[['insufficient',12]])
  assert.deepEqual(shots,['insufficient','not-enough'])
  assert.deepEqual(actions,['交互','关闭商店'])
})
