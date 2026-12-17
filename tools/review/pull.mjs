import {pathToFileURL} from 'node:url'
import {context,numberOf,sha,writeNote} from './github.mjs'
import {decide} from './decision.mjs'

const marker='<!-- opensz:review:v1 -->'
const label={BLOCK:'暂缓合并 / Blocked',REVIEW:'等待审查 / Review required',READY:'可由维护者合并 / Ready for maintainer'}
const vote=new Set(['APPROVED','CHANGES_REQUESTED','DISMISSED'])

// Comments do not cancel a request for changes. A stale approval cannot clear
// a new commit, and an outside reviewer cannot grant merge permission.
export async function votes(reviews,head,canApprove) {
  const latest=new Map()
  for(const row of reviews){
    if(!row.user?.login||row.user.type!=='User'||!vote.has(row.state))continue
    const old=latest.get(row.user.login)
    if(!old||row.id>old.id)latest.set(row.user.login,row)
  }
  let approved=false,changesRequested=false
  if(latest.size>30)return {approved:false,changesRequested:undefined}
  for(const [login,row] of latest) {
    if(row.state==='DISMISSED'||!await canApprove(login))continue
    if(row.state==='CHANGES_REQUESTED')changesRequested=true
    if(row.state==='APPROVED'&&row.commit_id===head)approved=true
  }
  return {approved,changesRequested}
}

const positive=n=>Number.isSafeInteger(n)&&n>0
const sameRepo=(a,b)=>!!b?.full_name&&a?.full_name===b.full_name&&
  (a.id==null||b.id==null||a.id===b.id)
const sameRef=(row,ref)=>row?.sha===ref.sha&&(!row.ref||row.ref===ref.ref)&&
  (!row.repo?.full_name||sameRepo(row.repo,ref.repo))&&
  (row.repo?.id==null||ref.repo.id==null||row.repo.id===ref.repo.id)

function sameSource(run,pr){
  return run?.event==='pull_request'&&run.path==='.github/workflows/ci.yml'&&
    sameRepo(run.repository,pr.base.repo)&&sameRepo(run.head_repository,pr.head.repo)&&
    run.head_sha===pr.head.sha&&!!pr.head.ref&&run.head_branch===pr.head.ref
}
// An omitted field is insufficient evidence to discard a potentially newer
// check. Explicitly unrelated forks and branches can safely be ignored.
function candidate(run,pr){
  return !!run&&(!run.event||run.event==='pull_request')&&(!run.path||run.path==='.github/workflows/ci.yml')&&
    (!run.repository?.full_name||sameRepo(run.repository,pr.base.repo))&&
    (!run.head_repository?.full_name||sameRepo(run.head_repository,pr.head.repo))&&
    (!run.head_sha||run.head_sha===pr.head.sha)&&(!run.head_branch||run.head_branch===pr.head.ref)
}
function associated(run,pr){
  return Array.isArray(run.pull_requests)&&run.pull_requests.some(p=>
    p?.number===pr.number&&sameRef(p.head,pr.head)&&sameRef(p.base,pr.base))
}
function latestRun(runs,pr){
  if(!Array.isArray(runs)||!positive(pr?.number)||pr.base?.ref!=='main'||
    !/^[a-f0-9]{40}$/.test(pr.base.sha)||!/^[a-f0-9]{40}$/.test(pr.head?.sha))return
  const candidates=runs.filter(r=>candidate(r,pr))
  if(candidates.some(r=>!positive(r.run_number)||!positive(r.run_attempt)))return
  // Inspect the latest attempt before looking for a PR link. A newer run
  // lacking that link must not expose the green result of a previous run.
  const latest=candidates.sort((a,b)=>b.run_number-a.run_number||b.run_attempt-a.run_attempt)[0]
  if(sameSource(latest,pr))return latest
}

export function checkStatus(runs,pr) {
  const latest=latestRun(runs,pr)
  if(!latest||!associated(latest,pr)||latest.status!=='completed')return 'pending'
  if(latest.conclusion==='success')return 'success'
  return ['failure','timed_out','action_required','startup_failure'].includes(latest.conclusion)?'failure':'pending'
}

