// Decorative surfaces only. Source road data is in scene units except for
// CoreStreets (metres). These are illustrative utility covers, not surveyed POIs.
import { ALL_ROADS, INTERSECTIONS, Y, sampleAlong } from '../../streetData.js'
import {
  START, END, AXES, EDGE, LANE, ROAD_Y, WALK_Y, roadZ, slopeAt,
  junctionAt, turnAt, onAvenue,
} from '../../avenue/axis.js'
import { avenueBeds } from '../../collision/avenueLayout.js'
import {
  WEST, EAST, NORTH, SOUTH, ROAD, PAINT, LANES, laneOffset, medianZ, junctions,
  arms, armPoint, depth, crossingDepth,
} from '../CoreStreets/layout.js'
import { seeded } from '../../avenue/streetKit.js'

const LIFT=.0012 // 普通分片与深南大道仍抬高 6 mm。
// 会展片区的磨损与井盖处于沥青和漆面正中，分别留出 3 mm。
const CORE_LIFT=(PAINT-ROAD)/2/5
const directions=[-1,1]
const signs=['rain','sewer']
const wear=['resurface','repair','seal','crack','oil','scuff']

// Each candidate has an independent, repeatable finish. Patch lengths are
// constrained by the minimum carriageway bend, widths by lane paint.
function stamp(emit,name,x,y,z,angle,rnd,lift=LIFT) {
  let length,width,alpha=1
  switch(name) {
    case 'rain':
    case 'sewer':
      length=width=.204
      angle+=(rnd()-.5)*.68
      break
    case 'grate':
      length=.169; width=.084
      break
    case 'crack':
    case 'seal':
      length=.68+rnd()*.44; width=.34+rnd()*.1
      alpha=.58+rnd()*.29
      break
    case 'oil':
      length=.25+rnd()*.34; width=.18+rnd()*.08
      alpha=.49+rnd()*.41
      break
    case 'scuff':
      length=1.19+rnd()*.68; width=.443
      alpha=.5+rnd()*.42
      break
    default:
      length=.72+rnd()*.64; width=.28+rnd()*.16
      alpha=.58+rnd()*.38
  }
  if((name==='crack'||name==='seal') && x%2<0)angle+=Math.PI
  const u=Math.cos(angle)*.5, v=Math.sin(angle)*.5
  const p=(i,j)=>[x+i*length*u-j*width*v,y+lift,z+i*length*v+j*width*u]
  emit(name,[p(-1,-1),p(-1,1),p(1,1),p(1,-1)],alpha)
}

// Six granite blocks per existing 7.2m kerb module. The slotted grate is
// part of the cap and front textures, so the white edge stripe stays whole.
function kerbs(emit,d) {
  const axis=AXES[d>0?1:0]
  let i=0
  for(const {x,hasOuter} of avenueBeds(d)) {
    if(!hasOuter || x+.72>END) continue
    const drain=Math.round((x-START-1)/1.44)%4===(d>0?0:2)
    const left=x-.72,right=x+.72
    while(i<axis.length && axis[i][0]<left+.001) i++
    // Preserve UV distances through the short sections joining two tangents.
    let a=left
    for(let k=i;a<right-.001;k++){
      const b=axis[k]?.[0]<right-.001?axis[k][0]:right
      const m=d>0?a:b, n=d>0?b:a
      const top=WALK_Y+.003+LIFT, base=ROAD_Y+.0003
      const at=(t,l,h)=>[t,h,roadZ(t,d)+d*(EDGE-l)]
      const u=t=>d>0?(t-left)/1.44:(right-t)/1.44
      emit(drain?'inlet':'cap',[
        at(m,.047,top),at(m,-.044,top),at(n,-.044,top),at(n,.047,top),
      ],.94,u(m),u(n))
      emit(drain?'slot':'face',[
        at(n,.047,top),at(n,.047,base),at(m,.047,base),at(m,.047,top),
      ],1,1-u(n),1-u(m))
      emit('gutter',[
        at(m,.078,base),at(m,.047,base),at(n,.047,base),at(n,.078,base),
      ],.87,u(m),u(n))
      a=b
    }
  }
}

