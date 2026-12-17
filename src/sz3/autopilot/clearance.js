import { drive } from '../../drive/store.js'
import { visitPedestriansIn, personRadius } from '../avatar/crowdMotion.js'
import { avenueHeight } from '../avenue/axis.js'
import { bridgeHeightAt, driveSweep } from '../collision/world.js'
import { CollisionGrid } from '../collision/grid.js'
import { prepareStreets } from '../roadRules/network.js'
import { crossCurb, prepareCurbs } from '../roadRules/curbs.js'
import { trafficNear, trafficCast, crossingGap, mergeGap, followsLeader } from './clearanceTraffic.js'

// x,z and geometry in u, s and public distances in metres. RoadSession uses
// a rectangle for pedestrian strikes. Static and traffic contacts use two
// different capsules. Keep physical reach even for a short hatchback.
const people = []
function addPerson(x, z, y) {
  if (Number.isFinite(y)) {
    const road = avenueHeight(x,z) || bridgeHeightAt(x,z) || .061
    if (y > road + .4 || y + .4 < road) return
  }
  people.push(x,z)
}

function nearbyPeople(x,z,r) {
  people.length = 0
  visitPedestriansIn(x-r,z-r,x+r,z+r,addPerson)
}

function walkers(x,z,tx,tz,width,span) {
  const r = personRadius
  let gap = Infinity
  for (let j=0; j<people.length; j+=2) {
    const dx=people[j]-x, dz=people[j+1]-z
    const side=Math.max(0,Math.abs(dx*tz-dz*tx)-width)
    if (side>r) continue
    const ahead=dx*tx+dz*tz
    if (ahead<0) continue
    const edge=ahead-Math.sqrt(r*r-side*side)
    if (edge<=span+1e-8) gap=Math.min(gap,edge)
  }
  return gap
}

function parkedNear(v,x,z,range) {
  let grid=null
  for (const p of drive.vehicles) {
    if (p===v) continue
    const px=p.x/5, pz=p.z/5
    if (Math.abs(px-x)>range || Math.abs(pz-z)>range) continue
    const bike=p.kind==='moto'
    grid ??= new CollisionGrid()
    grid.box(px,pz,bike ? .18 : .406,p.spec?.length/5 || (bike ? .46 : .97),1,p.yaw)
  }
  return grid
}

// SzDrive also gives physics.js a 2.5 m disc at every parked centre.
// Its side may reach farther than the visible body, even on a motorcycle.
function parkedContact(v,x,z,tx,tz,length) {
  const radius=(2.5+(v.kind==='moto' ? .8 : 1.2))/5
  let gap=Infinity
  for (const p of drive.vehicles) {
    if (p===v) continue
    const dx=p.x/5-x, dz=p.z/5-z, side=dx*tz-dz*tx
    if (Math.abs(side)>=radius) continue
    const ahead=dx*tx+dz*tz
    if (ahead<0) continue
    const contact=ahead-Math.sqrt(radius*radius-side*side)
    if (contact<=length) gap=Math.min(gap,contact)
  }
  return gap
}

function scan(q,x,z,tx,tz,length,start) {
  const {v,nose,reach,width,trafficR,limit}=q
  const room=limit-start
  // Extend each sweep to the leading end of the capsule, including on
  // short bend segments. Report bumper travel, never the cast centre.
  const span=Math.min(length+reach,room)
  const endX=x+tx*span, endZ=z+tz*span
  const t=driveSweep(x,z,endX,endZ,width)
  let edge=t<1 ? t*span+width : Infinity
  const curb=crossCurb({prevX:x,prevZ:z,x:x+tx*length,z:z+tz*length})
  if (curb?.barrier) edge=Math.min(edge,curb.t*length)
  edge=Math.min(edge,walkers(x,z,tx,tz,width,span))
  if (q.parked) {
    const travel=parkedContact(v,x,z,tx,tz,length)
    q.best=Math.min(q.best,Math.max(0,start+travel))
    edge=Math.min(edge,trafficCast(q.parked,x,z,tx,tz,width,span)+width)
  }
  const trafficEdge=trafficCast(q.flow?.grid,x,z,tx,tz,trafficR,span)+trafficR
  if (trafficEdge<edge && trafficEdge<=span+1e-8)
    q.trafficGap=Math.min(q.trafficGap,start+trafficEdge-nose)
  edge=Math.min(edge,trafficEdge)
  q.best=Math.min(q.best,crossingGap(q,x,z,tx,tz,length,start),mergeGap(q,x,z,tx,tz,length,start))
  if (edge<=span+1e-8) {
    const station=start+edge
    q.best=Math.min(q.best,station<=reach ? 0 : station-nose)
  }
}

