import { blend, clamp, smooth, tint } from './modeling.js'
import { hexColor } from './appearance.js'

const sides=[-1,1], ivory=0xf0ecdf, hardware=0xe2b679, charcoal=0x262d3c
export function jacket(m,p,s,b,cloth){
  const main=tint(hexColor(cloth,'#4fd2d9'),.94,0x485867,.066)
  const rib=tint(main,.64,0x182837,.38)
  const trim=tint(main,.77,0x223340,.45)
  const piping=tint(main,1,0xf4f2db,.55)
  const thread=tint(main,.72)
  const torso=y=>blend(b.hips,b.spine,smooth(94,120,y))
  const waist=s.female?.937:1
  const bottom=s.female?97.1:93.5
  const hem=s.female?18.28*s.hip:18.88*s.hip
  const jacketRows=[
    [bottom,hem,12.5*s.depth,0,0,.82,.72],
    [bottom+2.9,hem+.14,12.73*s.depth,0,0,.82,.83],
    [bottom+3.48,hem+.65,13.48*s.depth,0,0,.78,.73],
    [bottom+4.91,hem+1.18,13.62*s.depth,0,.13,.78,1.06],
    [bottom+6.92,hem+.8,13.19*s.depth,0,.05,.8,.92],
    [bottom+8.02,hem+.49,13.29*s.depth,0,.1,.8,.96],
    [bottom+9.83,18.84*s.hip,12.97*s.depth,0,.1,.83],
    [111,18.87*s.chest*waist,12.45*s.depth,0,.12,.84],
    [116,19.03*s.chest*waist,12.67*s.depth,0,.14,.86],
    [123,19.53*s.chest,13.07*s.depth,0,.17,.87],
    [130,20.51*s.chest,13.87*s.depth,0,.31,.9],
    [136.72,21.09*s.chest,13.56*s.depth,0,.15,.88],
    [141.57,21.25*s.chest,12.51*s.depth,0,-.03,.85],
    [144.18,21.44*s.chest,11.43*s.depth,0,-.35,.87],
    [146.36,20.23*s.chest,10.31*s.depth,0,-.57,.93],
    [148.38,15.01*s.chest,8.74*s.depth,0,-.52,.94],
    [149.74,9.19*s.chest,6.77*s.depth,0,-.39,.97,.89],
    [150.17,5.47,5.31,0,-.1,1,.74],
  ]
  m.loft(jacketRows,main,torso,36,(q,a,x,z,r)=>{
    const gather=smooth(0,3,r)*(1-smooth(5,10,r))
    const fold=gather*(.59*Math.sin(8*a+r*.81)+.23*Math.sin(13*a-r))
    q.z+=fold*z
    q.x+=fold*x
    q.y+=Math.abs(x)*gather*(1.1*Math.sin(3*a+r*.42)+.58*Math.sin(7*a+r*.87))
    q.light*=1+fold*.21-.13*x*x
    if (r<2)q.color=rib
    if (r>=13)q.color=tint(main,.78,0x263644,.13)
    if (r>=12)q.y-=1.79*Math.abs(x)**3
    if (r>=14 && z>0) q.z-=5.3*smooth(8.4,4.1,Math.abs(q.x))
    if (r>8) q.light*=1-.18*smooth(8,16,r)*(1-Math.abs(x))
  })
  const across=[]
  for(let i=0;i<=24;i++){
    const x=i/12-1
    const y=137.32+2.91*Math.abs(x)
    across.push([x*18.76*s.chest,y,-.57-13.12*s.depth*Math.pow(1-Math.abs(x*.886)**2.34,.425)])
  }
  m.tube(across,trim,b.spine,.29,6)
  m.tube(across.map(([x,y,z])=>[x,y+.39,z-.074]),piping,b.spine,.115,5)
  function depth(x,y){
    let i=1
    while(i<jacketRows.length-1 && jacketRows[i][0]<y)i++
    const a=jacketRows[i-1],d=jacketRows[i],t=clamp((y-a[0])/(d[0]-a[0]))
    const at=k=>a[k]+t*(d[k]-a[k])
    return at(4)+at(2)*Math.pow(Math.max(0,1-Math.pow(Math.abs(x)/at(1),2/at(5))),at(5)/2)
  }
  // Ivory crew neck underneath, lapped collar and a zip that sits on a
  // separate fabric tape. The spine weights match the cloth underneath.
  m.grid(15,13,(r,u)=>{
    const t=r/12, y=132.1+t*(13.21+2.32*(u*2-1)**2)
    const x=(u*2-1)*(.34+t*5.41)
    m.v(x,y,depth(x,y)+.42,ivory,b.spine,.85+.15*Math.sin(Math.PI*t))
  },false)
  const neck=[]
  for(let i=0;i<=18;i++){
    const x=(i-9)*.62, y=145.21+2.46*x*x/31.2
    neck.push([x,y,depth(x,y)+.58])
  }
  m.tube(neck,0xd9d4c5,b.spine,.28,7)
  const tape=[bottom+.8,bottom+2.5,bottom+3.6,bottom+5,bottom+7.2,bottom+9.8,111,116,123,130,132.3]
  const zip=tape.map(y=>[0,y,depth(0,y)+.34,.48,.25])
  m.tube(zip,trim,torso)
  m.tube(zip.map(([x,y,z])=>[x,y,z+.25]),0xc0bbb0,torso,.087,5)
  m.tube([[0,132.68,depth(0,132.6)+.73],[0,130.32,depth(0,130.32)+.97]],hardware,b.spine,.324,7)
  const lip=[]
  m.grid(32,5,(r,u)=>{
    const a=1.04+u*(2*Math.PI-2.08), x=Math.sin(a),z=Math.cos(a)
    const end=151.68-4.86*Math.max(0,z)**2.9
    const pos=[[8.41,7.79,end-5.3],[7.92,7.35,end-.75],[7.72,7.14,end],
      [7.24,6.76,end-.21],[6.96,6.51,end-3.92]][r]
    m.v(x*pos[0],pos[2],z*pos[1],r===3?piping:rib,b.spine,r===4?.53:1)
    if(r===2)lip.push([x*7.76,end-.39,z*7.21])
  },false)
  m.tube(lip,piping,b.spine,.185,6,[0,1,0])
  for(const side of sides){
    const edge=[]
    for(let i=0;i<=10;i++){
      const t=i/10, x=side*(.32+t*6.57),y=132.2+t*17.37
      edge.push([x,y,depth(x,y)+.58,.33,.18])
    }
    m.tube(edge,trim,b.spine)
    m.grid(5,13,(r,u)=>{
      const t=r/12, y=134.6+15.34*t-1.73*u*t
      const x=side*(1.24+t*5.73+u*(.14+t*4.73))
      m.v(x,y,depth(x,y)+.68+u*t*1.31,main,b.spine,.83+.36*u)
    },false,side<0)
    const pocket=[]
    for(let i=0;i<=10;i++){
      const t=i/10, x=(15.79*s.chest-5.77*t)*side,y=bottom+9.18+t*11.31
      pocket.push([x,y,depth(x,y)+.46,.76,.28])
    }
    m.tube(pocket,thread,torso)
    m.tube(pocket.map(([x,y,z])=>[x,y,z+.26]),trim,torso,.125,5)
    const [px,py,pz]=pocket[9]
    m.tube([[px,py,pz+.32],[px+side*.56,py-1.34,pz+.74]],hardware,torso,.19,6)
    sleeves(m,p,s,b,side,{main,trim,rib,piping})
  }
  // A small stitched skyline on the chest.
  for(let i=0;i<5;i++){
    const x=(8.12+i*.8)*s.chest, y=133.2, h=[1.35,2.24,3.03,1.85,.98][i]
    m.tube([[x,y,depth(x,y)+.19],[x,y+h,depth(x,y+h)+.18]],ivory,b.spine,.221,5)
  }
}