function avenue(emit,d) {
  const rnd=seeded(771+d)
  kerbs(emit,d)
  for(let i=0; ;i++) {
    const u=START+(d>0?1:6)+10.5*i
    if(u>END) break
    for(let j=0;j<3;j++) {
      const x=u+3.5*j+(rnd()-.5)*1.55
      if(x>END-1 || x<START+1 || junctionAt(x,4.1)) continue
      const lane=j?Math.floor(rnd()*4):i%3===0?1:3
      const z=roadZ(x,d)+d*((lane-1.5)*LANE+(rnd()-.5)*.126)
      if(turnAt(x,z,.9)) continue
      const type=j?wear[Math.floor(rnd()*wear.length)]:signs[i%2]
      stamp(emit,type,x,ROAD_Y,z,Math.atan(slopeAt(x,d)),rnd)
    }
  }
}

function core(emit,d) {
  const rnd=seeded(1957+d)
  for(let i=0;;i++){
    const x=WEST+10+i*15+(d+.5)*4+(rnd()-.5)*5
    if(x>EAST-6) break
    // Keep both stop approaches, the unmarked T arms, and the skew crossing
    // at the eastern junction completely clear of utility and wear decals.
    if(junctions.some(j=>j.signal?
      x>j.signal.west-16 && x<j.signal.east+16:Math.abs(x-j.x)<j.half+5)) continue
    const lane=i%4===0?LANES-1:Math.floor(rnd()*LANES)
    const z=medianZ(x)+d*(laneOffset(lane)+(rnd()-.5)*.55)
    const type=i%4===0?signs[(i/4)%2]:wear[Math.floor(rnd()*wear.length)]
    stamp(emit,type,x/5,ROAD/5,z/5,Math.atan((medianZ(x+2)-medianZ(x-2))/4),rnd,CORE_LIFT)
  }
  // CoreStreets already models its own grates and kerbs. Only add covers on
  // branch arms away from the crossings, arrows and existing gutters.
  for(const j of arms(d)) {
    let i=0
    for(let t=crossingDepth(j,d)+19;t<depth(j,d)-7;t+=24){
      const off=j.half>5?4.35:1.83
      const [x,z]=armPoint(j,d,t,(i%2?1:-1)*off)
      const [u,v]=armPoint(j,d,t+1,(i%2?1:-1)*off)
      const type=i%2?wear[Math.floor(rnd()*wear.length)]:signs[(i/2)%2]
      stamp(emit,type,x/5,ROAD/5,z/5,Math.atan2(v-z,u-x),rnd,CORE_LIFT)
      i++
    }
  }
}

// The original OSM ribbons draw their centre stripe at 0 and dashed lines
// at +/-2.2u. Do not resample the detailed corridors or their intersections.
function ribbons(emit) {
  const rnd=seeded(777)
  function permitted(x,z) {
    if(x*5>WEST-6 && x*5<EAST+6 && z*5>NORTH-6 && z*5<SOUTH+6) return false
    if(onAvenue(x,z,3.2) || turnAt(x,z,1)) return false
    return !INTERSECTIONS.some(p=>Math.abs(x-p.x)<6 && Math.abs(z-p.z)<6)
  }
  for(const r of ALL_ROADS) {
    if(!r.name || r.name==='深南大道' || r.w<1.55) continue
    const spacing=r.major?8.6:13.4
    const y=r.major?Y.major:Y.minor
    let i=0
    for(const p of sampleAlong(r.pts,spacing,{start:2.3+rnd()*4})){
      const a=r.pts[p.seg], b=r.pts[p.seg+1]
      const clearance=Math.min(p.t,1-p.t)*Math.hypot(b[0]-a[0],b[1]-a[1])
      if(clearance<1 || !permitted(p.x,p.z)) continue
      const side=i%2?-1:1
      const angle=Math.PI/2-p.yaw
      const at=(type,off)=>{
        const x=p.x-side*off*Math.sin(angle),z=p.z+side*off*Math.cos(angle)
        if(permitted(x,z)) stamp(emit,type,x,y,z,angle,rnd)
      }
      const type=i%3?wear[Math.floor(rnd()*wear.length)]:signs[(i/3)%2]
      at(type,Math.min(1.53,r.w*.24))
      if(r.major && r.w>=3.2 && Math.abs(r.w/2-.11-2.2)>.18) at('grate',r.w/2-.11)
      i++
    }
  }
}

export function roadDetails() {
  const groups={avenue:[],other:[]}
  const collect=group=>(name,points,alpha,from=0,to=1)=>group.push({name,points,alpha,from,to})
  const main=collect(groups.avenue), other=collect(groups.other)
  for(const d of directions) {
    avenue(main,d)
    core(other,d)
  }
  ribbons(other)
  return groups
}
