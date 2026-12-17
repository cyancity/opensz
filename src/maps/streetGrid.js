// Rebuild after editing the original terrain, roads, or open zones.
import {onVerifiedWalk} from './verifiedFootways.js'
import data from './streetGrid.json' with {type:'json'}
export const {N,CZ0,HZ,XMIN,ZMIN,ZMAX,RIVERS,BRIDGE_LIST}=data
export const columns=N+(data.east?.columns||0)
export const XMAX=data.east?.xmax??data.XMAX
export const CX0=(XMIN+XMAX)*.5, HX=(XMAX-XMIN)*.5
export const cellWidth=2*data.HX/N,cellDepth=2*HZ/N
export const RIVER=[],BRIDGES=[]
const decode=value=>Uint8Array.from(atob(value),char=>char.charCodeAt(0))
const masks=decode(data.masks)
const extension=data.east&&decode(data.east.masks)
const clamp=(i,n)=>Math.max(0,Math.min(n-1,Math.floor(i)))
function flags(x,z){
  const east=extension&&x>=data.XMAX
  const width=east?data.east.columns:N, origin=east?data.XMAX:XMIN
  const bytes=east?extension:masks
  const k=clamp((z-ZMIN)/cellDepth,N)*width+clamp((x-origin)/cellWidth,width)
  return bytes[k>>2]>>((k&3)*2)
}
export function walkable(x,z){
  const mask=flags(x,z)
  return !!(mask&1) || (mask&2 ? onVerifiedWalk(x,z) : inWetSpan(x,z))
}
export const streetTerrain=(x,z)=>!!(flags(x,z)&2)||inWetSpan(x,z)

// Shennan has a continuous, separately built road. These are the only
// rectangular spans with side parapets. Keep the grid independent of OSM
// rendering code and leave the packed terrain and its cell centres intact.
export const parapet=Object.freeze({inset:.08,width:.12,height:.35})
export const riverSpans=BRIDGE_LIST.filter(b=>!b.road.startsWith('深南大道'))
  .map(({x,z,len,w,yaw,road,river})=>({
    x,z,len,w,yaw,road,river,c:Math.cos(yaw),s:Math.sin(yaw),
    inside:w/2-parapet.inset-parapet.width/2,
  }))

// Coarse water cells can clip a diagonal bridge even when the cell centre
// is well outside it. Test the actual footprint, never grant a whole cell.
const wetCells=new Map()
for(const b of riverSpans){
  const dx=Math.abs(b.c)*b.inside+Math.abs(b.s)*b.len/2
  const dz=Math.abs(b.s)*b.inside+Math.abs(b.c)*b.len/2
  for(let i=Math.floor((b.x-dx-XMIN)/cellWidth);i<=(b.x+dx-XMIN)/cellWidth;i++){
    for(let j=Math.floor((b.z-dz-ZMIN)/cellDepth);j<=(b.z+dz-ZMIN)/cellDepth;j++){
      const x=XMIN+(i+.5)*cellWidth,z=ZMIN+(j+.5)*cellDepth
      if(flags(x,z)&2)continue
      const key=j*columns+i
      if(!wetCells.has(key))wetCells.set(key,[])
      wetCells.get(key).push(b)
    }
  }
}
function inside(b,x,z){
  const dx=x-b.x,dz=z-b.z
  return Math.abs(dx*b.s+dz*b.c)<=b.len/2&&Math.abs(dx*b.c-dz*b.s)<b.inside
}
function inWetSpan(x,z){
  const i=Math.floor((x-XMIN)/cellWidth),j=Math.floor((z-ZMIN)/cellDepth)
  const spans=wetCells.get(j*columns+i)
  if(spans)for(const b of spans)if(inside(b,x,z))return true
  return false
}

// A route may traverse the dry corner of an otherwise wet tile. The deck is
// convex, so both clipped endpoints must be inside the *same* pair of rails.
export function clearTerrainCell(i,j,x,z,u,v,start,end){
  if(flags(XMIN+(i+.5)*cellWidth,ZMIN+(j+.5)*cellDepth)&2)return true
  const spans=wetCells.get(j*columns+i)
  if(!spans)return false
  const dx=u-x,dz=v-z
  for(const b of spans)if(inside(b,x+dx*start,z+dz*start)&&inside(b,x+dx*end,z+dz*end))return true
  return false
}
