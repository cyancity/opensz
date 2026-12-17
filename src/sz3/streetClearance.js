import { U_PER_METER } from './geo/scale.js'
import {junctionRadius,junctionClearance,roadZones,withinDisk} from './geo/junctionZones.js'

// Local OSM extents in metres, rounded outwards. The expanded boxes are a
// broad-phase test for the old (lower) pavement ribbons in both city builders.
// Street.jsx owns both sides here. Only actual road segments clip that paving.
const bounds=[
  [-945,-511,1118,-417], // 福华路双幅 20 m 路带，东侧窄路单独处理
  [825,-545,855,-360],   // 彩田路，仅福华路口两侧已核对的地面段
  [-995,-227,856,-184],   // 福华三路
  [-147,-670,-132,142],  // 中心四路
  [-389,-1984,-329,1651], // 益田路
  [311,-1997,631,1337],   // 金田路
]

export function replacedSidewalk(road) {
  if (road.tunnel || road.layer<0) return true
  const pad=road.w/2+30 // sidewalk offset + half strip + widest reserved road half
  for(let i=1;i<road.p.length;i++){
    const [x,z]=road.p[i-1],[u,v]=road.p[i]
    for(const [x0,z0,x1,z1] of bounds) {
      if(Math.min(x,u)<=x1+pad && Math.max(x,u)>=x0-pad &&
        Math.min(z,v)<=z1+pad && Math.max(z,v)>=z0-pad)return true
    }
  }
  return false
}

// These roads use the original per-carriageway asphalt width from the city
// builder. Keep the existing random samples on the remaining sidewalk, even
// when one road is represented by two independent, opposite polylines.
const reserved=new Set(['福华三路','中心四路','益田路','金田路'])
const span=16
const cell=v=>Math.floor(v/span)
const key=(i,j)=>i*4096+j

// Intersection of a moving point P + tD with a one-dimensional slab.
function restrict(clip,p,d,min,max){
  if(Math.abs(d)<1e-10) return p>=min && p<=max
  const a=(min-p)/d,b=(max-p)/d
  clip[0]=Math.max(clip[0],Math.min(a,b))
  clip[1]=Math.min(clip[1],Math.max(a,b))
  return clip[1]>clip[0]
}

