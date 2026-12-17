import {paddleStatus} from '../../drive/paddles.js'
import {ARM_SECONDS} from '../../drive/transmission.js'

// Only the stable instruction goes in the live region. The bar and tenths
// follow the physics clock, including a cancelled hold or a skipped frame.
export function bindPaddleNotice(root,v,touch){
  const panel=root.querySelector('.sz-paddle-status')
  const instruction=panel.querySelector('[role=status]')
  const charge=panel.querySelector('.sz-paddle-charge')
  const bar=panel.querySelector('progress')
  const time=panel.querySelector('output')
  bar.max=ARM_SECONDS
  let last
  return function display(active){
    const line=active?paddleStatus(v,touch):''
    if(instruction.textContent!==line)instruction.textContent=line
    if(panel.hidden!==!line)panel.hidden=!line
    const ready=!!(active&&v.launchReady)
    if(root.dataset.ready!==String(ready))root.dataset.ready=String(ready)
    const charging=active&&(ready||v.launchHold>0)
    if(charge.hidden!==!charging)charge.hidden=!charging
    // Do not round 1.96 s to 2.0 s before the drivetrain has locked.
    const tenths=!charging?-1:ready?ARM_SECONDS*10:
      Math.min(ARM_SECONDS*10-1,Math.floor(v.launchHold*10+1e-7))
    if(tenths===last)return
    last=tenths
    const seconds=Math.max(0,tenths)/10
    bar.value=seconds
    time.textContent=charging?seconds.toFixed(1)+' / '+ARM_SECONDS+' s':''
  }
}
