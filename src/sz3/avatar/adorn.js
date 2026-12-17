import { tint, power } from './modeling.js'

const sides=[-1,1], tau=Math.PI*2
const graphite=0x242633, silver=0xcad0d2, pearl=0xfff4d8, gold=0xd9a25b

// Rounded fabric or leather case. Also used for padded pockets and camera.
function pouch(m,bone,x,y,z,w,h,d,color){
  const shape=[[-1,.76,.41],[-.95,.92,.79],[-.76,.99,.96],[-.49,1,1],[.58,1,1],[.84,.96,.96],[.96,.9,.81],[1,.74,.37]]
  m.loft(shape.map(([v,a,b])=>[y+h*v,w*a,d*b,x,z,.52,.91+.09*v]),color,bone,20)
}

export function bookbag(m,s,b,look){
  const c=s.chest,d=s.depth
  const shell=tint(look.pants,.86,0x253247,.42), webbing=tint(shell,.56)
  for(const side of sides){
    const band=[
      [15.6,111.1,-15.6],[19.2,111,-5.6],[19.4,111.9,3.1],[17.2,116.4,9.1],
      [13.1,129.1,13.11],[11.6,139.7,12.7],[12.2,145.9,9.6],[12.9,148.9,3.1],
      [12.8,149.2,-2.7],[11.8,147.7,-8.3],[10.7,143.5,-14.5],
    ].map(([x,y,z],i)=>[side*c*x,y,z*d,i<4?.58:.93,i<4?1.38:2.18])
    // A continuous strap, including the turn over the top of the shoulder.
    m.tube(band,webbing,b.spine,1.8,9,[1,0,0],3)
    for(const edge of [-1,1]){
      const seam=band.slice(4,7).map(([x,y,z])=>[x+edge*1.79,y,z+.54])
      m.tube(seam,tint(webbing,.64),b.spine,.105,4,[0,0,1],3)
    }
    m.tube([[side*11.15*c,127.6,13.67*d],[side*15.45*c,127.6,13.13*d]],graphite,b.spine,.57,7)
  }
  const z=-17.76*d
  m.tube([[-5.14,142.62,z],[-3.21,145.91,z-.48],[0,146.36,z-.53],[3.21,145.91,z-.48],[5.14,142.62,z]],
    webbing,b.bag,.83,7,[0,0,1],3)
  pouch(m,b.bag,0,123.2,z,15.81,21.39,7.32,shell)
  pouch(m,b.bag,0,114.1,z-6.82,13.75,9.56,3.61,webbing)
  pouch(m,b.bag,0,113.69,z-7.18,13.66,8.83,3.59,shell)
  const zip=[]
  for(let i=0;i<=32;i++){
    const a=i*tau/32
    zip.push([15.01*power(Math.sin(a),.53),123.2+20.73*power(Math.cos(a),.41),z-3.87])
  }
  m.tube(zip,webbing,b.bag,.33,6)
  m.tube(zip.map(([x,y,v])=>[x,y,v-.29]),silver,b.bag,.09,4)
  m.tube([[-12,120,z-9],[-7,120,z-10.53],[0,120,z-10.88],[7,120,z-10.53],[12,120,z-9]],graphite,b.bag,.38,6)
  m.tube([[-6,120,z-10.79],[-6.16,119.03,z-11.25],[-5.77,116.31,z-11.29]],look.accent,b.bag,.52,6)
  pouch(m,b.bag,0,132.74,z-7.41,3.31,2.4,.25,look.accent)
  m.tube([[-2.21,132.26,z-7.73],[0,134.17,z-7.77],[2.21,132.26,z-7.73]],webbing,b.bag,.31,5)
  for(const side of sides){
    const x=side*14.89
    pouch(m,b.bag,x,114.36,z+.12,2.74,6.16,4.91,webbing)
    m.tube([[side*12.97,119.53,z-4.43],[side*16.69,119.38,z-4.31],
      [side*17.6,119.36,z],[side*16.94,119.68,z+4.01]],shell,b.bag,.57,6,[0,1,0],2)
  }
  if(look.category==='运动'){
    m.loft([[117.52,2.52,2.52,-15.47,z],[125.64,2.51,2.51,-15.47,z],
      [126.91,1.86,1.86,-15.47,z]],silver,b.bag,10)
    m.loft([[126.46,2.08,2.08,-15.47,z],[128.44,2.13,2.14,-15.47,z]],look.accent,b.bag,10)
  }
}

