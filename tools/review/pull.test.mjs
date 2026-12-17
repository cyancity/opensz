import test from 'node:test'
import assert from 'node:assert/strict'
import {github} from './github.mjs'
import {decide} from './decision.mjs'
import {checkStatus,review,votes} from './pull.mjs'

const head='a'.repeat(40),base='b'.repeat(40)
const repo='city/opensz'
const good={files:[{filename:'src/sz3/Hud.jsx'}],checks:'success',draft:false,changesRequested:false,
  stale:false,approved:true,trusted:false,mergeable:true,truncated:false}
const pr={number:11,base:{ref:'main',repo:{full_name:repo},sha:base},
  head:{ref:'mod',repo:{full_name:'contributor/fork'},sha:head},user:{login:'author'},
  changed_files:1,mergeable:true,mergeable_state:'clean',state:'open',draft:false}
const run={id:180040030021,event:'pull_request',path:'.github/workflows/ci.yml',head_repository:pr.head.repo,repository:pr.base.repo,
  head_sha:head,head_branch:'mod',pull_requests:[{number:11,base:{sha:base},head:{sha:head}}],run_number:9,run_attempt:1,
  conclusion:'success',status:'completed'}
const ballot=(id,state,login='reviewer',commit_id=head)=>({
  id,state,user:{type:'User',login},commit_id
})

test('No missing, stale or blocked review can produce a green recommendation',()=>{
  assert.equal(decide(good).verdict,'READY')
  for(const change of [{files:[]},{files:[{}]},{files:[{filename:'x',status:'renamed'}]},
    {files:null},{truncated:true},{approved:false},{draft:true},{stale:true},{mergeable:null},
    {changesRequested:undefined},{stale:undefined},{checks:'pending'},{checks:'cancelled'}])
    assert.equal(decide({...good,...change}).verdict,'REVIEW')
  for(const change of [{checks:'failure'},{changesRequested:true},{mergeable:false}])
    assert.equal(decide({...good,...change}).verdict,'BLOCK')
})

test('Checks both sides of renamed sensitive files without interpolating a path into a comment',()=>{
  const {areas,checklist}=decide({...good,files:[
    {status:'renamed',previous_filename:'.github/workflows/ci.yml',filename:'not-code'},
    ...['src/mods/session.js','package-lock.json','server/publicIssue.mjs','src/sz3/geo/x.js',
      'public/assets/new.glb','src/sz3/life/economy.js','@untrusted'].map(filename=>({filename})),
  ]})
  for(const name of ['工作流','依赖','存档','隐私','模组加载安全','权限','地理数据','模型资产'])
    assert.ok(areas.includes(name),name)
  assert.doesNotMatch(checklist.join(' '),/@untrusted/)
})

test('Only the latest relevant human vote counts, never an old SHA or an outsider',async()=>{
  const canApprove=async login=>login==='reviewer'
  const state=(...rows)=>votes(rows,head,canApprove)
  const approve=ballot(5,'APPROVED')
  assert.equal((await state(approve)).approved,true)
  assert.equal((await state(approve,ballot(6,'COMMENTED'))).approved,true)
  assert.equal((await state(approve,ballot(6,'DISMISSED'))).approved,false)
  assert.equal((await state(approve,ballot(7,'CHANGES_REQUESTED'))).changesRequested,true)
  assert.equal((await state(ballot(6,'APPROVED','other'))).approved,false)
  assert.equal((await state(ballot(6,'APPROVED','reviewer',base))).approved,false)
  assert.equal((await state(ballot(11,'APPROVED'),ballot(1,'CHANGES_REQUESTED'))).changesRequested,false)
})

test('CI must match the current head, actual fork, workflow, event and PR, including a rerun',()=>{
  assert.equal(checkStatus([run],pr),'success')
  for(const fields of [{event:'push'},{head_sha:base},{head_repository:pr.base.repo},
    {path:'.github/workflows/other.yml'},{head_branch:'old'},{repository:pr.head.repo},{repository:null},
    {pull_requests:[{number:9}]},{pull_requests:[]},{run_attempt:0},
    {pull_requests:[{number:11,base:{sha:base,ref:'other'},head:{sha:head}}]},
    {pull_requests:[{number:11,base:{sha:base},head:{sha:head,repo:pr.base.repo}}]},
    {pull_requests:[{number:11,base:{sha:head},head:{sha:head}}]}])
    assert.equal(checkStatus([{...run,...fields}],pr),'pending')
  assert.equal(checkStatus([run,{...run,run_attempt:2,status:'in_progress'}],pr),'pending')
  assert.equal(checkStatus([run,{...run,run_number:10,conclusion:'failure'}],pr),'failure')
  assert.equal(checkStatus([run,{...run,run_number:10,pull_requests:[]}],pr),'pending')
  assert.equal(checkStatus([run,{...run,run_number:10,head_repository:null}],pr),'pending')
  assert.equal(checkStatus([run,{...run,run_number:10,repository:null}],pr),'pending')
  assert.equal(checkStatus([run,{...run,run_number:10,head_repository:pr.base.repo}],pr),'success')
  const missingBase={...pr,base:{...pr.base,sha:undefined}}
  assert.equal(checkStatus([{...run,pull_requests:[missingBase]}],missingBase),'pending')
})