async function ciResult(api,runs,pr,trigger){
  const latest=latestRun(runs,pr)
  const pending={status:'pending',unproven:true}
  // The workflow-run listing may not yet contain the just-completed attempt.
  if(!latest||trigger?.run_number>latest.run_number||
    (trigger?.run_number===latest.run_number&&trigger.run_attempt>latest.run_attempt))return pending
  if(trigger?.id===latest.id&&trigger?.run_attempt===latest.run_attempt&&
    trigger.pull_requests?.length&&!associated(trigger,pr))return pending
  if(associated(latest,pr))return {status:checkStatus([latest],pr)}
  if(latest.pull_requests?.length||!positive(latest.id)||sameRepo(pr.head.repo,pr.base.repo))return pending

  // The branch and /commits/<sha>/pulls discover candidates only. They
  // cannot prove which base SHA was tested. Use GitHub's metadata for this
  // exact run and attempt, never the fork's title, log, code or artifacts.
  const sameAttempt=row=>row?.id===latest.id&&row.run_attempt===latest.run_attempt&&
    row.run_number===latest.run_number&&sameSource(row,pr)&&
    row.status===latest.status&&row.conclusion===latest.conclusion
  let proof=trigger
  if(!sameAttempt(proof)||!proof.pull_requests?.length){
    try{
      proof=await api.call('/actions/runs/'+latest.id+'/attempts/'+latest.run_attempt)
    }catch{return pending}
  }
  if(!sameAttempt(proof)||!associated(proof,pr))return pending
  return {status:checkStatus([proof],pr)}
}

async function reviewOne({api,url,repo},id,trigger) {
  const path='/pulls/'+numberOf(id)
  const pr=await api.call(path)
  if(pr.number!==numberOf(id)||pr.state!=='open'||pr.base.ref!=='main'||
    pr.base.repo?.full_name!==repo||!pr.head.repo?.full_name)return
  const head=sha(pr.head.sha),base=sha(pr.base.sha)
  if(trigger && !candidate(trigger,pr))return
  const [files,reviews,runs]=await Promise.all([
    api.list(path+'/files',30),api.list(path+'/reviews'),
    api.call('/actions/workflows/ci.yml/runs?event=pull_request&head_sha='+head+'&per_page=100')
  ])
  const permission=async login=>{
    if(!/^[a-z\d-]{1,39}$/i.test(login)||login===pr.user.login)return false
    const data=await api.call('/collaborators/'+login+'/permission')
    return ['admin','maintain','write'].includes(data.permission)
  }
  const ballots=await votes(reviews.items,head,permission)
  let stale=pr.mergeable_state==='behind'
  if(!stale&&pr.mergeable===true) {
    try{
      const diff=await api.call('/compare/'+base+'...'+head+'?per_page=1')
      stale=typeof diff.behind_by==='number'?diff.behind_by>0:undefined
    }catch{stale=undefined}
  }
  const {status,unproven}=await ciResult(api,runs.workflow_runs,pr,trigger)
  const readyState=pr.mergeable_state==='clean'
  const result=decide({
    files:files.items,draft:pr.draft,trusted:pr.head.repo.full_name===repo,
    checks:status,...ballots,mergeable:pr.mergeable===false?false:readyState?pr.mergeable:undefined,
    stale,truncated:files.truncated||reviews.truncated||files.items.length!==pr.changed_files||!pr.changed_files
  })
  const body=['### '+label[result.verdict],'',
    '提交 ['+head.slice(0,8)+']('+url+'/pull/'+id+'/commits/'+head+') · '+files.items.length+' 个文件 · CI '+status,
    '',...result.reasons.map(t=>'- '+t)]
  if(unproven)body.push('- GitHub 未提供足够的运行关联信息，无法核实该次 CI 对应当前 PR 的编号、源仓库和目标仓库及两端提交。请维护者核对后刷新。')
  if(result.checklist.length)body.push('','**需人工核对**　'+result.areas.join('、'),'',
    ...result.checklist.map(t=>'- '+t))
  body.push('','依据文件、测试和维护者审查状态给出建议。不会替你批准或合并。回复 `/review` 刷新。')
  await writeNote(api,id,marker,body.join('\n'),async()=>{
    const current=await api.call(path)
    return current.number===pr.number&&current.state==='open'&&current.draft===pr.draft&&
      current.head.sha===head&&current.base.sha===base&&current.base.ref===pr.base.ref&&
      current.head.ref===pr.head.ref&&sameRepo(current.base.repo,pr.base.repo)&&sameRepo(current.head.repo,pr.head.repo)
  })
  console.log('PR',id,result.verdict)
}

export async function review(ctx){
  const {event,api}=ctx
  if(event.workflow_run){
    const run=event.workflow_run
    const signal=run.event==='pull_request_review'&&run.path==='.github/workflows/review-signal.yml'
    if(!signal&&(run.event!=='pull_request'||run.path!=='.github/workflows/ci.yml'))return
    // Forked pull requests can be absent from the event payload.
    const rows=run.pull_requests?.length?run.pull_requests:
      (await api.list('/commits/'+sha(run.head_sha)+'/pulls',1)).items
    for(const pr of rows.slice(0,8))await reviewOne(ctx,pr.number,signal?undefined:run)
  } else if(event.inputs?.pr)await reviewOne(ctx,event.inputs.pr)
  else if(event.issue?.pull_request&&event.comment?.body?.trim()==='/review'&&event.sender?.type==='User')
    await reviewOne(ctx,event.issue.number)
  else if(event.review&&event.pull_request)await reviewOne(ctx,event.pull_request.number)
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await review(context())
