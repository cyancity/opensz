import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {verify} from './run.mjs'
const map=JSON.parse(readFileSync(new URL('./map.yaml',import.meta.url)))
export function plan(paths) {
  const selected=new Set()
  for(const path of paths) {
    const matches=Object.entries(map.routes).filter(([prefix])=>path.startsWith(prefix))
    if(!matches.length)return map.fallback
    for(const [,ids] of matches) for(const id of ids)selected.add(id)
  }
  return selected.size?[...selected]:map.fallback
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const [base='HEAD',screen='desktop']=process.argv.slice(2)
  const git=(...args)=>execFileSync('git',args,{encoding:'utf8'})
  const ref=git('rev-parse','--verify','--end-of-options',base+'^{commit}').trim()
  const paths=git('diff','--no-renames','--name-only','-z',ref,'--').split('\0').filter(Boolean)
  const list=plan(paths)
  console.log('Journeys',list)
  for(const id of list){
    const result=await verify(id,screen)
    if(result.outcome!=='passed'){process.exitCode=result.outcome==='failed'?1:2;break}
  }
}
