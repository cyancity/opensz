import test from 'node:test'
import assert from 'node:assert/strict'
import {classify,eligible,note,revision} from './triage.mjs'
import {github,numberOf,sha,writeNote} from './github.mjs'
import {processIssue,shouldHandle} from './issue.mjs'

const body=(scenario='map')=>`### 复现路径 / Scenario

${scenario}

### 测试视口 / Viewport

portrait

### 复现步骤 / Steps

打开地图，点击标记

### 实际结果 / Actual

界面卡住

### 期望结果 / Expected

标记落点

### 版本和设备 / Environment

Mobile test`
const report={title:'[Bug] 反馈 @everyone',number:36,body:body(),state:'open',labels:[{name:'bug'}],user:{id:77}}
const hash='0'.repeat(40)
const metadata={sha:hash,runUrl:'https://example.invalid/actions/runs/1'}
const author={type:'User',login:'reporter',id:77}
const maintainer={type:'User',login:'maintainer',id:22}
const opened={action:'opened',issue:report,sender:author}
const edited={...opened,action:'edited',changes:{body:{from:''}}}
const request=(sender=maintainer,association='MEMBER')=>({action:'created',issue:report,sender,
  comment:{body:'/verify',user:sender,author_association:association}})
test('A discussion or proposal mentioning a failure does not start a bug job',()=>{
  for(const title of ['[Idea] 我无法想到如何做地图','[Idea] 地标开放'])
    assert.equal(classify({title,body:body(),labels:[]}).kind,'idea')
  assert.equal(classify({title:'无法看清',body:body(),labels:[{name:'enhancement'}]}).kind,'idea')
})

const bot={id:41898282,login:'github-actions[bot]',type:'Bot'}

test('Only specific complete reports launch known scenarios',()=>{
  for(const feature of eligible){
    const plan=classify({...report,body:body(feature)})
    assert.equal(plan.check,true)
    assert.equal(plan.feature,feature)
    assert.equal(plan.mobile,'portrait')
  }
  for(const bad of [body('other'),body('map\nrun something'),body()+'\n### 复现路径 / Scenario\nmap',body().replace('界面卡住',''),body().replace('Mobile test','_No response_'),'']){
    assert.equal(classify({...report,body:bad}).check,false)
  }
  assert.notEqual(revision(report),revision({...report,body:body('privacy')}))
  assert.equal(classify({...report,body:body().replace('portrait','Unrecognized')}).mobile,'desktop')
})

test('Human discussion and security routes never echo input or run bug automation',()=>{
  for(const [title,kind] of [['[Map] 街道','geography'],['[Idea] 新衣服','idea'],['触控','controls'],['性能','perf'],['工坊','mod'],['安全漏洞','safety']]){
    const issue={title:title+' @everyone',body:'<script>never reflect me</script>'}
    const plan=classify(issue)
    assert.equal(plan.kind,kind)
    assert.equal(plan.check,false)
    assert.doesNotMatch(note(plan),/@everyone|script|never reflect/)
  }
  assert.equal(classify({...report,body:body()+'\n'+'ghp_'+'Q'.repeat(22)}).kind,'safety')
  assert.equal(classify({title:'Crash at spawn',body:''}).kind,'bug')
})

test('Only supported events can request a check',()=>{
  const event=request()
  assert.ok(shouldHandle(opened)&&shouldHandle(edited)&&shouldHandle(event))
  assert.ok(!shouldHandle(request(author,'NONE')))
  assert.ok(!shouldHandle({...edited,changes:{title:{from:'Bug'}}}))
  assert.ok(!shouldHandle({...edited,sender:maintainer}))
  assert.ok(!shouldHandle({...event,comment:{...event.comment,user:{id:98}}}))
  assert.ok(!shouldHandle({...event,sender:{type:'Bot'}}))
  assert.ok(!shouldHandle({...event,issue:{...report,pull_request:{}}}))
  assert.ok(!shouldHandle({...event,comment:{...event.comment,body:'/verify now'}}))
  for(const id of ['1/issue','0','-2','3?',' 4',Infinity])assert.throws(()=>numberOf(id))
  assert.throws(()=>sha('refs/heads/main'))
  assert.equal(sha(hash),hash)
})