function sleeves(m,p,s,b,side,colors){
  const {main,trim,rib,piping}=colors
  const arm=b['arm'+side], elbow=b['elbow'+side], wrist=b['wrist'+side]
  const joint=y=>y>136 ? blend(arm,b.spine,.57*smooth(137,148,y)) :
    y<94 ? blend(wrist,elbow,smooth(83,91,y)) : blend(elbow,arm,smooth(106,120,y))
  const x=s.arm*side
  const volume=s.chest*.93
  const sleeve=[
    [98.4,5.01,5.45,.44,1.17,.87,.67],[99.1,5.13,5.47,.41,1.17,.84,.85],
    [102.32,5.33,5.74,.35,1.04,.85,.87],[103.1,5.77,6.15,.3,.91,.88,.68],
    [104.23,6.45,6.86,.16,.81,.89,1.08],[105.96,6.23,6.56,.04,.52,.9,.93],
    [107.14,5.91,6.14,.01,.18,.91,.84],[108.65,6.23,6.79,.03,.12,.9],
    [110.64,5.99,6.49,0,.1,.89,.88],[112.78,6.35,7.04,0,0,.96,.99],
    [115.65,6.29,6.87,-.11,-.41],[120.86,6.45,7.27,-.52,-.58],
    [127.02,7.23,7.83,-1.02,-.42],[134,7.37,8.63,-1.55,-.43],
    [139.1,7.76,8.74,-2.14,-.29],[143.1,7.79,7.76,-3.38,-.39],
    [146.2,6.42,6.53,-4.09,-.4],[147.7,4.01,4.56,-5.09,-.52],[148,1.95,1.59,-6.31,-.52],
  ].map(([y,w,d,dx,z,a=1,k=1])=>[y,w*volume,d*volume,x+side*dx*volume,z,a,k])
  m.loft(sleeve,main,joint,18,(q,a,xx,zz,i)=>{
    if(i<3)q.color=rib
    const wrinkle=smooth(1,4,i)*(1-smooth(8,12,i))
    q.y+=wrinkle*(.84*Math.sin(a+i*1.57)+.34*Math.sin(4*a+i))
    q.x+=wrinkle*.29*Math.cos(5*a+i)
    if (i>13) q.y-=Math.max(.4,1.84+xx*side)*smooth(13,16,i)
    if (i>=15) q.color=tint(main,.78,0x263644,.13)
    q.light*=.92+.11*side*xx+.076*wrinkle*Math.sin(3*a+i)
  })
  for(const [offset,stripe] of [[.31,piping],[.7,trim]]){
    m.loft([[128.88+offset*4,7.57*volume,8.51*volume,x-1.32*side*volume,-.43],
      [129.68+offset*4,7.61*volume,8.57*volume,x-1.36*side*volume,-.43]],stripe,arm,18,
      (q,a,xx)=>{q.y-=side*xx*.79})
  }
  for (const [lo,hi,material] of [[99.48,100.1,piping],[100.66,101.02,trim]]){
    m.loft([[lo,5.31*volume,5.72*volume,x+side*.42,1.16,.83],[hi,5.36*volume,5.77*volume,x+side*.42,1.16,.83]],material,elbow,18)
  }
  const seam=sleeve.slice(10,15).map(([y,w,d,xx,z])=>[xx+side*w*.99,y,z+.81,.139,.16])
  m.tube(seam,piping,joint)
  bareArm(m,p,s,b,side)
}

