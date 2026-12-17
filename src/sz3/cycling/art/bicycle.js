import {radius,front,rear,stem,crankR,crankY,crankZ,seatY,seatZ,gripX,gripY,gripZ,pedalX,deck} from './layout.js'

const tyre=0x202936, rubber=0x152032, ink=0x304055, steel=0x9aafbb
const white=0xf0f9ef, sun=0xffad24, red=0xff4638, teal=0x086377
const tau=Math.PI*2
function arc(x,y,z,r,count,start=0,end=tau){
  return Array.from({length:count+(end-start<tau?1:0)},(_,i)=>{
    const a=start+(end-start)*i/count
    return [x,y+r*Math.cos(a),z+r*Math.sin(a)]
  })
}

export function wheel(g,paint){
  const n=g.light?20:36
  g.tube(tyre,2,arc(0,0,0,radius-2,n),g.light?6:8,true)
  g.tube(paint,1.24,arc(0,0,0,radius-4.65,n),g.light?4:6,true)
  if(!g.light)for(const side of [-1,1]){
    g.tube(white,.23,arc(side*1.54,0,0,29.87,n),4,true)
  }
  const spokes=g.light?10:20
  for(let i=0;i<spokes;i++){
    const a=tau*i/spokes,s=i%2?1:-1
    g.rod(steel,g.light?.29:.19,[2.6*s,0,0],[0,28*Math.cos(a),28*Math.sin(a)],3)
  }
  g.rod(ink,3.75,[-4,0,0],[4,0,0])
  g.rod(steel,1.65,[-6,0,0],[6,0,0])
  g.box(sun,0,21,0,1.4,3.6,6)
  if(!g.light)g.box(white,0,-21,0,1,2.1,5)
}

function guard(g,z,dir,paint){
  const path=arc(0,radius,z,35.4,g.light?11:18,dir===1?-1.93:-1.7,dir===1?.95:1.64)
  g.fender(path,radius,z,paint,ink)
  const [,y,p]=path[0]
  for(const s of [-1,1])g.rod(steel,.36,[s*4.8,radius,z],[s*2,y,p],4)
  if(dir<0){
    g.box(ink,0,y-2,p,5.9,5,1.4)
    g.box(red,0,y+2,p-1,5,3,1.5)
  }
}

export function chassis(g,paint){
  guard(g,rear,-1,paint)
  for(const s of [-1,1]){
    g.rod(paint,1.23,[s*4.4,radius,rear],[s*2,crankY,crankZ])
    g.rod(paint,1.05,[s*4.4,radius,rear],[s*2,62,-15])
  }
  // Swept step-through tubes, reinforced at the bottom bracket.
  g.tube(paint,3.14,[[0,29,-7],[0,31,2],[0,34,10],[0,40,17],[0,49,25],[0,74,45]])
  g.tube(paint,1.7,[[0,46,-11],[0,45,0],[0,46,9],[0,50,18],[0,57,25],[0,80,45]])
  g.rod(white,3.24,[0,55,29.8],[0,60,33.8])
  g.rod(teal,3.23,[0,61,34.6],[0,63,36.2])
  g.rod(paint,2.48,[0,28,-7],[0,63,-16])
  g.rod(ink,2.75,[0,61.4,-15.6],[0,64,-16.2])
  g.rod(steel,1.55,[0,63,-16],[0,75,seatZ])
  g.rod(paint,3.02,[0,70,stem],[0,82,stem])
  g.rod(ink,3.16,[0,80,stem],[0,82,stem])
  g.rod(steel,3.6,[-5,crankY,crankZ],[5,crankY,crankZ])
  const h=seatY,z=seatZ
  g.loft(paint,0,[[h-6,5,6,z],[h-4,9.3,10,z-2],[h-3,9,10,z-2]])
  g.loft(rubber,0,[[h-4,9,10,z-2],[h-2,9.65,10.8,z-2],[h,7.5,9,z-2]])
  g.loft(rubber,0,[[h-4,3.6,8,z+6],[h-2,4.2,9,z+6],[h-.3,3,8,z+6]])
  g.box(red,0,h-4,z-12,6,2,1)
  // Rear smart lock, status window and integrated carry rail.
  g.box(ink,0,61,-32,12,8,6)
  g.box(white,0,65,-32,6,.6,4)
  g.box(teal,0,65.4,-32,3,.45,3)
  g.tube(paint,1,[[0,61,-15],[0,64,-23],[0,63,-32]])
  g.tube(ink,1.5,[[-5,56,-35],[-5,64,-32],[5,64,-32],[5,56,-35]])
  g.rod(ink,5.6,[-5.4,radius,rear],[-3,radius,rear])
  // Chain tangents visible below the half chainguard.
  for(const s of [-1,1]){
    g.rod(rubber,.58,[-5,radius+s*5,rear],[-5,crankY+s*9,crankZ],4)
  }
  g.rod(paint,2.03,[-5,38,rear],[-5,38,crankZ])
  g.rod(white,.63,[-6.9,38,rear+8],[-6.9,38,crankZ-6],4)
  if(g.light){
    g.rod(ink,.94,[4,30,-27],[21,.7,-40])
    g.box(rubber,21,.7,-40,3,1.4,5)
  }
}

