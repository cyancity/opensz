import {spawnSync} from 'node:child_process'
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {sha} from './github.mjs'

// Only a single, recent, small presentation regression is a candidate for
// automatic reversal. No issue text, attachments, PR revisions or scripts.
// Never restore saves, prices, permissions, network clients or dependencies.
const allowed={
  tasks:['src/sz3/life/LifeHud.jsx','src/sz3/life/life.css'],
  map:['src/sz3/CityMap.jsx','src/sz3/MapRender.js','src/sz3/cityMap.css'],
  drive:['src/sz3/DriveHud.jsx','src/sz3/hudGlass.css'],
  mod:['src/mods/workshop.css'],
  privacy:['src/feedback/feedback.css','src/npc-lab/npcDialog.css','src/npc-lab/npcProvider.css']
}
const risk=/(?:\b(?:fetch|eval|window|document|localStorage|sessionStorage|navigator|Function|import|require|WebSocket|XMLHttpRequest|postMessage|setItem|removeItem|innerHTML|dangerouslySetInnerHTML|permissions?|access|prices?|balance|wallet|money|buy|reward|income|level|unlock|tokens?|apiKey|password|secret|consent)\b|url\s*\(|https?:)/i

export function candidateOK(feature,path,patch){
  if(!allowed[feature]?.includes(path)||patch.length>10000||patch.includes('\0'))return false
  const lines=patch.split('\n')
  if(lines.filter(l=>l.startsWith('diff --git ')).length!==1||
      lines[0]!=='diff --git a/'+path+' b/'+path||!lines.includes('--- a/'+path)||
      !lines.includes('+++ b/'+path)||!lines.some(l=>/^index [a-f0-9]+\.\.[a-f0-9]+ 100644$/.test(l)))return false
  const changes=lines.filter(l=>/^[-+]/.test(l)&&!l.startsWith('--- ')&&!l.startsWith('+++ '))
  return changes.length>0&&changes.length<=32&&changes.every(l=>l.length<360&&!risk.test(l))
}
function git(args,input) {
  const res=spawnSync('git',args,{encoding:'utf8',input,maxBuffer:2*1024*1024,timeout:30000})
  if(res.status)throw Error('Git could not inspect the candidate safely')
  return res.stdout
}
export function findCandidate(feature) {
  if(!Object.hasOwn(allowed,feature))return
  if(git(['status','--porcelain','--untracked-files=no']).trim())return
  const commits=git(['log','-9','--first-parent','--format=%H']).trim().split('\n')
  // Only consider the most recent change touching a relevant file, never
  // splice multiple commits together. Reject unrelated changes in the same commit.
  for(let i=0;i<commits.length-1;i++) {
    const tip=sha(commits[i]),base=sha(commits[i+1])
    const files=git(['diff','--no-renames','--name-only','-z',tip,base]).split('\0').filter(Boolean)
    if(!files.some(file=>allowed[feature].includes(file)))continue
    if(files.length!==1)return
    const file=files[0]
    if(git(['diff','--name-only',tip,'HEAD','--',file]).length)return
    const patch=git(['diff','--no-ext-diff','--no-textconv','--full-index','--no-color',tip,base,'--',file])
    if(candidateOK(feature,file,patch))return {file,patch,base,tip}
    return
  }
}

// This is used in the read-only validation job. Its only output is a patch
// artifact for a human to inspect. Restore the original bytes even on errors.
export async function tryRepair(feature,validate) {
  const candidate=findCandidate(feature)
  if(!candidate)return false
  const {file,patch}=candidate
  const original=readFileSync(file)
  git(['apply','--check','--whitespace=error','-'],patch)
  try{
    git(['apply','--whitespace=error','-'],patch)
    if(!await validate())return false
    if(git(['diff','--name-only']).trim()!==file)return false
    mkdirSync('inbox/repair',{recursive:true})
    writeFileSync('inbox/repair/verified.patch',patch,{flag:'wx'})
    return true
  }finally{
    writeFileSync(file,original)
  }
}