// All sleeve patterns share hand and elbow topology. Extend the exposed
// forearm up to the hem only for short sleeves.
export function bareArm(m,p,s,b,side,sleeveEnd=98){
  const arm=b['arm'+side], elbow=b['elbow'+side], wrist=b['wrist'+side]
  const knuckles=b['knuckles'+side], skin=tint(p.skin), x=s.arm*side
  const joint=y=>y<94?blend(wrist,elbow,smooth(83,91,y)):blend(elbow,arm,smooth(106,120,y))
  const short=sleeveEnd>105
  const exposed=short?[
    [105.26,4.82,5.06,x,.65],[109.62,4.77,5.17,x,.16],[112.96,4.61,5.03,x,-.11],
    [115.43,4.87,5.23,x,-.24],[121.33,5.19,5.94,x-side*.47,-.39,1,.85],
    [128.4,5.21,5.71,x-side*.71,-.53,1,.69],
  ]:[[105.26,4.46,4.58,x,.65]]
  const base=x+side*.25, size=s.hand
  m.loft([[78.34,1.56,2.8,base,3.28,1,.88],[80.71,2.06,3.86,base,3.29,.82],
    [83.25,2.17,3.81,base,3.02,.84],[85.87,2.06,2.91,base,2.59],
    [87.62,2.27,3.22,base,2.32],[91.22,2.86,3.44,x,1.92],[96.84,3.79,4.16,x,1.48,1,.83],
    [101.54,4.62,4.64,x,1.1,1,short?.96:.61],...exposed],
  skin,joint,14,(q,a)=>{q.x=base+(q.x-base)*size;q.z=3+(q.z-3)*size})
  for (let i=0;i<4;i++){
    const z=3.29+(i-1.5)*1.56*size
    const len=[5.23,6.16,6.64,6.01][i]*size
    const dx=base+.12*side
    m.tube([[dx,80.42,z,.91],[dx,78.07,z,.807],[dx-.38*side,78.5-len*.54,z+.15,.74],
      [dx-1.39*side,78.5-len*.86,z+.52,.66],[dx-2*side,78.78-len,z+.73,.4]],
      tint(skin,.94+i*.019),y=>blend(wrist,knuckles,smooth(80,76.4,y)),.78*size,7,[0,0,1],2)
  }
  m.tube([[base-.56*side,83.51,5.02,1.43],[base-1.18*side,81.23,6.51,1.16],
    [base-1.95*side,79.78,7.04,.89],[base-2.72*side,78.26,6.61,.58]],skin,
    y=>blend(wrist,b['thumb'+side],smooth(83.51,81.7,y)),.8,8,[0,0,1],2)
  if(side>0 && sleeveEnd>91){
    m.loft([[87.29,2.67,3.44,base,2.34],[89.75,2.88,3.66,base,2.14]],charcoal,elbow,14)
    m.oval(base+2.68,88.5,2.34,.59,2.24,2.21,0xa4917d,elbow,12,8)
    m.oval(base+3.06,88.5,2.32,.34,1.92,1.91,0x17253a,elbow,12,8)
    m.tube([[base+3.4,89.8,2.32],[base+3.41,88.54,2.32],[base+3.39,88.13,3.27]],ivory,elbow,.086,5)
  }
}