function basket(g,paint){
  const rim=(w,d,y)=>[[-w+3,y,-d],[w-3,y,-d],[w,y,-d+3],[w,y,d-3],
    [w-3,y,d],[-w+3,y,d],[-w,y,d-3],[-w,y,-d+3]].map(([x,y,z])=>[x,y,z+20])
  g.box(ink,0,77,20,27,1.5,21)
  g.tube(paint,1.02,rim(18,14,97),6,true)
  g.tube(ink,.66,rim(14,11,78),4,true)
  g.tube(ink,.55,rim(16,12.5,87.5),4,true)
  for(const s of [-1,1]){
    g.rod(ink,1.1,[s*2,80,0],[s*9,76,24])
    const bars=g.light?2:4
    for(let i=-bars;i<=bars;i++){
      const k=i/bars
      g.rod(ink,.49,[k*11,78,20+s*11],[k*15,97,20+s*14],4)
      g.rod(ink,.49,[s*14,78,20+k*8],[s*18,97,20+k*11],4)
    }
  }
  g.box(paint,0,90,33.6,11,8,1.8)
  for(const x of [-3,0,3])g.rod(white,.65,[x-1,88,34.6],[x+1,92,34.6],5)
  g.rod(rubber,3.6,[0,74,26],[0,74,32])
  g.rod(white,2.84,[0,74,32],[0,74,33])
}

export function steering(g,paint){
  const z=front-stem
  guard(g,z,1,paint)
  g.rod(steel,1.8,[0,80,0],[0,98,0])
  g.rod(ink,2.4,[0,94,0],[0,98,0])
  for(const s of [-1,1]){
    const x=s*4.7,h=gripY,p=gripZ-stem
    g.tube(paint,1.53,[[x,radius,z],[x,44,5],[x,58,1],[x,68,0],[0,71,0]])
    g.tube(ink,1.42,[[0,96,0],[s*8,97,-1],[s*12,101,-4],[s*16,h,p],[s*30,h,p]])
    g.rod(rubber,1.86,[s*(gripX-6),h,p],[s*(gripX+6),h,p])
    g.rod(paint,1.94,[s*29,h,p],[s*30,h,p])
    g.tube(steel,.56,[[s*17,h,p],[s*18,h-2,p+4],[s*26,h-2,p+4]],5)
    if(!g.light)g.tube(rubber,.31,[[s*17,h,p],[s*15,94,1],[s*5,87,5],[0,71,0]],4)
  }
  g.box(ink,0,99,-1,8,3,8)
  g.box(white,0,100.6,-1,6,.4,6)
  g.box(teal,0,100.9,-1,4,.3,4)
  g.rod(ink,1.1,[15,103,-11],[15,106,-11])
  g.loft(sun,15,[[105,2.6,2.6,-11],[106.3,2.6,2.6,-11],[108,1.45,1.45,-11]])
  g.rod(ink,.55,[15,105,-11],[17,105,-15])
  basket(g,paint)
}

export function crank(g,paint){
  g.tube(ink,1.16,arc(-5,0,0,8.6,g.light?12:22),5,true)
  for(let i=0;i<5;i++){
    const a=i*tau/5
    g.rod(steel,.85,[-5,0,0],[-5,8.5*Math.cos(a),8.5*Math.sin(a)],4)
  }
  for(const s of [-1,1]){
    g.rod(steel,1.38,[s*7,0,0],[s*7,-s*crankR,0])
    g.rod(ink,1,[s*7,-s*crankR,0],[s*pedalX,-s*crankR,0])
    g.rod(paint,2.2,[s*5,0,0],[s*7.5,0,0])
  }
}
export function pedal(g){
  g.box(rubber,0,0,0,10,2*deck,7.4)
  for(const s of [-1,1])g.box(sun,0,0,3.78*s,6.6,1.45,.35)
}
