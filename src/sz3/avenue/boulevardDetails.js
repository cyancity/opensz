import { EDGE, LANE, ROAD_Y, SHELTERS, STOPS, roadZ, slopeAt } from './axis.js'

// Metres on the city signage drawings, converted to u for renderer + collision.
// The two panels use the existing cantilever; their lowest edge stays 6.75 m
// above the carriageway. The steel rails are behind, not inside, the signs.
export const signLayout={
  width:4/5, height:2.4/5, depth:.036,
  y:1.35+ROAD_Y+1.2/5, spacing:.87,
  post:1.79, armStart:-.93, armEnd:1.82,
}
export function directionPanels(x,d) {
  const z=roadZ(x,d)
  return [-1,1].map(side=>({
    x,z:z+d*side*signLayout.spacing*.5, side, yaw:-Math.PI/2*d,
  }))
}

const [xinzhou,yitian,jintian,caitian]=STOPS.slice(3)
export const urban=x=>x>xinzhou.x+xinzhou.half&&x<caitian.x-caitian.half
export const lampStyle=x=>!urban(x)?'standard':
  x>yitian.x+yitian.half&&x<jintian.x-jintian.half?'flower':'fork'

export const canopy={width:3.63,depth:.65,height:.038,top:.817,
  panelWidth:1.11,panelHeight:.2,panelMiddle:.73,panelFront:.329}
// 跳到座面后贴住后窗时，双脚仍在板条内。坐姿也读取同一偏移。
export const seating={positions:[-1.14,0,1.14],width:.61,depth:.092,
  offset:.117,height:.09,thickness:.009}
// 城区候车亭的端柱基座与外排座板齐平。仅占檐下两端，避开盲道和座前空间。
const inner=seating.positions.at(-1)+seating.width/2, outer=canopy.width/2-.02
export const endSeat={u:(inner+outer)/2,width:outer-inner,offset:.06,depth:.39}
export const platformHalf=canopy.width*.5+.055
export const bays=d=>SHELTERS.filter(([sx])=>urban(sx)).map(([sx,name])=>{
  const x=sx+d*2
  return {x,d,name,z:roadZ(x,d),a:x-2,b:x+2,yaw:-Math.atan(slopeAt(x,d))}
})

// The outer lane already has a continuous bus trajectory. Keep the yellow
// bay inside it, and interrupt the white edge line only within the bay.
export function clearOfBay(x,d,pad=0) {
  return !SHELTERS.some(([sx])=>urban(sx)&&Math.abs(x-(sx+d*2))<platformHalf+pad)
}
export const bayEdge=EDGE-.1
export const bayInside=LANE+.071
export const busTextOffset=(bayEdge+bayInside)/2

export function betweenBays(a,b,stops) {
  const spans=[]
  for (const stop of stops) {
    if(stop.b<=a || stop.a>=b) continue
    if(stop.a>a) spans.push([a,stop.a])
    a=Math.max(a,stop.b)
  }
  if(a<b) spans.push([a,b])
  return spans
}

export function bayPaint(bay) {
  const {x,d}=bay
  const spans=[]
  // Long yellow kerb and short broken line on the through-traffic side.
  spans.push([-2,2,bayEdge-.022,bayEdge+.022])
  for(let i=0;i<10;i++) {
    const a=-2+i*.42
    spans.push([a,Math.min(a+.22,2),bayInside-.019,bayInside+.019])
  }
  for(const side of [-1,1]) {
    const t=side*1.984
    spans.push([t-.016,t+.016,bayInside+.019,bayInside+.21])
    spans.push([t-.016,t+.016,bayEdge-.23,bayEdge-.022])
  }
  // Short transverse ticks on approach and departure, kept clear of the text.
  for(const side of [-1,1]) for(let i=0;i<3;i++){
    const t=side*(1.47+i*.136)
    spans.push([t-.032,t+.032,bayInside+.046,bayEdge-.052])
  }
  return spans.map(([a,b,m,n])=>d>0?{a:x+a,b:x+b,m,n}:{a:x-b,b:x-a,m,n})
}
