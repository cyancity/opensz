import test from 'node:test'
import assert from 'node:assert/strict'
import {reportData} from '../../server/community.mjs'
import {validTopic} from '../../server/publicIssue.mjs'

const requests = []
const original = globalThis.fetch
let answer
globalThis.fetch = async (url,init) => {
  requests.push({url,init})
  return answer()
}
test.after(() => {globalThis.fetch = original})
// Simulate the opt-in Vite build only after installing the offline transport.
globalThis.__OPENSZ_SERVICES__ = true
const {canvasJpeg,diagnostics,helpShortcut,hideLabels,publicIntakeAvailable,readNews,report,reportTopics,sendReport} = await import('./reports.js')
delete globalThis.__OPENSZ_SERVICES__
const importCount = requests.length
test.beforeEach(() => {
  requests.length = 0
  answer = () => Response.json({id:'report-1'},{status:201})
})

test('Tab opens help only during play and leaves text fields, dialogs and keyboard navigation alone', () => {
  const base = {key:'Tab'}
  assert.equal(helpShortcut(base,null),true)
  for (const panel of ['map','feedback','npc-lab','display']) assert.equal(helpShortcut(base,panel),false)
  for (const target of ['INPUT','BUTTON','TEXTAREA','SELECT','SUMMARY','A']) {
    assert.equal(helpShortcut({...base,target:{tagName:target}},null),false)
  }
  for (const patch of [{isComposing:true},{ctrlKey:true},{shiftKey:true},{repeat:true},
    {target:{isContentEditable:true}},{defaultPrevented:true},{key:'Enter'}]) {
    assert.equal(helpShortcut({...base,...patch},null),false)
  }
})

test('local exports never include consent, private HUD, account data, or arbitrary properties', async () => {
  assert.equal(importCount,0)
  const details = {x:4.23456,z:-9.5,yaw:Math.PI,speed:17,driving:true,fps:94.99,key:'hidden',name:'name'}
  const payload = report({text:'  路面  ',diagnostics:details,apiKey:'hidden',cookies:'profile'})
  assert.deepEqual(payload,{text:'路面',screenshot:null,diagnostics:{x:4.23,z:-9.5,yaw:3.14,speed:17,driving:true,fps:94.99}})
  assert.deepEqual(diagnostics({x:Infinity,z:NaN,speed:1e8,yaw:'secret',driving:1}),{})
  assert.throws(()=>report({text:' '}))
  assert.throws(()=>report({text:'a'.repeat(1501)}))
  for (const screenshot of ['data:image/png;base64,YQ==','http://example.invalid','data:image/jpeg;base64,/9j/'+'A'.repeat(700000)]) {
    assert.throws(()=>report({text:'test',screenshot}))
  }
  for (const consent of [false,1,null,'true']) await assert.rejects(sendReport(payload,consent))
  assert.equal(requests.length,0)
})

test('only explicit send submits a compatible, credential-free report to the same origin', async () => {
  assert.equal(await sendReport({text:'建筑闪烁',key:'secret',url:'https://example.invalid'},true),'report-1')
  const [{url,init}] = requests
  assert.equal(url,'/feedback')
  assert.equal(init.method,'POST')
  assert.equal(init.credentials,'omit')
  assert.equal(init.referrerPolicy,'no-referrer')
  assert.equal(init.redirect,'error')
  assert.equal(init.mode,'same-origin')
  const payload = JSON.parse(init.body)
  assert.deepEqual(payload,{consent:true,text:'建筑闪烁',screenshot:null,diagnostics:null})
  const accepted = await reportData(payload)
  assert.equal(accepted.text,payload.text)
  answer = () => new Response('<html>',{status:200})
  await assert.rejects(sendReport({text:'test'},true))
  assert.equal(requests.length,2)
})

test('public issue intake requires an explicit true flag from a successful same-origin response', async () => {
  for (const value of [true, false, 1, 'true']) {
    answer = () => Response.json({publicIntake:value})
    assert.equal(await publicIntakeAvailable(),value === true)
  }
  answer = () => Response.json({publicIntake:true},{status:503})
  assert.equal(await publicIntakeAvailable(),false)
  for (const {url,init} of requests) {
    assert.equal(url,'/feedback/options')
    assert.equal(init.mode,'same-origin')
    assert.equal(init.credentials,'omit')
    assert.equal(init.redirect,'error')
    assert.equal(init.body,undefined)
  }
})