function hat(m,b,look){
  const bone=b.head
  const full=look.detail==='cap', color=full?look.lining:look.top
  const seam=tint(color,.62)
  m.loft([[172.13,10.27,12.69,0,-.21,1,.56],[172.57,10.56,12.91,0,-.12],
    [174.47,10.34,12.7,0,-.06],[174.93,10.03,12.46,0,-.13,1,.86]],color,bone,32)
  // Two sides of a curved visor with a stitched perimeter.
  const edge=[]
  m.grid(23,5,(j,u)=>{
    const a=u*2-1, t=[0,.91,1,.97,0][j]
    const x=a*(9.79-.88*t)
    const y=172.54-.76*t-2.14*a*a+(j>2?.46:j===2?.22:0)
    const z=(6.03-2.8*a*a)*(1-t)+(19.56-5.77*a*a-3.9*a**8)*t
    m.v(x,y,z,j<2?seam:color,bone)
    if(j===2)edge.push([x,y,z])
  },false)
  m.tube(edge,look.accent,bone,.126,5,[0,1,0])
  if(!full)return
  const rows=[[173.5,10.42,12.78],[176.81,10.13,12.12],[180.08,8.64,10.08],
    [182.41,5.46,6.89],[183.23,2.96,3.92],[183.59,.39,.51]]
  m.loft(rows,color,bone,32)
  m.oval(0,183.68,0,.83,.41,.93,seam,bone)
  for(let i=0;i<6;i++){
    const a=i*tau/6
    m.tube(rows.map(([y,w,d])=>[w*Math.sin(a),y+.04,d*Math.cos(a)]),seam,bone,.094,5)
  }
  m.tube([[-2.51,175.47,12.55],[0,177.64,11.91],[2.51,175.47,12.55]],look.accent,bone,.39,7)
}

