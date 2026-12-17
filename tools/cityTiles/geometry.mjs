// Offline equivalent of FutianBuildings(street) and FutianRoads(street).
// Positions stay in the already projected world frame expected by the facade shader.
import { BufferGeometry, Float32BufferAttribute } from 'three'
import osm from '../../src/sz/futian-osm.json' with { type: 'json' }
import poi from '../../src/sz/futian-poi.json' with { type: 'json' }
import { Y, isMajor } from '../../src/sz3/streetData.js'
import { mainShennan } from '../../src/sz3/avenue/axis.js'
import {asphaltPath,asphaltEnds} from '../../src/sz3/geo/fuhuaSurface.js'
import {streetPaint} from '../../src/sz3/geo/streetPaint.js'
import { resolveLandmarkHeights } from '../../src/sz3/geo/landmarkHeights.js'
import { clipFacadeEdges, buildFacadeGeometry } from '../../src/sz3/geo/facadeEdges.js'
import { U_PER_METER as S, SCENE_BOUNDS as bounds } from '../../src/sz3/geo/scale.js'

export const TILE=500*S
export const BUCKETS=['glass','stone','sig','major','minor','walk','yellow']
const centroid=polygon=>{
  let x=0,z=0
  for(const p of polygon){ x+=p[0]; z+=p[1] }
  return [x/polygon.length*S,z/polygon.length*S]
}
function inBounds(polygon,pad=0){
  const [x,z]=centroid(polygon)
  return x>=bounds.xmin-pad && x<=bounds.xmax+pad && z>=bounds.zmin-pad && z<=bounds.zmax+pad
}
function tileAt(tiles,ix,iz){
  const id=ix+'_'+iz
  let tile=tiles.get(id)
  if(!tile){
    tile={ix,iz,id,bounds:[ix*TILE,iz*TILE,(ix+1)*TILE,(iz+1)*TILE],
      buckets:{},crown:[],dash:[]}
    tiles.set(id,tile)
  }
  return tile
}

// Split ONCE per grid plane, and pass the exact same interpolant to both
// neighbours. Sorting edge ends also makes reverse-winding cuts identical.
function cut(points,axis,value){
  const left=[],right=[]
  let a=points.at(-1)
  for(const b of points){
    if((a[axis]-value)*(b[axis]-value)<0){
      const [lo,hi]=a[axis]<b[axis]?[a,b]:[b,a]
      const t=(value-lo[axis])/(hi[axis]-lo[axis])
      const p=lo.map((v,i)=>i===axis?value:Math.fround(v+(hi[i]-v)*t))
      left.push(p);right.push(p)
    }
    if(b[axis]<=value)left.push(b)
    if(b[axis]>=value)right.push(b)
    a=b
  }
  return [left,right]
}

// If a whole wall lies on a grid plane, only the tile on the positive
// side owns that wall. No cap or synthetic wall is inserted at a cut.
export function partition(tiles,bucket,mask,points,ix=null){
  const axis=ix===null?0:2
  let lo=Infinity,hi=-Infinity
  for(const p of points){lo=Math.min(lo,p[axis]);hi=Math.max(hi,p[axis])}
  for(let i=Math.floor(lo/TILE);;i++){
    const edge=(i+1)*TILE
    let part=points
    if(hi>edge) [part,points]=cut(points,axis,edge)
    if(part.length>=3){
      if(ix===null) partition(tiles,bucket,mask,part,i)
      else {
        const a=part[0]
        for(let j=2;j<part.length;j++){
          const b=part[j-1],c=part[j]
          const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
          const ex=c[0]-a[0],ey=c[1]-a[1],ez=c[2]-a[2]
          if(dx*ez===dz*ex && dx*ey===dy*ex && dy*ez===dz*ey)continue
          const {buckets}=tileAt(tiles,ix,i)
          const list=buckets[bucket]??=[]
          list.push({a,b,c,mask})
        }
      }
    }
    if(hi<=edge)break
  }
}

function vertex(g,i,facade){
  const {position:p,normal:n,uv}=g.attributes
  const v=[p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i),uv.getX(i),uv.getY(i)]
  if(facade)v.push(...facade)
  return v
}