test('只接受本项目工单分类，不把任意地址、账号、邀请或密钥混入匿名提交', async () => {
  const metainfo={invite:'private-code',profile:'role',messages:['hello'],apiKey:'secret',url:'https://example.invalid'}
  for(const topic of [metainfo, ...Object.values(metainfo),'__proto__',' 地图场景',true,['地图场景']]){
    await assert.rejects(sendReport({text:'路灯错位',topic},true),/分类/)
  }
  assert.equal(requests.length,0)
  assert.ok(Object.isFrozen(reportTopics))
  assert.equal(reportTopics.length,5)
  for(const topic of reportTopics){
    assert.equal(validTopic(topic),topic)
    answer=()=>Response.json({id:'r-1',issue:'ABC123'})
    assert.equal(await sendReport({text:'路灯错位',topic,...metainfo},true),'r-1，Gitee 工单 ABC123')
    const {url,init}=requests.at(-1)
    assert.equal(url,'/feedback')
    assert.equal(init.mode,'same-origin')
    assert.equal(init.referrerPolicy,'no-referrer')
    assert.equal(init.credentials,'omit')
    assert.equal(init.redirect,'error')
    assert.deepEqual(JSON.parse(init.body),{consent:true,text:'路灯错位',topic,screenshot:null,diagnostics:null})
  }
  for(const issue of ['https://example.invalid',metainfo,['ABC']]){
    answer=()=>Response.json({id:'r-2',issue})
    assert.equal(await sendReport({text:'路灯错位',topic:'其他'},true),'r-2，未确认公开工单，维护者已收到反馈')
  }
})

test('announcement polling never sends report data and keeps only bounded plain-text fields', async () => {
  const news = {id:'item',title:'公告',date:'2026-12-16',body:'变化'.repeat(300),token:'secret'}
  answer = () => Response.json({items:[{},news,news,news,news,news,news,news]})
  const items = await readNews()
  assert.ok(items.length <= 6)
  assert.equal(items[0].body.length,400)
  assert.equal(items[0].token,undefined)
  const [{url,init}] = requests
  assert.equal(url,'/community-announcements')
  assert.equal(init.body,undefined)
  assert.equal(init.credentials,'omit')
  assert.equal(init.referrerPolicy,'no-referrer')
})

test('render-time mask hides chat/name sprites and preserves preexisting hidden objects', () => {
  const nodes = [{isSprite:true,visible:true},{isSprite:true,visible:false},{isMesh:true,visible:true},
    {isTroikaText:true,visible:true}]
  const group={visible:true,userData:{companionLayer:true}}
  hideLabels({traverse:fn=>fn(group)})
  assert.equal(group.visible,true)
  const show=hideLabels({traverse:fn=>fn(group)},true)
  assert.equal(group.visible,false)
  show()
  assert.equal(group.visible,true)
  const restore = hideLabels({traverse:fn => nodes.forEach(fn)})
  assert.deepEqual(nodes.map(n=>n.visible),[false,false,true,false])
  restore()
  assert.deepEqual(nodes.map(n=>n.visible),[true,false,true,true])
})

test('a 4K capture reads only the supplied WebGL buffer and retries oversized JPEGs at lower quality', async t => {
  const canvas = {width:3840,height:2160}
  const copies = [], qualities = []
  const offscreen = {
    getContext:() => ({drawImage:(...args) => copies.push(args)}),
    toBlob(callback,type,q) {
      qualities.push(q)
      callback({type,size:qualities.length === 1 ? 524289 : 1024})
    }
  }
  globalThis.document = {createElement:type => {assert.equal(type,'canvas'); return offscreen}}
  globalThis.FileReader = class {
    readAsDataURL(){this.result = 'data:image/jpeg;base64,/9j/'; this.onload()}
  }
  t.after(() => {delete globalThis.document;delete globalThis.FileReader})
  const result = await canvasJpeg(canvas)
  assert.equal(report({text:'',screenshot:result}).screenshot,result)
  assert.deepEqual(copies,[[canvas,0,0,1280,720]])
  assert.equal(qualities.length,2)
  assert.ok(qualities[1] < qualities[0])
  const phone={width:750,height:1624}
  await canvasJpeg(phone,'square')
  assert.deepEqual(copies[1],[phone,0,437,750,750,0,0,750,750])
  await canvasJpeg(phone)
  assert.deepEqual(copies[2],[phone,0,0,591,1280])
  assert.equal(offscreen.width,0)
  assert.equal(requests.length,0)
})
