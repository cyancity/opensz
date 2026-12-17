import { parapet, riverBridges } from '../geo/riverBridges.js'
import { STOPS, SHELTERS, ROAD_Y, WALK_Y, roadZ, slopeAt, onAvenue } from '../avenue/axis.js'
import { SIGNAL, streetSignals } from '../avenue/signalLayout.js'
import { avenueBeds, avenueLamps, avenueTrees, BRIDGES, gantryAt } from './avenueLayout.js'
import { canopy, directionPanels, endSeat, lampStyle, seating, signLayout, urban } from '../avenue/boulevardDetails.js'
import { streetFurniture } from './streetLayout.js'
import { ROAD_SIGNS_FIXED } from './roadSigns.js'
import { METRO_LAYOUT } from './metroLayout.js'
import { signalPoles } from '../geo/CoreStreets/layout.js'
import { crossingPosts, WALK_HEAD, WALK_POST } from '../avenue/crossingHeads.js'
import { avenueMount } from '../avenue/trafficSignals.js'

const sides = [-1, 1]
export { bridgeHeightAt } from '../geo/riverBridges.js'

export function addAvenue(grid) {
  for (const {x,z,yaw,base} of crossingPosts) {
    const {y,width,height,depth}=WALK_HEAD
    grid.pole(x,z,WALK_POST.radius,y-base)
    grid.box(x,z,width,depth,y+height/2-base,yaw,y-height/2-base)
  }
  for (const d of sides) {
    for (const stop of STOPS) {
      const gx = gantryAt(stop,d)
      const gz = roadZ(gx, d)
      const {width,height,depth,y,armStart,armEnd,post}=signLayout
      grid.pole(gx,gz+d*post,.047,2.01)
      for(const p of directionPanels(gx,d)) grid.box(gx,p.z,depth,width,y+height/2-ROAD_Y,0,y-height/2-ROAD_Y)
      for(const side of sides){
        const cy=y+side*.063-ROAD_Y
        grid.box(gx+d*.053,gz+d*(armStart+armEnd)/2,.067,armEnd-armStart,cy+.0235,0,cy-.0235)
      }
      const fx = stop.x + d*(stop.half - .94), fz = roadZ(fx, d)
      const mount=avenueMount, yBeam=mount.beamY-ROAD_Y
      grid.pole(fx, fz + d*1.77, .033, mount.top-WALK_Y)
      grid.box(fx, fz, .12, .59, 1.75, 0, 1.53)
      grid.box(fx, fz + d*mount.offset, mount.width, mount.span, yBeam+mount.height/2, 0, yBeam-mount.height/2)
    }
    // 与 Avenue 的每节绿篱共用中心和切线，避免在弯道折点把支撑面拉出模型。
    for (const {x,inner,hasInner,hedge,outer} of avenueBeds(d)) {
      if(!hasInner&&!hedge) continue
      const slope=slopeAt(x,d), yaw=-Math.atan(slope), width=1.444*Math.hypot(1,slope)
      if(hasInner) grid.box(x,inner,width,.44,.205,yaw).planting=true
      if(hedge) grid.box(x,outer,width,.26,.155,yaw).planting=true
    }
    for (const t of avenueTrees(d)) grid.pole(t.x, t.z, t.palm ? .047*t.k : .077, t.palm ? 2.1*t.k : 1.3).impactKind='tree'
    for (const { x, z } of avenueLamps(d)) {
      grid.pole(x, z, .033, 2.17)
      const shape=lampStyle(x)
      if (shape==='standard') grid.box(x, z - d*.46, .09, 1.04, 2.21, 0, 2.05)
      else if(shape==='fork') grid.box(x,z,.12,1.42,2.23,0,1.94)
      else grid.box(x,z,.93,.93,2.27,0,1.79)
    }
    for (const [sx] of SHELTERS) {
      const x = sx + d*2, z = roadZ(x,d) + d*3.08
      const a = -Math.atan(slopeAt(x,d))
      const local = (u,v,w,depth,h,base = 0) => Object.assign(grid.box(
        x + u*Math.cos(a) + v*Math.sin(a), z - u*Math.sin(a) + v*Math.cos(a), w, depth, h, a, base,
      ),{impactKind:'facility'})
      // 乘客可走到车站前排；靠背、长椅和玻璃挡板有各自的落地轮廓。
      local(0, .24*d, 3.54, .036, .61)
      for(const u of seating.positions) local(u,seating.offset*d,seating.width,seating.depth,seating.height)
      if(urban(x)) for(const side of sides)
        local(side*endSeat.u,endSeat.offset*d,endSeat.width,endSeat.depth,seating.height)
      for (const u of [-1.72, -.56, .56, 1.72]) {
        local(u, .23*d, .044, .05, .69)
      }
      const {width,depth,top,height,panelWidth,panelMiddle,panelHeight,panelFront}=canopy
      local(0,0,width,depth,top-WALK_Y,top-height-WALK_Y)
      local(0,-panelFront*d,panelWidth,.023,panelMiddle+panelHeight/2-WALK_Y,panelMiddle-panelHeight/2-WALK_Y)
    }
  }
  for (const x of BRIDGES) {
    const a = roadZ(x,-1) - 3.33, b = roadZ(x,1) + 3.33
    for (const z of [a,b]) grid.box(x, z, 1.17, .883, 2.04)
    grid.box(x, (a+b)/2, 1.39, b-a, 1.85, 0, 1.30)
  }
}

export function addStreet(grid) {
  const { trees, lamps } = streetFurniture()
  for (const {x,z,dir} of signalPoles) {
    grid.pole(x/5,z/5,.031,1.32)
    grid.box(x/5,(z-dir*6)/5,.044,2.44,1.32,0,1.26)
    grid.box(x/5,(z-dir*7.56)/5,.06,.48,1.26,0,1.08)
  }
  for (const t of trees) grid.pole(t.x, t.z, .065*t.s, .78*t.s).impactKind='tree'
  for (const l of lamps) grid.pole(l.x, l.z, .05, 1.5)
  for (const {x,z,yaw} of streetSignals) {
    const {radius,height,width,depth,boxH,motor,walk,walkW,walkH,walkD}=SIGNAL
    grid.pole(x,z,radius,height)
    grid.box(x,z,width,depth,motor+boxH/2,yaw,motor-boxH/2)
    grid.box(x,z,walkW,walkD,walk+walkH/2,yaw,walk-walkH/2)
  }
  for (const {x,z,name} of ROAD_SIGNS_FIXED) {
    if (name === '深南大道' || onAvenue(x,z,1.5)) continue
    grid.pole(x, z, .045, 2.6)
    grid.box(x, z, 2.4, .05, 2.6, 0, 2.1)
  }
  for (const {x,z,yaw,boardSide=1} of METRO_LAYOUT) {
    grid.box(x, z, 1.2, .8, .62, yaw)
    const px = x + boardSide*.95*Math.cos(yaw) + .5*Math.sin(yaw)
    const pz = z - boardSide*.95*Math.sin(yaw) + .5*Math.cos(yaw)
    grid.pole(px, pz, .03, .85)
    grid.box(px, pz, .05, 1.16, .935, yaw, .555)
  }
  // 河桥桥面已在 walkable 中开口，桥墩位于桥面下，不堵塞过河路线。
  for (const b of riverBridges) for (const d of sides) {
    const u = d*(b.w/2-parapet.inset)
    grid.box(b.x + b.c*u, b.z - b.s*u, parapet.width, b.len, parapet.height, b.yaw)
  }
}
