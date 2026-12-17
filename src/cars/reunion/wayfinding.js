import {terraceAction,terraceMove} from '../terrace.js'
import {bearing,distance,walkable} from './places.js'

// A bearing to a waypoint is only useful when the player can walk that
// line. Probe the same substeps and barriers as WASD, without moving them.
const free={paid:false}, paid={paid:true}
const access=pass=>pass?.paid===true?paid:free
const wide=(p,friends)=>friends.every(f=>distance(p,f.state)>=.8)
export function clearPath(a,b,pass){
  const p={x:a.x,z:a.z}
  terraceMove(p,b.x-a.x,b.z-a.z,access(pass))
  return distance(p,b)<1e-6
}

// Direct approaches need no grid. For obstructed goals build a small,
// roof-only grid on demand. No peer IDs, positions or movement inputs live
// in the graph. Keep one reverse breadth-first search per access level.
// Only the long aisles need nodes. The first and last metres are connected
// directly to the player's true position and the exact interaction spot.
const unit=1.5, radiusX=14, radiusZ=10
const width=radiusX*2+1, height=radiusZ*2+1
const cells=width*height
const graphs=new Map()

function makeGrid(pass){
  const points=Array(cells), links=Array.from({length:cells},()=>[])
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const k=j*width+i
    const p={x:(i-radiusX)*unit,z:(j-radiusZ)*unit}
    if(!walkable(p,pass))continue
    points[k]=p
    for(const n of [i?k-1:-1,k-width]){
      if(!points[n]||!clearPath(points[n],p,pass))continue
      links[n].push(k)
      links[k].push(n)
    }
  }
  const parent=new Int16Array(cells), queue=new Int16Array(cells)
  function near(p,allowed){
    const column=Math.round(p.x/unit)+radiusX, row=Math.round(p.z/unit)+radiusZ
    let best=-1, gap=Infinity
    for(let j=Math.max(0,row-2);j<=Math.min(row+2,height-1);j++){
      for(let i=Math.max(0,column-2);i<=Math.min(column+2,width-1);i++){
        const k=j*width+i, q=points[k]
        if(!q||!allowed(k))continue
        const d=distance(p,q)
        if(d<gap&&clearPath(p,q,pass)){gap=d;best=k}
      }
    }
    return best
  }
  let destination=-1
  return (from,to)=>{
    const end=near(to,()=>true)
    if(end<0)return null
    if(destination!==end){
      destination=end
      parent.fill(-1)
      parent[end]=end
      queue[0]=end
      let size=1
      for(let i=0;i<size;i++){
        const k=queue[i]
        for(const n of links[k])if(parent[n]===-1){
          parent[n]=k
          queue[size++]=n
        }
      }
    }
    let k=near(from,i=>parent[i]!==-1)
    if(k<0)return null
    const steps=[points[k]]
    while(k!==end){k=parent[k];steps.push(points[k])}
    steps.push(to)
    // Remove grid zigzags. Every segment is checked in walking direction.
    const result=[]
    let a=from
    for(let i=0;i<steps.length;){
      let j=steps.length-1
      while(j>=i&&!clearPath(a,steps[j],pass))j--
      if(j<i)return null
      a=steps[j]
      result.push({...a})
      i=j+1
    }
    return result
  }
}

export function approach(from,to,pass){
  const ticket=access(pass)
  if(!walkable(from,ticket)||!walkable(to,ticket))return null
  if(clearPath(from,to,ticket))return [to]
  if(!graphs.has(ticket))graphs.set(ticket,makeGrid(ticket))
  return graphs.get(ticket)(from,to)
}

export function directions(walk,point,pass){
  const route=approach(walk,point,pass)
  if(!route)return null
  const length=route.reduce((sum,p,i)=>sum+distance(i?route[i-1]:walk,p),0)
  return bearing(walk,route[0],length)
}

// Stay on the order side, clear of the counter, planters and paid area.
// Validate the exact point against the live action, not the painted sign.
const orderSide=[]
for(const z of [-1.38,-.71,-2.03]){
  for(const offset of [0,-1,1,-2,2,-3,3,-4,4]){
    const point={x:15.62+offset*1.05,z}
    if(walkable(point,free)&&terraceAction(point,free).type==='coffee')orderSide.push(point)
  }
}
export function barPoint(walk,friends){
  if(walkable(walk,free)&&terraceAction(walk,free).type==='coffee'&&wide(walk,friends)){
    return {x:walk.x,z:walk.z}
  }
  // Prefer the middle row so a rough approach still lands inside the strip.
  let target=null, best=Infinity
  for(const p of orderSide){
    if(!wide(p,friends))continue
    const score=distance(walk,p)+(p.z===-1.38?0:1.5)
    if(score<best){target=p;best=score}
  }
  return target&&{...target}
}

// Send coincident arrivals toward distinct sides. A room's public member
// numbers disambiguate identical spawn positions without sharing new data.
export function breathingRoom(walk,friends,pass,member){
  if(walk.seat||!walkable(walk,pass))return null
  const close=friends.filter(f=>distance(walk,f.state)<.8)
  if(!close.length)return null
  const peer=close.reduce((a,b)=>distance(walk,a.state)<=distance(walk,b.state)?a:b)
  const order=[member,...close.map(f=>f.id)].sort((a,b)=>a-b)
  const base=distance(walk,peer.state)<.1
    ? 2*Math.PI*Math.max(0,order.indexOf(member))/order.length
    : Math.atan2(walk.z-peer.state.z,walk.x-peer.state.x)
  for(const radius of [1.2,1.45,1]){
    for(let i=0;i<16;i++){
      const angle=base+Math.ceil(i/2)*(i%2?1:-1)*Math.PI/8
      const point={x:walk.x+radius*Math.cos(angle),z:walk.z+radius*Math.sin(angle)}
      if(!wide(point,friends)||!walkable(point,pass)||!clearPath(walk,point,pass))continue
      // Never cut through a third person who was not part of the overlap.
      const dx=point.x-walk.x,dz=point.z-walk.z
      if(friends.some(f=>{
        if(close.includes(f))return false
        const t=Math.min(1,Math.max(0,((f.state.x-walk.x)*dx+(f.state.z-walk.z)*dz)/(radius*radius)))
        return distance(f.state,{x:walk.x+t*dx,z:walk.z+t*dz})<.8
      }))continue
      return {point,peer}
    }
  }
  return null
}

// The only reposition action is an explicit, revalidated step. Leave a
// moving player, an occupied chair and any unconfirmed movement alone.
export function stepAside(walk,friends,pass,member){
  if(walk.keys?.size)return false
  const option=breathingRoom(walk,friends,pass,member)
  if(!option)return false
  const {point,peer}=option
  terraceMove(walk,point.x-walk.x,point.z-walk.z,access(pass))
  walk.yaw=Math.atan2(peer.state.x-walk.x,walk.z-peer.state.z)
  return true
}