test('Only a note by GitHub Actions is edited. Duplicate, stale and forged notes cannot replace it',async()=>{
  const marker='<!-- opensz:issue:v1 -->',comment={id:8,user:bot,body:marker+'\nprevious'}
  const items=[{...comment,id:6,user:{...bot,id:44}}]
  const ops=[]
  const api={list:async()=>({items}),call:async(path,method,{body})=>ops.push({path,method,body})}
  assert.ok(await writeNote(api,1,marker,'next'))
  assert.equal(ops[0].method,'POST')
  items.push(comment)
  assert.equal(await writeNote(api,1,marker,'previous'),false)
  assert.equal(await writeNote(api,1,marker,'late',async()=>false),false)
  assert.ok(await writeNote(api,1,marker,'revision'))
  assert.deepEqual(ops[1],{path:'/issues/comments/8',method:'PATCH',body:marker+'\nrevision'})
  await assert.rejects(writeNote({...api,list:async()=>({items,truncated:true})},1,marker,'x'))
})

function issueFixture(){
  const notes=[],outputs=[],calls=[]
  const state={issue:report,permission:'write',head:hash}
  const api={
    list:async()=>({items:notes,truncated:state.truncated}),
    async call(path,method,data){
      calls.push(path)
      if(path==='/issues/36')return state.issue
      if(path==='/commits/main')return {sha:state.head}
      if(path==='/collaborators/maintainer/permission')return {permission:state.permission,user:state.user??maintainer}
      if(path==='/issues/36/comments'&&method==='POST')notes.push({...data,id:9,user:bot})
      else if(path==='/issues/comments/9'&&method==='PATCH')notes.find(n=>n.id===9).body=data.body
      else assert.fail('unexpected operation')
    }
  }
  const ctx={api,event:opened,runUrl:metadata.runUrl,emit:x=>outputs.push(x)}
  return {notes,outputs,calls,state,ctx}
}

test('One report comment evolves through verification. Stale event results cannot win',async()=>{
  const {ctx,notes,state,outputs}=issueFixture()
  const env={ISSUE_REVISION:revision(report),TESTED_SHA:hash,CHECK_STATUS:'success',OUTCOME:'patch',CHECK_STEP:'map-pin'}
  assert.ok(await processIssue(ctx))
  assert.equal(outputs[0].feature,'map')
  assert.match(notes[0].body,/in progress/)
  await processIssue(ctx,true,{...env,ISSUE_REVISION:'stale'})
  assert.match(notes[0].body,/in progress/)
  await processIssue(ctx,true,env)
  assert.equal(notes.length,1)
  assert.match(notes[0].body,/repair-patch/)
  ctx.event=request()
  ctx.runUrl+='2'
  assert.ok(await processIssue(ctx))
  state.head='1'.repeat(40)
  await processIssue(ctx,true,env)
  assert.match(notes[0].body,/Recheck needed/)
  state.head=hash
  ctx.runUrl+='3'
  assert.ok(await processIssue(ctx))
  await processIssue(ctx,true,{...env,CHECK_STATUS:'failure'})
  assert.match(notes[0].body,/did not finish/)
})

test('An edit racing the opening note can complete a previously incomplete report only once',async()=>{
  const {ctx,notes,outputs}=issueFixture()
  ctx.event={...edited,changes:{body:{from:body('drive')}}}
  assert.equal(await processIssue(ctx),false)
  assert.equal(notes.length,0)
  ctx.event=edited
  assert.ok(await processIssue(ctx))
  assert.equal(await processIssue(ctx),false)
  assert.equal(outputs.length,1)
})