test('A fork can use GitHub metadata for this specific run attempt, never just the SHA lookup',async()=>{
  const unlinked={...run,pull_requests:[]}
  const evidence=async(detail,event=unlinked)=>{
    const writes=[],reads=[]
    const api=github(repo,'test',async(url,opts)=>{
      const path=new URL(url).pathname.slice(('/repos/'+repo).length)
      if(opts.method!=='GET'){
        assert.equal(opts.method,'POST')
        assert.equal(path,'/issues/11/comments')
        writes.push(JSON.parse(opts.body).body)
        return Response.json({})
      }
      reads.push(path)
      if(path==='/commits/'+head+'/pulls')return Response.json([pr])
      if(path==='/pulls/11')return Response.json(pr)
      if(path==='/pulls/11/files')return Response.json(good.files)
      if(path==='/pulls/11/reviews')return Response.json([ballot(1,'APPROVED')])
      if(path==='/collaborators/reviewer/permission')return Response.json({permission:'write'})
      if(path==='/actions/workflows/ci.yml/runs')return Response.json({workflow_runs:[
        {...run,run_number:8,id:109},unlinked,
      ]})
      if(path==='/compare/'+base+'...'+head)return Response.json({behind_by:0})
      if(path==='/actions/runs/'+run.id+'/attempts/1')return detail?Response.json(detail):new Response(null,{status:404})
      if(path==='/issues/11/comments')return Response.json([])
      throw Error('unexpected route '+path)
    })
    await review({event:{workflow_run:event},url:'https://example.invalid',repo,api})
    assert.equal(writes.length,1)
    if(event.pull_requests.length===0)assert.ok(reads.includes('/actions/runs/'+run.id+'/attempts/1'))
    assert.equal(reads.some(p=>p.includes('artifact')||p.includes('logs')),false)
    return writes[0]
  }
  assert.match(await evidence(run),/Ready for maintainer/)
  assert.match(await evidence(null,run),/Ready for maintainer/)
  assert.match(await evidence(null,{...run,run_attempt:2}),/CI pending/)
  assert.match(await evidence(null,{...run,run_number:10}),/CI pending/)
  assert.match(await evidence(null,{...run,head_repository:null}),/CI pending/)
  for(const detail of [
    null,unlinked,{...run,id:109},{...run,run_attempt:2},{...run,run_number:10},
    {...run,head_repository:pr.base.repo},{...run,repository:pr.head.repo},{...run,head_sha:base},
    {...run,head_branch:'other'},{...run,conclusion:'failure'},{...run,event:'push'},
    {...run,pull_requests:[{number:11,base:{sha:head},head:{sha:head}}]},
    {...run,pull_requests:[{number:11,base:{sha:base},head:{sha:base}}]},
    {...run,pull_requests:[{number:12,base:{sha:base},head:{sha:head}}]},
  ]){
    const message=await evidence(detail)
    assert.match(message,/CI pending/)
    assert.match(message,/无法核实/)
    assert.doesNotMatch(message,/Ready for maintainer/)
  }
})

test('Recommendation has a single write target, and concurrent changes cancel it',async()=>{
  let changed=false,reads=0
  const operations=[]
  const api={
    async list(path){
      const items=path.endsWith('/files')?good.files:path.endsWith('/reviews')?[ballot(11,'APPROVED')]:[]
      return {items,truncated:false}
    },
    async call(path,method='GET',content){
      if(method!=='GET'){operations.push({method,path,body:content.body});return}
      if(path==='/pulls/11')return changed&&reads++?{...pr,head:{...pr.head,sha:base}}:pr
      if(path.startsWith('/compare/'))return {behind_by:0}
      if(path.startsWith('/actions/workflows/ci.yml/'))return {workflow_runs:[run]}
      if(path==='/collaborators/reviewer/permission')return {permission:'write'}
      throw Error('unexpected read')
    }
  }
  const ctx={event:{workflow_run:run},url:'https://example.invalid',repo,api}
  await review(ctx)
  assert.equal(operations.length,1)
  assert.equal(operations[0].path,'/issues/11/comments')
  assert.equal(operations[0].method,'POST')
  assert.match(operations[0].body,/Ready for maintainer/)
  changed=true
  await review(ctx)
  assert.equal(operations.length,1)
  changed=false
  await review({...ctx,event:{workflow_run:{...run,head_sha:base}}})
  assert.equal(operations.length,1)
})

test('Review reaches the exact GitHub comparison through the real request adapter',async()=>{
  for(const state of ['clean','has_hooks','unstable','unknown']) {
    const writes=[]
    let compared=0
    const api=github(repo,'test',async(url,opts)=>{
      const path=new URL(url).pathname.slice(('/repos/'+repo).length)
      if(opts.method==='POST'){
        assert.equal(path,'/issues/11/comments')
        writes.push(JSON.parse(opts.body).body)
        return Response.json({})
      }
      if(path==='/pulls/11')return Response.json({...pr,mergeable_state:state})
      if(path==='/pulls/11/files')return Response.json(good.files)
      if(path==='/pulls/11/reviews')return Response.json([ballot(1,'APPROVED')])
      if(path==='/collaborators/reviewer/permission')return Response.json({permission:'write'})
      if(path==='/actions/workflows/ci.yml/runs')return Response.json({workflow_runs:[run]})
      if(path==='/compare/'+base+'...'+head&&new URL(url).search==='?per_page=1'){
        compared++
        return Response.json({behind_by:0})
      }
      if(path==='/issues/11/comments')return Response.json([])
      throw Error('unexpected route')
    })
    await review({event:{workflow_run:run},url:'https://example.invalid',repo,api})
    assert.equal(compared,1)
    assert.equal(writes.length,1)
    assert.match(writes[0],state==='clean'?/Ready for maintainer/:/Review required/)
    for(const bad of ['/../issue','/issues/./2','/compare/a...b?per_page=1','/compare/'+base+'...'+head+'/x'])
      await assert.rejects(api.call(bad),/Invalid API path/)
  }
})
