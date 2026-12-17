import {pathToFileURL} from 'node:url'
import {context,fingerprint,numberOf,output,sha,writeNote} from './github.mjs'
import {classify,note,revision} from './triage.mjs'

const marker='<!-- opensz:issue:v1 -->'
const unused='<!-- opensz:first-verification-unused -->'
const reservation=(rev,url)=>'<!-- opensz:checking:'+fingerprint([rev,url])+' -->'
const sameUser=(sender,user)=>Number.isSafeInteger(sender.id)&&sender.id>0&&sender.id===user?.id

export function shouldHandle(event){
  const {issue,sender,comment,action}=event
  if(issue?.pull_request||sender?.type!=='User')return false
  if(!issue)return !!event.inputs?.issue&&!comment
  if(comment)return action==='created'&&comment.body==='/verify'&&sameUser(sender,comment.user)&&
    ['OWNER','MEMBER','COLLABORATOR'].includes(comment.author_association)
  if(action==='edited')return !!event.changes?.body&&sameUser(sender,issue.user)
  return ['opened','reopened','labeled','unlabeled'].includes(action)
}

async function canRerun(api,sender){
  if(!/^[a-z0-9-]{1,39}$/i.test(sender.login??''))return false
  const access=await api.call('/collaborators/'+sender.login+'/permission')
  return ['admin','maintain','write'].includes(access.permission)&&
    (!access.user||sameUser(sender,access.user))
}

// The trusted bot's single comment doubles as the per-issue reservation.
// Neither the issue body nor a copy of the marker by its author grants a run.
async function previousNote(api,id){
  const {items,truncated}=await api.list('/issues/'+id+'/comments')
  if(truncated)throw Error('Comment history incomplete')
  const matches=items.filter(row=>row.user?.id===41898282&&row.user?.login==='github-actions[bot]'&&
    row.user?.type==='Bot'&&row.body?.startsWith(marker+'\n'))
  if(matches.length>1)throw Error('Ambiguous triage history')
  return matches[0]?.body
}

export async function processIssue(ctx, final=false, env=process.env) {
  const {api,event,runUrl,emit=output}=ctx
  if(!shouldHandle(event))return false
  if(!final&&event.comment&&!await canRerun(api,event.sender))return false
  const id=numberOf(event.issue?.number??event.inputs.issue)
  const read=()=>api.call('/issues/'+id)
  const issue=await read()
  if(issue.number!==id||issue.state!=='open'||issue.pull_request||issue.locked)return false
  const plan=classify(issue)
  const rev=revision(issue)
  const previous=await previousNote(api,id)
  const authorEdit=event.action==='edited'&&sameUser(event.sender,issue.user)
  // A quick edit can invalidate the opening snapshot before its comment is
  // recorded. In that case accept only an incomplete previous bug report.
  const from=event.changes?.body?.from
  const before=!previous&&authorEdit&&typeof from==='string'?classify({...issue,body:from}):null
  const first=!previous&&(event.action==='opened'||(before?.kind==='bug'&&!before.check))
  const available=first||previous?.endsWith('\n'+unused)
  const manual=!!event.comment||!event.issue
  if(final){
    // A superseded result cannot complete a newer reservation.
    if(!previous?.endsWith('\n'+reservation(env.ISSUE_REVISION,runUrl)))return false
  }else if(!manual&&!first&&!(authorEdit&&available)&&plan.kind!=='safety'){
    // Leave prior evidence intact on ordinary edits, labels and reopenings.
    return false
  }
  const head=sha((await api.call('/commits/main')).sha)
  const tested=final?sha(env.TESTED_SHA):head
  const changed=final&&(head!==tested||rev!==env.ISSUE_REVISION||!plan.check)
  const result=final?(env.CHECK_STATUS==='success'?env.OUTCOME:'infrastructure'):'pending'
  let body=changed&&plan.kind!=='safety'
    ?'### 需要重新验证 / Recheck needed\n\n检查期间报告或主分支已更改。旧结果无法证明当前状态，请维护者回复 `/verify` 重新核验。'
    :note(plan,{result,runUrl,step:env.CHECK_STEP,sha:tested})
  if(!final&&plan.check)body+='\n\n'+reservation(rev,runUrl)
  else if(!final&&plan.kind==='bug'&&available)
    body+='\n\n原作者编辑正文，补齐受支持的复现路径和必要信息后，可触发一次自动验证。\n\n'+unused
  const fresh=async()=>{
    const current=await read()
    return current.number===id&&!current.locked&&!current.pull_request&&revision(current)===rev
  }
  const written=await writeNote(api,id,marker,body,fresh)
  if(!final&&written&&plan.check){
    emit({check:true,feature:plan.feature,viewport:plan.mobile||'desktop',revision:rev,head})
    return true
  }
  return false
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  await processIssue(context(),process.argv[2]==='finish')