function buildings(tiles,stats){
  const raw=resolveLandmarkHeights(osm.buildings,poi.buildings)
    .filter(b=>b.h*S>=.6 && inBounds(b.p) && b.n!=='皇庭广场')
  // A tower at L2 must not lose the podium supporting it. Decide by building
  // before partitioning, so a change of detail never severs the support.
  const bases=new Set(raw.filter(b=>b.h>60 && b.parentIndex!=null && b.parentIndex>=0)
    .map(b=>b.parentIndex))
  for(const b of clipFacadeEdges(raw)){
    const g=buildFacadeGeometry(b,S)
    const h=b.h*S,count=g.attributes.position.count
    if(!count){g.dispose();continue}
    const bucket=b.h>150 || (b.n && b.h>80)?'sig':b.h>60?'glass':'stone'
    const seed=Math.abs(b.p[0][0]*13.7+b.p[0][1]*7.3)%100/100
    const facade=[bucket==='stone'?0:1,Math.fround(seed),0,Math.fround(1/h)]
    const skyline=b.h>60 || bases.has(b.sourceIndex)
    for(let i=0;i<count;i+=3){
      const a=vertex(g,i,facade)
      // The bottom at ground level is invisible from a street camera.
      // Keep exposed undersides on every raised slab.
      const mask=a[4]<0 && b.baseM===0?1:skyline?7:3
      partition(tiles,bucket,mask,[a,vertex(g,i+1,facade),vertex(g,i+2,facade)])
    }
    if(b.crown!==false && h>20){
      const [x,z]=centroid(b.p)
      tileAt(tiles,Math.floor(x/TILE),Math.floor(z/TILE)).crown.push([x,h,z])
      stats.crowns++
    }
    stats.buildings++
    stats.buildingTriangles+=count/3
    g.dispose()
  }
}

// Reproduce the original ribbon's normal averaging and cumulative arc-length
// UVs BEFORE clipping; restarting arc length at each tile would move the texture.
function ribbon(tiles,bucket,path,width,y,scale=.18,offset=0,ends){
  const positions=[],uv=[],idx=[],directions=[]
  for(let i=1;i<path.length;i++){
    const x=path[i][0]-path[i-1][0], z=path[i][1]-path[i-1][1]
    const length=Math.hypot(x,z)||1
    directions.push([x/length,z/length])
  }
  let arc=0
  for(let i=0;i<path.length;i++){
    const [x,z]=path[i]
    const seam=i===0?ends?.first:i===path.length-1?ends?.last:null
    let [tx,tz]=seam??directions[i]??directions.at(-1)
    if(i>0 && i<path.length-1){
      tx+=directions[i-1][0];tz+=directions[i-1][1]
      const length=Math.hypot(tx,tz)||1
      tx/=length;tz/=length
    }
    const cx=x-tz*offset,cz=z+tx*offset
    positions.push(cx-tz*width/2,y,cz+tx*width/2,cx+tz*width/2,y,cz-tx*width/2)
    if(i){
      arc+=Math.hypot(x-path[i-1][0],z-path[i-1][1])
      const a=2*i-2
      idx.push(a,a+2,a+1,a+1,a+2,a+3)
    }
    uv.push(0,arc*scale,1,arc*scale)
  }
  const geo=new BufferGeometry()
  geo.setAttribute('position',new Float32BufferAttribute(positions,3))
  geo.setAttribute('uv',new Float32BufferAttribute(uv,2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  const vertices=Array.from({length:path.length*2},(_,i)=>vertex(geo,i))
  const mask=bucket==='major'||bucket==='minor'?3:1
  for(let i=0;i<idx.length;i+=3)
    partition(tiles,bucket,mask,[vertices[idx[i]],vertices[idx[i+1]],vertices[idx[i+2]]])
  geo.dispose()
  return idx.length/3
}

function roads(tiles,stats){
  for(const road of osm.roads) {
    if(road.tunnel||road.layer<0||road.p.length<2 || mainShennan(road) || !inBounds(road.p,30))continue
    const p=road.p.map(([x,z])=>[x*S,z*S])
    const w=Math.max(1.2,road.w*S),major=isMajor(road)
    stats.roads++
    const surface=asphaltPath(road.n,w,p)
    if(surface)stats.roadTriangles+=ribbon(tiles,major?'major':'minor',surface,w,major?Y.major:Y.minor,.18,0,asphaltEnds(road.n,w,surface))
    if(!major)continue
    const {lines,dashes}=streetPaint(road,p,w)
    for(const strip of lines)
      stats.roadTriangles+=ribbon(tiles,'yellow',strip,.048,Y.marking,.001)
    for(const {x,z,yaw} of dashes){
      tileAt(tiles,Math.floor(x/TILE),Math.floor(z/TILE)).dash.push([x,Y.marking,z,yaw])
      stats.dashes++
    }
  }
  const paint=streetPaint()
  for(const strip of paint.lines)stats.roadTriangles+=ribbon(tiles,'yellow',strip,.048,Y.marking,.001)
  for(const {x,z,yaw} of paint.dashes){
    tileAt(tiles,Math.floor(x/TILE),Math.floor(z/TILE)).dash.push([x,Y.marking,z,yaw])
    stats.dashes++
  }
}

export function cityGeometry(){
  const tiles=new Map()
  const stats={buildings:0,buildingTriangles:0,roads:0,roadTriangles:0,crowns:0,dashes:0}
  buildings(tiles,stats)
  roads(tiles,stats)
  return {tiles,stats}
}