// Accessories use the garment's own front profile instead of fixed depth.
// That keeps a tie or strap seated on both slim and athletic body types.
export function adorn(m,s,b,look,front){
  const {detail,accent}=look, head=b.head, spine=b.spine
  const point=(x,y,raise=.77)=>[x,y,front(x,y)+raise]
  if (detail==='cap' || detail==='visor') hat(m,b,look)
  if(detail==='phones'){
    const arch=[]
    for(let i=0;i<=28;i++){
      const a=(i/28-.5)*Math.PI
      arch.push([11.61*Math.sin(a),165.4+17.74*Math.cos(a),.48,1.61,.58])
    }
    m.tube(arch,graphite,head,1,9,[0,1,.01])
    for(const side of sides){
      m.oval(side*10.19,164.72,.82,2.61,4.64,4.31,graphite,head)
      m.oval(side*11.66,164.81,.85,1.42,4.15,3.91,accent,head)
      m.oval(side*12.17,164.84,.91,1.16,3.18,3.05,silver,head)
    }
  }
  if(detail==='band'){
    m.loft([[171.64,10.18,12.51],[172.11,10.23,12.61],[174.11,10.06,12.33]],look.lining,head,32,
      (q,a,x,z)=>{q.y+=1.4*z+.67*x})
    for(const side of sides){
      m.loft([[87.1,2.71,3.73,s.arm*side,2.4],[92.5,3.72,4.33,s.arm*side,1.92]],accent,b['elbow'+side],14)
    }
  }
  if (detail==='silk'){
    m.loft([[146.4,7.35,9.13,0,.86],[148.99,7.41,8.22,0,.92],[151.87,6.47,6.71,0,.89]],accent,spine,32,
      (q,a,x,z)=>{q.y+=.87*x+.34*Math.cos(3*a);q.light*=.89+.11*Math.sin(6*a)})
    m.oval(-4.23,147.66,9.25,2.63,1.94,1.62,accent,spine)
    for(const side of sides){
      m.tube([[-4.07,147.26,9.88,1.53,.63],[...point(-4.68+side,144.21),2.06,.67],
        [...point(-5.7+2.76*side,141+side),1.85,.51],[...point(-6+2.31*side,138+side*2),.16,.16]],
        tint(accent,1+side*.16),spine,1,8,[0,0,1],3)
    }
  }
  if (detail==='tie' || detail==='bow'){
    m.oval(...point(0,145.21,1.22),1.64,1.23,.77,accent,spine)
    if(detail==='tie'){
      const tucked=look.cut==='vest'
      const ys=[tucked?131.26:119.41,tucked?132.27:121.15,136.11,143.51,144.6,145.94]
      const w=[.09,tucked?.76:2.39,1.64,.91,1.26,1.79]
      m.loft(ys.map((y,i)=>[y,w[i],.46,0,front(0,y)+.92,.74]),accent,spine,12)
      for(let i=0;i<3;i++){
        const y=tucked?134+i*2.74:124+i*3.6
        m.tube([point(-1.68,y,1.41),point(1.72,y+1.35,1.4)],tint(accent,1.54),spine,.13,4)
      }
    }else for(const side of sides){
      m.oval(...point(side*2.42,145.21,1.11),2.27,1.91,.78,accent,spine,12,8,side*.12)
      m.tube([[...point(0,145,1.51),.64,.39],[...point(side*1.98,142.1,1.21),1.14,.34],
        [...point(side*3.62,139.32,1.05),1.26,.29]],accent,spine,1,7)
    }
  }
  if(detail==='chain'||detail==='pearl'){
    const chain=[]
    for(let i=0;i<=28;i++){
      const t=i/14-1
      const p=point(7.56*t,138.16+9.53*t*t,.94)
      chain.push(p)
      if(detail==='pearl')m.oval(...p,.446,.446,.446,pearl,spine,7,4)
    }
    m.tube(chain,gold,spine,.124,5)
    if(detail==='chain')m.oval(...point(0,137.41,1.16),1.05,1.31,.38,gold,spine)
  }
  if(detail==='camera'||detail==='badge'){
    const camera=detail==='camera', y=camera?123.84:126.13
    for(const side of sides){
      const path=[[6.81,148.04],[6.27,145.31],[5.01,140.41],[3.5,133],[camera?6.1:.54,y+2.81]]
      m.tube(path.map(([x,y])=>[...point(side*x,y,1.17),camera?.71:.51,.24]),camera?graphite:accent,spine,1,6,[0,0,1],2)
    }
    const z=front(0,y)+(camera?3.14:1.3)
    if(camera){
      pouch(m,spine,0,y,z,7.12,4.31,2.35,graphite)
      pouch(m,spine,0,y+3.42,z,7.16,1.15,2.43,silver)
      m.tube([[0,y,z+1.16],[0,y,z+6.27]],graphite,spine,3.71,16,[0,1,0])
      m.tube([[0,y,z+5.34],[0,y,z+6.45]],silver,spine,3.76,16,[0,1,0])
      m.oval(0,y,z+6.47,3.22,3.23,.33,0x212b38,spine)
      m.oval(-.89,y+.91,z+6.78,.62,.52,.09,0x84a4be,spine)
    }else{
      pouch(m,spine,0,y,z,3.04,4.26,.29,pearl)
      m.oval(-1.14,y+1.62,z+.29,1.11,1.42,.09,accent,spine)
      for(let i=0;i<2;i++)m.tube([[-2.24,y-1.12-i*1.03,z+.39],[1.87-i,y-1.12-i*1.03,z+.39]],graphite,spine,.175,4)
    }
  }
}
