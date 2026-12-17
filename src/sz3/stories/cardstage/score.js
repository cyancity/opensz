import {projectPaper,stairsCount,backRow} from './folds.js'
import {captions,orders} from './story.js'

export const duration=15
export const clamp=(n,lo=0,hi=1)=>Math.min(hi,Math.max(lo,n))
const smooth=t=>t*t*(3-2*t)
const ramp=(v,start,end)=>smooth(clamp((v-start)/(end-start)))
export const beatAt=t=>clamp(Math.floor(t),0,duration)
export const footAt=(direction,n)=>direction==='down'?stairsCount-n:n

// Keep the planted foot on its tread. The swinging foot rises before
// moving up, and moves clear of the edge before stepping down.
export function actorAt(stairs,d,n,wave=0){
  const down=d.direction==='down',now=clamp(n,0,stairsCount)
  const i=Math.min(5,Math.floor(now)),p=now-i
  const [x,y]=stairs.feet[footAt(d.direction,i)]
  const [u,v]=stairs.feet[footAt(d.direction,i+1)]
  const swing=Math.sin(Math.PI*p)
  const x0=x+(u-x)*smooth(p),y0=y+(v-y)*ramp(p,.12,.89)
  const sign=Math.sign(u-x)
  // The forward shoe has landed by the time the trailing shoe lifts.
  // Both sole margins clear even the shorter final tread at street level.
  const foot=(phase,bias)=>{
    const t=clamp(phase)
    const reach=down?ramp(t,0,.69):ramp(t,.35,1)
    const lift=down?ramp(t,.72,1):ramp(t,0,.28)
    return [x+(u-x)*reach+sign*bias,y+(v-y)*lift-3.7*Math.sin(Math.PI*t)]
  }
  const lead=foot(p*2,3),trail=foot(p*2-1,-3)
  return {x:x0,y:y0-1.2*swing,sign,lead,trail,wave,swing:swing*(i%2?1:-1),foot:footAt(d.direction,Math.round(now))}
}

function lights(d,time){
  const first=d.dim==='stairs'?'steps':'eaves'
  const lit={steps:ramp(time,1.22,2),eaves:ramp(time,2.24,3)}
  lit[first]*=1-ramp(time,11.48,12)
  lit[first==='steps'?'eaves':'steps']*=1-ramp(time,12.56,13)
  return lit
}
export function subtitle(d,t){
  const n=beatAt(t)
  if(!n)return '纸景慢慢展开'
  if(n===1)return '长檐下，风停了'
  if(n===2)return '台阶亮起'
  if(n===3)return '檐口亮起'
  if(n===4)return d.direction==='up'?'有位观众赶到了':'还有一个人没走'
  if(n<=10)return (d.direction==='up'?'入场':'送客')+' · 第 '+(n-4)+' 级'
  if(n===11||n===15)return captions[d.direction]
  if(n===12)return orders[d.dim]
  return '灯熄，幕布合拢'
}

// Fifteen seconds, with the same sixteen stops available by tapping.
// A movie is a projection of a completed draft. It never writes progress.
export function frameAt(d,seconds,reduced=false){
  const time=reduced?beatAt(seconds):clamp(seconds,0,duration)
  const open=ramp(time,0,1),close=ramp(time,13,14.85)
  const model=projectPaper(d,open)
  const n=clamp(time-4,0,stairsCount)
  const actor=time>=3.45&&time<13.65?actorAt(model.stairs,d,n,
    ramp(time,10,10.52)*(1-ramp(time,11.55,12.18))*(.8+.2*Math.cos((time-11)*12))):null
  const zoom=reduced?0:ramp(time,3.46,4.88)*(1-ramp(time,10.19,11.7))
  return {time,model,open,curtain:Math.max(1-ramp(time,0,.75),close),zoom,actor,
    ...lights(d,time),night:true,low:d.low,high:d.high,caption:subtitle(d,time),
    actorAlpha:ramp(time,3.45,4)*(1-ramp(time,12.76,13.65))}
}

export function preview(d,{rear=d.stage==='inspect',selected='',shape=d,open,step=d.step}={}){
  const closed=d.stage==='closed'||d.stage==='collect'
  const extent=open??(closed?0:1)
  const model=projectPaper(shape,extent)
  const low=d.low||Math.min(d.level,2),high=d.high||d.level
  const night=['light','player','finish'].includes(d.stage)
  const actor=d.direction?actorAt(model.stairs,d,step,d.stage==='finish'?1:0):null
  return {model,open:extent,curtain:0,night,selected,rear,low,high,actor,actorAlpha:1,
    check:rear?backRow(d):null,zoom:0,
    steps:night&&low&&d.dim!=='stairs'?1:0,eaves:night&&high>=3&&d.dim!=='roof'?1:0}
}