function firstSegment(points,s) {
  let lo=0,hi=points.length-1
  while (lo+1<hi) {
    const mid=(lo+hi)>>>1
    if (points[mid].s<=s) lo=mid
    else hi=mid
  }
  return lo
}

/**
 * v: current physics state (m, yaw in radians). points: graph polyline
 * [{x,z,s}] in u with increasing cumulative metres. s and lookAheadM are
 * measured from the vehicle centre. Return free metres from the front,
 * zero for immediate danger, Infinity for an unobstructed window.
 * Recheck every step. Includes imminent cross-traffic at current speeds.
 * Braking margins belong to the follower. No writes to plans or actors.
 */
export function clearance(v,points,s,lookAheadM,feedback) {
  if (feedback) feedback.following=false
  if (!v || !points?.length || points.length<2 || !(lookAheadM>0) ||
      !Number.isFinite(v.x+v.z+v.yaw+s)) return Infinity
  s=Math.max(s,points[0].s)
  const end=Math.min(s+lookAheadM,points.at(-1).s)
  if (!(end>s) || !Number.isFinite(end)) return Infinity
  prepareStreets()
  prepareCurbs()
  const bike=v.kind==='moto', x=v.x/5, z=v.z/5
  const nose=v.spec?.length/10 || (bike ? .235 : .46)
  const reach=Math.max(nose,bike ? .235 : .465)
  // At the last route point the front still projects beyond the centre.
  const limit=Math.min(lookAheadM/5,(end-s)/5+reach)
  const q={
    v,limit,nose,reach,best:Infinity,trafficGap:Infinity,
    width:bike ? .09 : .188, trafficR:bike ? .095 : .199,
    parked:parkedNear(v,x,z,limit+2),flow:trafficNear(x,z,limit),
  }
  nearbyPeople(x,z,limit+1)
  // Catch a real nose outside the lane before steering brings it back.
  const near=Math.min((end-s)/5,Math.max(.35,(v.speed||0)*.05))
  scan(q,x,z,Math.sin(v.yaw),Math.cos(v.yaw),near,0)
  if (q.best===0) return 0

  let i=firstSegment(points,s)
  const a=points[i],b=points[i+1],t=(s-a.s)/(b.s-a.s)
  const ex=x-a.x-(b.x-a.x)*t, ez=z-a.z-(b.z-a.z)*t
  let px=x,pz=z,at=s
  // Blend lateral error away over the first five metres, never draw a
  // chord straight to the horizon. A long first edge needs a split too.
  const merge=s+5
  while (i+1<points.length && at<end && (at-s)/5<q.best+q.nose) {
    const u=points[i],w=points[i+1]
    if (w.s<=at) { i++; continue }
    const next=Math.min(end,w.s,at<merge?merge:end)
    const f=(next-u.s)/(w.s-u.s), blend=Math.max(0,(merge-next)/5)
    const nx=u.x+(w.x-u.x)*f+ex*blend, nz=u.z+(w.z-u.z)*f+ez*blend
    const dx=nx-px,dz=nz-pz,len=Math.hypot(dx,dz)
    if (len>1e-9) scan(q,px,pz,dx/len,dz/len,len,(at-s)/5)
    if (w.s===next) i++
    px=nx; pz=nz; at=next
  }
  if (feedback) feedback.following=followsLeader(q)
  return q.best*5
}
