import {giteeIntake} from './publicIssue.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {createServer} from 'node:http'
import {mkdtemp,rm,readdir,readFile,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import sharp from 'sharp'
import {community,reportData} from './community.mjs'

test('require same-origin consent, allowlist diagnostics, keep reports private and limit flood',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'city-reports-'))
  const api=community({dir})
  const server=createServer((req,res)=>api(req,res,()=>{res.writeHead(404);res.end()}))
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
  t.after(async()=>{server.close();await rm(dir,{recursive:true,force:true})})
  const origin='http://127.0.0.1:'+server.address().port
  const data={consent:true,text:'轮子卡住了',diagnostics:{x:1.356,driving:true,profile:'private',token:'private'}}
  const post=(body,source=origin)=>fetch(origin+'/feedback',{method:'POST',headers:{origin:source,'content-type':'application/json'},body:JSON.stringify(body)})
  assert.equal((await post(data,'https://example.com')).status,403)
  assert.equal((await post({...data,consent:false})).status,400)
  assert.equal((await post({...data,screenshot:'data:image/jpeg;base64,aGVsbG8='})).status,400)
  const response=await post(data)
  assert.equal(response.status,201)
  const {id}=await response.json()
  const [file]=await readdir(join(dir,'reports'))
  assert.ok(file.endsWith(id+'.json'))
  const report=JSON.parse(await readFile(join(dir,'reports',file),'utf8'))
  assert.deepEqual(report.diagnostics,{x:1.36,driving:true})
  assert.equal((await fetch(origin+'/reports/'+file)).status,404)
  for(let i=0;i<3;i++)await post(data)
  assert.equal((await post(data)).status,429)
  await writeFile(join(dir,'announcements.json'),JSON.stringify({items:[{id:'1',title:'本周',body:'试跑',date:'2026-12-16',internal:'secret'}]}))
  const updates=await (await fetch(origin+'/community-announcements')).json()
  assert.equal(updates.items[0].internal,undefined)
  assert.equal(updates.items[0].title,'本周')
})
test('capture only valid game-sized jpeg, strip metadata',async()=>{
  const input=await sharp({create:{width:24,height:16,channels:3,background:'#abcdef'}}).withMetadata().jpeg().toBuffer()
  const {screenshot}=await reportData({consent:true,text:'',screenshot:'data:image/jpeg;base64,'+input.toString('base64')})
  assert.equal((await sharp(Buffer.from(screenshot.slice(23),'base64')).metadata()).exif,undefined)
  await assert.rejects(()=>reportData({consent:true,text:'a',screenshot:'data:image/jpeg;base64,'+'A'.repeat(700000)}))
})

test('public opt-in sends only a category and reference to the intended repository',async()=>{
  assert.equal(giteeIntake({}),null)
  const issue=giteeIntake({repo:'example/demo',token:'test-only'},async(target,{body})=>{
    assert.equal(target,'https://gitee.com/api/v5/repos/example/issues')
    assert.equal(body.get('repo'),'demo')
    assert.ok(body.get('title').includes('行车碰撞'))
    assert.doesNotMatch(body.toString(),/PRIVATE/)
    return {ok:true,json:async()=>({number:'I305A'})}
  })
  const data=await reportData({consent:true,topic:'行车碰撞',text:'PRIVATE'})
  assert.equal(await issue(data),'I305A')
  await assert.rejects(()=>issue({...data,topic:'PRIVATE'}))
})