export function indexCarriageways(roads){
  const grid=new Map()
  function put(x,z,u,v,r,zone){
    const len=Math.hypot(u-x,v-z)
    if(len<1e-6)return
    const item={x,z,tx:(u-x)/len,tz:(v-z)/len,len,r,zone}
    for(let i=cell(Math.min(x,u)-r);i<=cell(Math.max(x,u)+r);i++)
      for(let j=cell(Math.min(z,v)-r);j<=cell(Math.max(z,v)+r);j++){
        const id=key(i,j)
        if(!grid.has(id))grid.set(id,[])
        grid.get(id).push(item)
      }
  }
  for(const {name,pts,w,oneway,raised,t} of roads){
    const caitian=name==='彩田路' && w===28*U_PER_METER
    const local=!reserved.has(name)&&!(name==='福华路'&&w===20*U_PER_METER)
    const areas=local?roadZones(name,w,oneway,raised,t,pts):null
    if(local&&!caitian&&!areas.length)continue
    const r=w/2
    for(let k=1;k<pts.length;k++){
      let [x,z]=pts[k-1],[u,v]=pts[k]
      if(areas)for(const zone of areas){
        const dx=u-x,dz=v-z,cut=withinDisk(zone,junctionRadius+r,x,z,dx,dz)
        if(cut)put(x+cut[0]*dx,z+cut[0]*dz,x+cut[1]*dx,z+cut[1]*dz,r,zone)
      }
      if(caitian){
        const clip=[0,1],dx=u-x,dz=v-z
        if(!restrict(clip,z,dz,-545*U_PER_METER,-360*U_PER_METER))continue
        u=x+clip[1]*dx;v=z+clip[1]*dz
        x+=clip[0]*dx;z+=clip[0]*dz
      }
      if(!areas||caitian)put(x,z,u,v,r,null)
    }
  }

  // Include the rounded ends at a junction to cover the lamp base or trunk.
  function blocks(x,z,radius){
    for(let i=cell(x-radius);i<=cell(x+radius);i++)
      for(let j=cell(z-radius);j<=cell(z+radius);j++){
        const items=grid.get(key(i,j))
        if(!items)continue
        for(const s of items){
          if(s.zone&&(x-s.zone.x)**2+(z-s.zone.z)**2>(junctionClearance-radius)**2)continue
          const a=x-s.x,b=z-s.z,t=Math.max(0,Math.min(s.len,a*s.tx+b*s.tz))
          if((a-t*s.tx)**2+(b-t*s.tz)**2<=(s.r+radius)**2) return true
        }
      }
    return false
  }

  // Clip each strip in the road segment's own coordinates, including the
  // projection of its half-width. A crossing meets the kerb, while a strip
  // parallel to the carriageway keeps its entire width outside the asphalt.
  function split(pts,half){
    const runs=[]
    let run=null
    // An offset on a short corner (e.g. Hongli at Yitian) can briefly
    // reverse. Averaging those two opposite tangents swings the kerb 90°.
    let prevX=0,prevZ=0
    for(let k=1;k<pts.length;k++){
      const [x,z]=pts[k-1],[u,v]=pts[k],dx=u-x,dz=v-z,len=Math.hypot(dx,dz)
      if(len<1e-6) continue
      if((dx*prevX+dz*prevZ)/len<-.97)run=null
      prevX=dx/len
      prevZ=dz/len
      const pad=half+.05, nearby=new Set()
      for(let i=cell(Math.min(x,u)-pad);i<=cell(Math.max(x,u)+pad);i++)
        for(let j=cell(Math.min(z,v)-pad);j<=cell(Math.max(z,v)+pad);j++){
          const items=grid.get(key(i,j))
          if(items) for(const s of items) nearby.add(s)
        }
      const cuts=[]
      let inside
      function trim(left,right){
        if(inside){left=Math.max(left,inside[0]);right=Math.min(right,inside[1])}
        if(right>left)cuts.push([left,right])
      }
      // At bends and road ends, project each rounded end cap onto the
      // sidewalk. Only the part of its normal distance beyond the paving
      // width has to be covered by the end cap's radius.
      function cap(a,b,r){
        const lateral=Math.max(0,Math.abs(a*dz-b*dx)/len-half)
        if(lateral>=r)return
        const center=-(a*dx+b*dz)/len
        const chord=Math.sqrt(r*r-lateral*lateral)
        if(center+chord<=0 || center-chord>=len)return
        trim(Math.max(0,(center-chord)/len),Math.min(1,(center+chord)/len))
      }
      for(const s of nearby){
        inside=s.zone?withinDisk(s.zone,junctionRadius-half,x,z,dx,dz):null
        if(s.zone&&!inside)continue
        const along=dx*s.tx+dz*s.tz,across=dz*s.tx-dx*s.tz
        const a=x-s.x,b=z-s.z,clip=[0,1]
        const end=half*Math.abs(across)/len+.025
        const side=s.r+half*Math.abs(along)/len+.025
        if(restrict(clip,b*s.tx-a*s.tz,across,-side,side) &&
           restrict(clip,a*s.tx+b*s.tz,along,-end,s.len+end))trim(clip[0],clip[1])
        cap(a,b,s.r+.025)
        cap(a-s.len*s.tx,b-s.len*s.tz,s.r+.025)
      }
      const point=t=>[x+t*dx,z+t*dz]
      function keep(a,b){
        if((b-a)*len<1e-5) return
        if(!run){run=[point(a)];runs.push(run)}
        run.push(point(b))
      }
      let start=0
      for(const [a,b] of cuts.sort((p,q)=>p[0]-q[0])){
        if(a>start) keep(start,a)
        start=Math.max(start,b)
        run=null
      }
      if(start<1) keep(start,1)
    }
    // Omit tiny islands shorter than the kerb itself.
    return runs.filter(p=>p.length>2 || Math.hypot(p[0][0]-p[1][0],p[0][1]-p[1][1])>=.26)
  }
  return {blocks,split}
}
