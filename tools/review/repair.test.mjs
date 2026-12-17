import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {candidateOK,findCandidate,tryRepair} from './repair.mjs'
import {reproduce} from './reproduce.mjs'

const ok={outcome:'passed',step:'complete'}
const failure={outcome:'failed',step:'map-pin',category:'assertion'}
const run=(values,patch=async check=>check(),test=()=>true)=>
  reproduce('map','desktop',async()=>values.shift()??ok,async(name,validate)=>patch(validate),test)

test('Skip repairs on success, incomplete verification, failed prerequisite, and non-determinism',async()=>{
  let calls=0
  const unexpected=async()=>{calls++;return true}
  for(const [results,status] of [
    [[ok],'passed'],[[{outcome:'infrastructure',step:'doctor'}],'infrastructure'],
    [[{...failure,step:'task-accept'}],'infrastructure'],
    [[failure,ok],'flaky'],[[failure,{...failure,step:'map-options'}],'flaky'],
    [[failure,{...failure,category:'timeout'}],'flaky'],
  ])assert.equal((await run(results,unexpected)).outcome,status)
  assert.equal((await run([],unexpected,()=>false)).step,'build')
  assert.equal(calls,0)
  await assert.rejects(reproduce('not-a-scenario','desktop'))
})

test('Matching failures require two successful retries and all checks before a patch',async()=>{
  const tasks=[]
  const calls=[]
  const report=await reproduce('map','landscape',async(f,v)=>{
    calls.push([f,v])
    return calls.length<=2?failure:ok
  },async(_,check)=>check(),(...args)=>{tasks.push(args);return true})
  assert.deepEqual(tasks,[['build'],['build'],['test:all'],['review'],['audit:release'],
    ['test:shops','--','desktop'],['test:shops','--','portrait'],
    ['test:shops','--','landscape'],['test:shops','--','tablet']])
  assert.equal(report.outcome,'patch')
  assert.deepEqual(calls.slice(0,4),Array(4).fill(['map','landscape']))
  assert.deepEqual(calls.slice(4).map(([f,v])=>f+' '+v),['all desktop','all portrait','all landscape','all tablet'])
  assert.equal((await run([failure,failure,failure])).outcome,'confirmed')
  assert.equal((await run([failure,failure],undefined,n=>n!=='review')).outcome,'confirmed')
  assert.equal((await run([failure,failure],async()=>false)).outcome,'confirmed')
})

test('Any unsuccessful shop viewport withholds the patch, even after every general journey passes',async()=>{
  const screens=['desktop','portrait','landscape','tablet']
  for(const blocked of screens){
    const checked=[]
    const result=await run([failure,failure],undefined,(task,separator,screen)=>{
      if(task!=='test:shops')return true
      assert.equal(separator,'--')
      checked.push(screen)
      return screen!==blocked
    })
    assert.deepEqual(checked,screens.slice(0,screens.indexOf(blocked)+1))
    assert.equal(result.outcome,'confirmed')
  }
})

test('One-file reversal produces a usable patch in isolation and always restores working bytes',async t=>{
  // New private fixture, no checkout of, or mutation to, the contributor repository.
  const cwd=process.cwd(),dir=mkdtempSync(join(tmpdir(),'opensz-spec-'))
  const {rmSync}=await import('node:fs')
  t.after(()=>{process.chdir(cwd);rmSync(dir,{recursive:true,force:true})})
  process.chdir(dir)
  const git=(...args)=>execFileSync('git',['-c','user.name=fixture','-c','user.email=fixture@example.invalid',
    '-c','core.autocrlf=false','-c','commit.gpgsign=false',...args],{encoding:'utf8'})
  git('init','--quiet','-b','main')
  git('config','core.autocrlf','false')
  mkdirSync('src/sz3',{recursive:true})
  const file='src/sz3/cityMap.css'
  const edit=value=>{
    writeFileSync(file,value)
    git('add','--',file)
    git('commit','--quiet','-m','local UI fixture')
  }
  const good='.atlas {display:block}\n',bad='.atlas {display:none}\n'
  edit(good)
  edit(bad)
  assert.equal(findCandidate('drive'),undefined)
  const {patch}=findCandidate('map')
  assert.equal(candidateOK('map',file,patch),true)
  assert.equal(candidateOK('map',file,patch.replace('block','url()')),false)
  assert.equal(candidateOK('map','package.json',patch),false)
  assert.equal(candidateOK('map',file,patch+patch),false)
  await assert.rejects(tryRepair('map',async()=>{throw Error('test interrupted')}))
  assert.equal(readFileSync(file,'utf8'),bad)
  assert.equal(await tryRepair('map',async()=>{
    assert.equal(readFileSync(file,'utf8'),good)
    return true
  }),true)
  assert.equal(readFileSync(file,'utf8'),bad)
  assert.equal(readFileSync('inbox/repair/verified.patch','utf8'),patch)
  git('apply','--check','inbox/repair/verified.patch')
  edit('.atlas {background:url(https://example.invalid)}\n')
  assert.equal(findCandidate('map'),undefined)
})
