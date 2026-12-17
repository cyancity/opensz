import {trafficLanes} from '../avenue/mobileCollision.js'
import {STOP_GAP} from '../avenue/trafficFlow.js'
import {fuhua} from '../avenue/trafficSignals.js'
import {phaseSeconds,stopLine} from '../avenue/signalTiming.js'
import {pedestrianPaths,walkPath} from '../avenue/walkSafety.js'
import {crossings,HALF,LANES,laneOffset,medianZ} from '../geo/CoreStreets/layout.js'
import {onCrossing} from './ambience/crossings.js'

// These 14 m carriageways don't generate major-road sidewalk paths. Sample
// the paved approaches only, behind the pickup lane on the south side.
// Keep the shared path list and its indices intact for the other systems.
export const crowdPaths=pedestrianPaths.slice()
const approaches=[]
for(const stop of fuhua.stops)for(const dir of [-1,1]){
  const line=stopLine(stop,dir)
  const edge=dir*HALF
  const nearest=crossings.reduce((a,b)=>
    Math.abs(a.atOffset(edge)-line*5)<Math.abs(b.atOffset(edge)-line*5)?a:b)
  const offset=dir*(HALF+(dir>0?11.7:3.5))
  // Use the actual landing, including the bend east of 中心五路.
  const x=nearest.atOffset(offset)/5
  const point=m=>{
    const u=x*5-dir*m
    return [u/5,(medianZ(u)+offset)/5]
  }
  const path=walkPath([point(4.5),point(15),point(26),point(37)])
  path.approach=true
  crowdPaths.push(path)
  approaches.push({stop,dir,line,x,z:point(0)[1],laneZ:(medianZ(line*5)+dir*laneOffset(LANES-1))/5})
}

// Cars are in cyclic order, so index zero isn't necessarily the leader.
// Only inspect motion on the front bumper at the outside lane's stop gap.
function head(lanes,a,watch,previous){
  for(let i=0;i<lanes.length;i++){
    const row=lanes[i]
    if(row.road?.id!=='fuhua'||row.dir!==a.dir||row.lane!==LANES-1)continue
    // A stopped car keeps its slot across substeps. Once armed, never
    // transfer the observation to a replacement car or its follower.
    if(previous){
      const c=row.cars[watch.slot]
      if(c!==previous)return null
      const gap=(a.line-c.x)*a.dir-c.half
      return gap>=0&&gap<STOP_GAP+.1?c:null
    }
    let first=null,best=STOP_GAP+.1
    for(let j=0;j<row.cars.length;j++){
      const c=row.cars[j],gap=(a.line-c.x)*a.dir-c.half
      if(gap>=0&&gap<best){best=gap;first=c;watch.slot=j}
    }
    return first
  }
  return null
}

function ordinary(n){
  return n.placed&&n.routine&&!n.routine.mode&&!n.routine.jog&&n.friendId==null&&
    n.residentId==null&&!n.chat&&!n.answer&&!n.down&&!n.away&&!n.steerTime&&!n.paused
}

// A single observer per crowd. No lane snapshots or per-walker traffic
// queries. Forget the stopped car across hitches, scene changes and exits.
export function createQueueRelease(read=trafficLanes){
  const waiting=approaches.map(()=>({car:null,slot:-1}))
  let last=-Infinity,actor=null,generation,start,dir
  function sample(seconds,px,pz,walkers,count,driving=false,clear){
    if(actor&&(seconds-start>=.6||seconds<start))actor=null
    if(seconds>=last&&seconds-last<.2-1e-8)return actor
    const continuous=seconds>last&&seconds-last<=.45
    last=seconds
    let lanes,best=4.5**2
    for(let i=0;i<approaches.length;i++){
      const a=approaches[i],watch=waiting[i]
      const previous=continuous?watch.car:null
      watch.car=null
      if((px-a.x)**2+(pz-a.z)**2>7**2)continue
      const phase=phaseSeconds(a.stop,seconds,fuhua.period)
      if(phase<fuhua.period-1.6&&(!previous||phase>1.2))continue
      if(lanes===undefined)lanes=read()
      if(!lanes)continue
      const car=head(lanes,a,watch,previous)
      if(!car)continue
      const color=fuhua.color(a.stop,seconds)
      if(color==='red'){
        if(car.v<.015&&car.brake>.8)watch.car=car
        continue
      }
      if(previous!==car||color!=='green')continue
      // Brake lights decay over several physics substeps after acceleration.
      if(car.v<.06||car.brake>.1){watch.car=car;continue}
      for(let j=0;j<count;j++){
        const n=walkers[j],ahead=(a.x-n.x)*a.dir
        if(ahead<.8||ahead>2.5||Math.abs(n.z-a.z)>.65)continue
        const d=(n.x-px)**2+(n.z-pz)**2
        if(d>=best||d<(driving?1.7:.7)**2||!ordinary(n)||Math.sin(n.course)*a.dir<.85)continue
        if((n.x-car.x)**2+(n.z-a.laneZ)**2>3.4**2||onCrossing(n.x,n.z))continue
        if(clear&&!clear(n,walkers))continue
        actor=n;generation=n.generation;start=seconds;dir=a.dir;best=d
      }
    }
    if(actor)for(let i=0;i<waiting.length;i++)waiting[i].car=null
    return actor
  }
  function glance(n,seconds,px,pz,driving,near){
    const d=(n.x-px)**2+(n.z-pz)**2
    if(n.generation!==generation||!ordinary(n)||near.length||d<(driving?1.7:.7)**2||
      d>4.5**2||Math.sin(n.course)*dir<.85||onCrossing(n.x,n.z)){
      actor=null
      return 0
    }
    return Math.sin(Math.PI*(seconds-start)/.6)
  }
  return {sample,glance}
}
