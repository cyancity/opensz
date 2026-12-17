import {spawnSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {verify} from '../../.agents/verify/run.mjs'
import {eligible} from './triage.mjs'
import {tryRepair} from './repair.mjs'
import {output} from './github.mjs'

const screens=['desktop','portrait','landscape','tablet']

function runTask(task,...options){
  const runner=process.env.npm_execpath
  const [command,...args]=runner?[process.execPath,runner]:['npm']
  return spawnSync(command,[...args,'run',task,...options],{stdio:'inherit',timeout:600000}).status===0
}

export async function reproduce(feature,viewport,drive=verify,repair=tryRepair,run=runTask){
  if(!eligible.includes(feature)||!screens.includes(viewport))
    throw Error('No matching scripted journey')
  if(!run('build'))return {outcome:'infrastructure',step:'build'}
  const first=await drive(feature,viewport)
  const {step}=first
  if(first.outcome==='passed')return {outcome:'passed',step}
  // A map run uses a task as setup. A failure during setup is not a map defect.
  const points=feature==='tasks'?'task-':feature+'-'
  if(first.outcome!=='failed'||!step.startsWith(points))return {outcome:'infrastructure',step}
  const again=await drive(feature,viewport)
  if(again.outcome==='infrastructure')return {outcome:'infrastructure',step}
  if(again.outcome!=='failed'||again.step!==step||again.category!==first.category)
    return {outcome:'flaky',step}
  let fixed=false
  try{
    fixed=await repair(feature,async()=>{
      if(!run('build'))return false
      for(let i=0;i<2;i++)if((await drive(feature,viewport)).outcome!=='passed')return false
      if(!run('test:all')||!run('review')||!run('audit:release'))return false
      for(const screen of screens)
        if((await drive('all',screen)).outcome!=='passed')return false
      // The separate shop journeys are not part of verify('all'). Use the
      // same fixed arguments as CI, never the caller's scenario or issue body.
      for(const screen of screens)if(!run('test:shops','--',screen))return false
      return true
    })
  }catch{console.warn('Candidate unavailable or rejected. No fix was applied.')}
  return {outcome:fixed?'patch':'confirmed',step}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const result=await reproduce(process.env.SCENARIO,process.env.VIEWPORT)
  console.log('Scenario outcome',result.outcome,result.step)
  output(result)
}