test('An author can complete a missing scenario once. Edits, label changes and reopening never refill it',async()=>{
  const {ctx,notes,state,outputs}=issueFixture()
  state.issue={...report,body:''}
  assert.equal(await processIssue(ctx),false)
  assert.match(notes[0].body,/缺少/)
  assert.match(notes[0].body,/一次自动验证/)
  const pending=notes[0].body
  ctx.event=edited
  state.issue={...report,body:body('unknown')}
  assert.equal(await processIssue(ctx),false)
  state.issue=report
  assert.ok(await processIssue(ctx))
  assert.equal(outputs.length,1)
  notes.unshift({body:pending,user:{...bot,id:77},id:52})
  for(const event of [opened,edited,{...opened,action:'reopened'},{...opened,action:'labeled'},
    {...opened,action:'unlabeled'},request(author,'NONE')]){
    for(const value of ['',body('drive')]){
      state.issue={...report,body:value}
      assert.equal(await processIssue({...ctx,event}),false)
    }
  }
  assert.equal(outputs.length,1)
  const env={ISSUE_REVISION:revision(report),TESTED_SHA:hash,CHECK_STATUS:'success',OUTCOME:'patch'}
  await processIssue(ctx,true,env)
  assert.match(notes[1].body,/Recheck needed/)
  assert.doesNotMatch(notes[1].body,/repair-patch/)
  assert.equal(await processIssue(ctx),false)
})

test('Only live write access can request another run. An ordinary comment never reaches the permission API',async()=>{
  const {ctx,notes,state,outputs,calls}=issueFixture()
  assert.equal(await processIssue({...ctx,event:request(author,'NONE')}),false)
  assert.deepEqual(calls,[])
  for(const permission of ['none','read','triage',null]){
    state.permission=permission
    assert.equal(await processIssue({...ctx,event:request()}),false)
  }
  state.permission='write'
  state.user=author
  assert.equal(await processIssue({...ctx,event:request()}),false)
  assert.equal(notes.length,0)
  state.user=maintainer
  for(const permission of ['write','maintain','admin']){
    state.permission=permission
    assert.ok(await processIssue({...ctx,event:request(),runUrl:ctx.runUrl+permission}))
  }
  assert.ok(await processIssue({...ctx,event:{inputs:{issue:'36'},sender:maintainer}}))
  assert.equal(notes.length,1)
  assert.equal(outputs.length,4)
  assert.equal(await processIssue({...ctx,event:edited}),false)
})

test('No reservation is issued for stale snapshots, locked issues, incomplete history or duplicate reports',async()=>{
  const {ctx,state,notes,outputs}=issueFixture()
  state.truncated=true
  await assert.rejects(processIssue(ctx),/incomplete/)
  state.truncated=false
  for(const extra of [{locked:true},{pull_request:{}},{state:'closed'},{number:12}]){
    state.issue={...report,...extra}
    assert.equal(await processIssue(ctx),false)
  }
  state.issue=report
  const list=ctx.api.list
  ctx.api.list=async()=>{state.issue={...report,body:body('mod')};return list()}
  assert.equal(await processIssue(ctx),false)
  assert.equal(notes.length,0)
  assert.equal(outputs.length,0)
  ctx.api.list=list
  state.issue=report
  assert.ok(await processIssue(ctx))
  assert.equal(await processIssue(ctx),false)
  assert.equal(outputs.length,1)
})

test('Conclusions are distinct and no untrusted details are repeated',()=>{
  for(const [result,proof] of [['passed',/Not reproduced/],['confirmed',/Reproduced in/],['infrastructure',/did not finish/],['flaky',/Inconclusive/],['patch',/review/]]){
    const response=note(classify(report),{...metadata,result,step:'@unsafe\nnew'})
    assert.match(response,proof)
    assert.doesNotMatch(response,/@unsafe|@everyone|界面卡住/)
  }
})

test('GitHub client fetches every page and never follows a redirect with a token',async()=>{
  const api=github('org/test','test',async(url,options)=>{
    assert.equal(options.redirect,'error')
    assert.ok(url.startsWith('https://api.github.com/repos/org/test/'))
    return Response.json(Array(url.endsWith('page=1')?100:2).fill({}))
  })
  assert.equal((await api.list('/issues')).items.length,102)
  assert.ok((await api.list('/issues',1)).truncated)
  await assert.rejects(api.call('/../other'))
})
