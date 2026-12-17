import {appendFileSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'

// All paths are constructed by the caller from bounded numbers, fixed strings or commit IDs.
// No event or API response is written to the command file or logs verbatim.
export function numberOf(value) {
  if(!/^[1-9][0-9]{0,8}$/.test(String(value)))throw Error('Invalid issue or PR number')
  return Number(value)
}
export function sha(value) {
  if(typeof value!=='string'||!/^[a-f0-9]{40}$/.test(value))throw Error('Invalid revision')
  return value
}
export const fingerprint = data=>createHash('sha256').update(JSON.stringify(data)).digest('hex')
export function output(data){
  for(const [key,value] of Object.entries(data)){
    if(!/^[a-z_]+$/.test(key)||!/^[0-9a-z_-]+$/i.test(String(value)))throw Error('Invalid workflow output')
    if(process.env.GITHUB_OUTPUT)appendFileSync(process.env.GITHUB_OUTPUT,key+'='+value+'\n')
  }
}
export function context(){
  const repo=process.env.GITHUB_REPOSITORY
  if(!/^[a-z\d_.-]+\/[a-z\d_.-]+$/i.test(repo)||!process.env.GH_TOKEN)throw Error('Missing job token or repository')
  const event=JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'))
  const url='https://github.com/'+repo
  const runId=process.env.GITHUB_RUN_ID
  if(!/^\d+$/.test(runId))throw Error('Invalid run ID')
  return {event,repo,url,runUrl:url+'/actions/runs/'+runId,api:github(repo,process.env.GH_TOKEN)}
}

export function github(repo,token,request=fetch) {
  async function call(path,method='GET',data) {
    const comparison=/^\/compare\/[0-9a-f]{40}\.\.\.[0-9a-f]{40}\?per_page=1$/.test(path)
    if(!/^\/[a-zA-Z0-9_/.?&=-]+$/.test(path)||(!comparison&&path.includes('..'))||
      /\/\.(?:\/|\?|$)/.test(path)) throw Error('Invalid API path')
    const response=await request('https://api.github.com/repos/'+repo+path,{
      method,redirect:'error', signal:AbortSignal.timeout(30000),
      headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','Content-Type':'application/json'},
      ...(data?{body:JSON.stringify(data)}:{})
    })
    if (!response.ok) throw Error('GitHub API '+response.status+' during '+method)
    return response.status===204?null:response.json()
  }
  async function list(path,limit=10) {
    const all=[]
    for(let i=1;i<=limit;i++) {
      const items=await call(path+(path.includes('?')?'&':'?')+'per_page=100&page='+i)
      if(!Array.isArray(items))throw Error('Unexpected collection')
      all.push(...items)
      if(items.length<100)return {items:all,truncated:false}
    }
    return {items:all,truncated:true}
  }
  return {call,list}
}

export async function writeNote(api,issue,marker,content,stillValid=async()=>true){
  const path='/issues/'+numberOf(issue)+'/comments'
  const {items,truncated}=await api.list(path)
  if(truncated)throw Error('Comment history incomplete')
  const previous=items.find(row=>row.user?.id===41898282 && row.user?.login==='github-actions[bot]'
    && row.user?.type==='Bot' && row.body?.startsWith(marker+'\n'))
  const body=marker+'\n'+content
  if(previous?.body===body||!await stillValid())return false
  if(previous)await api.call('/issues/comments/'+previous.id,'PATCH',{body})
  else await api.call(path,'POST',{body})
  return true
}
