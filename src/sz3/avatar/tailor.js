import { blend, clamp, power, smooth, tint } from './modeling.js'
import { bareArm } from './jacket.js'
import { adorn } from './adorn.js'

const sides=[-1,1], brass=0xdbaf71, dark=0x282830

// CM measurements on the shared 180 cm rig. The shoulder-to-cuff ratio,
// waist suppression and hem line are independent of the avatar's scale.
//                   hem, ease, waist, cuff, sleeve ease, sleeve finish
const blocks={
  blazer:    [89,1,.948,87,.932,'button'],
  trench:    [84.2,1.045,.932,88,1.011,'strap'],
  shirt:     [99.2,.954,.91,94,.887,'button'],
  shortshirt:[98.1,.982,.96,121,.89,'fold'],
  vest:      [98.6,.967,.941,92,.903,'button'],
  varsity:   [96.1,1.031,1.047,87,1.08,'rib'],
  hoodie:    [92.4,1.052,1.069,87,1.107,'rib'],
  polo:      [99.2,.945,.918,122,.875,'stripe'],
  sprint:    [97.8,.927,.916,124,.839,'stripe'],
  shell:     [93.7,1.019,1.007,90,1.03,'rib'],
  cardigan:  [97.7,.955,.95,89,.971,'rib'],
  tweed:     [101.3,.989,.974,96,.91,'stripe'],
  denim:     [98,1.014,.982,94,.973,'button'],
  rib:       [100.5,.909,.884,87,.793,'rib'],
  mariner:   [97.7,.972,.97,99,.954,'fold'],
  utility:   [94.6,1.023,1.002,116,.967,'fold'],
  graphic:   [92.1,1.084,1.128,114,1.159,'fold'],
}

// Interpolate the front of a superelliptic garment. Trims, buttons and
// jewellery use exactly the same depth as the underlying fabric.
function fabricSurface(rows,side=1){
  return (x,y)=>{
    let i=1
    while(i<rows.length-1&&rows[i][0]<y)i++
    const a=rows[i-1],d=rows[i],t=clamp((y-a[0])/(d[0]-a[0]))
    const k=n=>a[n]+(d[n]-a[n])*t
    return k(4)+side*k(2)*Math.max(0,1-(Math.abs(x)/k(1))**(2/k(5)))**(k(5)*.5)
  }
}

function body(m,s,b,look,main){
  const {cut,lining,accent}=look
  const [hem,ease,waist]=blocks[cut]
  const straight=cut==='blazer'||cut==='trench'
  const gathered=['varsity','hoodie','shell','cardigan','rib'].includes(cut)
  const cap=s.chest*ease, belt=.5*(s.chest+s.hip)*waist
  const pelvis=s.hip*(straight?21.47:gathered?18.97:19.09)
  const depth=s.depth*ease
  const rows=[
    [hem,pelvis,straight?15.24:13.29,.74,.76],
    [hem+.69,pelvis+.17,straight?15.29:13.42,.75,.91],
    [hem+2.75,pelvis+.27,straight?15.11:13.32,.76,.93],
    [hem+3.47,pelvis+.24,straight?14.91:13.31,.76,.77],
    [hem+4.28,pelvis+(gathered?1.39:.19),straight?14.71:gathered?14.08:13.38,.8,1.01],
    [107,19.03*belt,12.83,.84,.94],
    [113,18.62*belt,12.47,.86,1.02],[119,18.93*belt,12.64,.85,.98],
    [124.41,19.68*cap,13.17,.88],[130.14,20.53*cap,13.89,.91],
    [136.24,21.07*cap,13.89,.89],[140.37,21.23*cap,12.82,.89],
    [143.57,21.24*cap,11.81,.91],[145.76,20.84*cap,10.94,.93],
    [147.61,17.18*cap,9.78,.94],[149.27,12.26*cap,7.74,.96,.9],[150.38,6.48,5.91,1,.72],
  ].map(([y,w,d,exp,shade=1])=>[y,w,d*depth,0,y>141?-.27:.05,exp,shade])
  const joint=y=>blend(b.hips,b.spine,smooth(94,120,y))
  const front=fabricSurface(rows)
  m.loft(rows,main,joint,48,(q,a,x,z,i)=>{
    const fold=smooth(1,4,i)*(1-smooth(5,9,i))
    const pucker=(.36*Math.sin(9*a+i*.89)+.17*Math.cos(3*a-i))*fold
    q.x+=x*pucker
    q.z+=z*pucker
    q.y+=.81*fold*Math.sin(4*a+i)*x*x
    if(i>=12)q.y-=1.67*Math.abs(x)**2.8
    if(i>=14&&z>0)q.z-=smooth(8.5,4.2,Math.abs(q.x))*2.23
    q.light*=1+pucker*.21-.13*x*x
    if(gathered&&i<=2)q.color=tint(main,.69)
    if(cut==='tweed'||cut==='rib')q.light*=.92+.105*Math.cos(a*24)
    if(cut==='shell'&&i>=11)q.color=lining
    if(cut==='sprint'&&Math.abs(x)>.73&&i>=5)q.color=lining
    if(cut==='denim'&&i>=11)q.light*=.84
  })
  return {hem,rows,joint,front,back:fabricSurface(rows,-1),lining,accent,main,cut}
}

function sleeve(m,p,s,b,look,side,main){
  const {cut,lining,accent}=look
  const [,,,end,volume,cuff]=blocks[cut]
  const short=end>105
  const x=side*s.arm,arm=b['arm'+side],elbow=b['elbow'+side]
  const joint=y=>y>136?blend(arm,b.spine,.57*smooth(137,148,y)):blend(elbow,arm,smooth(106,120,y))
  const under=['varsity','vest','utility'].includes(cut)
  const base=under?lining:main
  const band=tint(cuff==='stripe'?lining:cut==='varsity'?main:base,.78)
  const scale=(.56+.44*s.chest)*volume
  const start=short?6.62:3.51+(end-87)*.146
  const rings=[
    [end,start,.79],[end+.41,start+.16,1],[end+1.39,start+.16,.99],
    [end+2.26,start+.17,.96],[end+3.37,start+.24,.93],[end+3.66,start+.18,.71],
    [end+4.14,start+(short?.17:.94),1.04],
  ]
  if(!short)rings.push([101.89,5.89,.93],[105.36,6.12,1.06],[108.41,5.89,.9],
    [111.53,6.18,1.01],[113.25,5.98,.89],[116.31,6.18,1.04],[121.32,6.43,.96])
  if(end<121)rings.push([126,6.76])
  rings.push([130,7.03],[132,7.17],[136,7.42],[140.1,7.63],[142.39,7.59],[143.84,7.16],[145.24,6.47],
    [146.51,5.67],[147.39,4.26],[147.84,2.11])
  const rows=rings.map(([y,w,k=1])=>{
    const dx=.24-1.54*smooth(108,129,y)-1.6*smooth(132,143,y)-3.32*smooth(143,148,y)
    return [y,w*scale,(w+1.11)*scale,x+dx*side*s.chest,2.47-2.91*smooth(86,119,y),.94,k]
  })
  m.loft(rows,base,joint,20,(q,a,xx,zz,i)=>{
    const wrinkle=smooth(5,8,i)*(1-smooth(115,123,q.y))*(short?0:1)
    q.y+=wrinkle*(.58*Math.sin(4*a+i*.81)+.74*Math.cos(2*a+1.29*i))
    q.z+=wrinkle*.36*zz*Math.sin(3*a+i)
    q.y-=(1.32+1.43*xx*side)*smooth(139,147.4,q.y)
    q.light*=.914+.086*side*xx+.064*wrinkle*Math.sin(3*a+i)
    if(i<=5)q.color=band
    if((cut==='varsity'||cut==='polo'||cut==='sprint')&&i>=2&&i<=3)q.color=accent
    if(cut==='shell'&&q.y>130)q.color=lining
    if(cut==='mariner'&&q.y>106&&i%4<2)q.color=lining
  })
  if(cuff==='button'||cuff==='strap'){
    const [y,w,d,cx,z]=rows[3]
    for(let i=0;i<(cut==='blazer'?3:1);i++)
      m.oval(cx+side*w,y+1.51*i,z+.18,.24,.55,.54,cut==='blazer'?dark:brass,joint(y),8,5)
    if(cuff==='strap')m.loft([rows[2],rows[4]].map(([y,w,d,cx,z])=>[y,w+.24,d+.27,cx,z]),main,joint,16)
  }
  if(['sprint','polo','shell'].includes(cut)){
    const piping=rows.slice(4,-3).map(([y,w,d,cx,z])=>[cx+side*w,y-2.75*smooth(139,147.4,y),z])
    m.tube(piping,accent,joint,.32,6,[side,0,0],2)
  }
  if(cut==='varsity'||cut==='utility'){
    m.oval(x-side*1.19+side*7.02*scale,130,.13,.57,3.43,3.07,main,arm)
    m.oval(x-side*1.19+side*7.34*scale,130,.18,.37,2.67,2.21,accent,arm)
  }
  bareArm(m,p,s,b,side,end)
}

// Fabric bands follow the full circumference so they also read from behind.
function band(m,garment,lo,hi,tone,extra=.29){
  const {rows,joint}=garment
  const levels=[lo,...rows.map(r=>r[0]).filter(y=>y>lo&&y<hi),hi]
  m.grid(40,levels.length,(r,u)=>{
    const y=levels[r],a=u*Math.PI*2
    let j=1
    while(j<rows.length-1&&rows[j][0]<y)j++
    const v=rows[j-1],w=rows[j],t=clamp((y-v[0])/(w[0]-v[0]))
    const at=k=>v[k]+(w[k]-v[k])*t
    const dx=power(Math.sin(a),at(5)),dz=power(Math.cos(a),at(5))
    m.v(dx*(at(1)+extra),y,at(4)+dz*(at(2)+extra),tone,joint(y),1-.14*dx*dx)
  })
}

function neckline(m,s,b,style){
  const {cut,front,main,lining,accent}=style
  const smart=['blazer','vest','trench','shirt','shortshirt'].includes(cut)
  const high=cut==='rib'||cut==='shell'
  const vneck=smart||cut==='cardigan'||cut==='polo'||cut==='utility'||cut==='denim'
  const inner=['blazer','vest','trench','cardigan','denim','utility'].includes(cut)
  const col=inner?lining:cut==='polo'?lining:main
  const shape=y=>blend(b.hips,b.spine,smooth(94,120,y))
  const neckY=high?152.84:smart?150.73:149.66
  const bottom=inner?(cut==='vest'?131.59:cut==='blazer'||cut==='trench'?115.4:122.1):vneck?141.8:144.84
  if(inner){
    // Inset shirt or tee inside a V opening.
    m.grid(15,19,(r,u)=>{
      const t=r/18,v=u*2-1,x=v*(.21+6.32*t)
      const y=bottom+(145.47-bottom)*t+2.72*t*v*v
      m.v(x,y,front(x,y)+.53,lining,shape(y),.93-.19*v*v)
    },false)
  }
  const points=[]
  for(let i=0;i<=24;i++){
    const t=i/12-1,x=t*6.44
    const y=(smart?144.77:145.36)+t*t*(smart?3.5:2.84)
    points.push([x,y,front(x,y)+.7])
  }
  // A shaped knit yoke closes the front of a high neck or a hood.
  if(high||cut==='hoodie'){
    m.grid(25,8,(r,u,i)=>{
      const t=r/7,a=(u-.5)*2.4
      const [x,y,z]=points[i]
      const xx=x+(Math.sin(a)*7.52-x)*t
      const lower=y-2.03,zz=front(x,lower)+.48
      m.v(xx,lower+t*(neckY-lower),zz+(Math.cos(a)*7.79+1.08-zz)*t,col,b.spine,.92+.07*Math.cos(a*10))
    },false)
  }
  if(vneck||high||cut==='hoodie'){
    m.grid(31,4,(j,u)=>{
      const a=.74+u*(Math.PI*2-1.48)
      const y=[146.11,neckY-.48,neckY,neckY-.97][j]
      const w=[8.1,7.54,7.46,6.02][j]
      m.v(Math.sin(a)*w,y+.59*Math.sin(a)**2,Math.cos(a)*w+.34,col,b.spine,j===3?.62:.93)
    },false)
  }
  if(!high&&cut!=='hoodie')m.tube(points,tint(col,.69),b.spine,smart?.21:.48,7)
  if(smart||cut==='polo'){
    for(const side of sides){
      m.grid(7,7,(r,u)=>{
        const t=r/6, x=side*((1-u)*(1.05+2.46*t)+u*(5.25+1.57*t))
        const y=(1-u)*(145.61-4.9*t)+u*(150.34-4.86*t)
        m.v(x,y,front(x,y)+1.06+.49*t,col,b.spine,1.01-.14*t)
      },false,side===1)
    }
  }
  if(cut==='hoodie'||cut==='shell'){
    // Gathered hood around the rear shoulder, including its inner facing.
    const rim=[]
    m.grid(35,8,(j,u)=>{
      const a=.91+u*(Math.PI*2-1.82),side=Math.sin(a),rear=(1-Math.cos(a))*.5
      const y=[143.8,144.7,147.3,150.4,152.4,151.2,148.1,147.3][j]
      const w=[10.3,12.3,13.41,12,10.91,9.31,7.62,7.21][j]
      const x=side*w,z=(w+1.86)*Math.cos(a)-4.71*rear
      const v=y-(j<4?9.54:3.47)*rear+.62*Math.cos(4*a+j*.77)
      m.v(x,v,z,j<5?main:lining,b.spine,.88+.11*Math.cos(7*a+j*.89))
      if(j===4)rim.push([x,v,z])
    },false)
    m.tube(rim,lining,b.spine,.42,6,[0,1,0])
    if(cut==='hoodie')for(const side of sides){
      const path=[]
      for(let j=0;j<=7;j++){
        const x=side*(3.28+.46*Math.sin(j*.73))
        const y=145.92-2.13*j+side*.079*j
        path.push([x,y,front(x,y)+1.07])
      }
      m.tube(path,lining,b.spine,.207,6)
      m.tube([path[6],path[7]],accent,b.spine,.326,6)
    }
  }
}

function details(m,s,b,style){
  const {cut,front,hem,joint,lining,accent,main}=style
  const darken=tint(main,.63),lit=tint(main,1.18)
  const pos=(x,y,k=.62)=>[x,y,front(x,y)+k]
  const path=(pts,color,r=.18,offset=.61)=>{
    m.tube(pts.map(([x,y])=>pos(x,y,offset)),color,joint,r,6,[0,0,1],2)
  }
  function button(x,y,color=brass,w=.64,raise=.86){
    m.oval(...pos(x,y,raise),w,w,.26,color,joint(y),9,5)
  }
  function patch(x,y,width,height,color,offset=.41,notch=0){
    m.grid(7,6,(i,u)=>{
      const dx=(2*u-1),xx=x+dx*width
      const yy=y+(i/2.5-1)*height+notch*(1-i/5)*Math.abs(dx)**2
      m.v(...pos(xx,yy,offset),color,joint(yy),.96-.087*dx*dx+.045*i/5)
    },false)
  }
  // Piped patch pockets. The flap is a separate shallow layer.
  function pocket(side,x,y,w,h,flap){
    const cx=x*side
    patch(cx,y,w,h,darken,.41,.83)
    patch(cx,y+.14,w-.21,h-.13,lit,.56,.78)
    if(flap){
      patch(cx,y+h-1.24,w+.19,1.77,main,.92,.81)
      button(cx,y+h-1.42,brass,.39,1.29)
    } else path([[cx-w,y+h],[cx,y+h-.29],[cx+w,y+h]],darken,.21,.87)
  }
  function placket(start,end,color,width){
    const pts=[]
    for(let i=0;i<=14;i++){
      const y=hem+start+(end-hem-start)*i/14
      pts.push([...pos(0,y,.67),width,.31])
    }
    m.tube(pts,color,joint,width,8)
  }
  if(cut==='blazer'||cut==='trench'){
    for(const side of sides){
      // The two changes of direction between lapel and collar form a notch.
      const nodes=[[.36,.74,115.04],[1,3.87,120.15],[2.41,7.19,128.37],
        [4.1,10.61,137.06],[4.57,11.82,140.24],[4.93,9.17,140.79],
        [5.07,11.46,142.48],[6.46,8.13,149.39]]
      m.grid(7,nodes.length,(i,u)=>{
        const [inset,edge,y]=nodes[i],x=side*(inset+(edge-inset)*u)
        m.v(...pos(x,y,1.01+.63*Math.sin(Math.PI*u)),main,joint(y),1.04-.27*u+.13*Math.sin(3.14*u))
      },false,side<0)
      path([[side*.29,115],[side*2.29,128],[side*4.16,137],[side*6.48,149.11]],darken,.14,1.17)
      patch(side*11.58,105.76,4.11,1.47,main,.88)
      path([[side*7.62,107],[side*11.42,107.28],[side*15.76,106.78]],darken,.22,.96)
      if(cut==='trench'){
        for(let j=0;j<3;j++)button(side*4.82,104.47+10.36*j,dark,.77)
        path([[side*8.79,148.68],[side*12.88,146.3],[side*16.26,143.3]],lit,.72)
        button(side*10,147.94,dark,.56,1.18)
      }
    }
    if(cut==='blazer'){
      for(let j=0;j<2;j++)button(.37,108.3+7.87*j,dark,.72)
      path([[-15.67,133.82],[-12.94,133.31],[-9.31,132.92]],darken,.45,.71)
      path([[-15.06,134.4],[-12.74,134.15],[-9.56,133.67]],lining,.42,.87)
    }else{
      band(m,style,108.11,112.17,main,.86)
      patch(0,110.16,2.65,2.33,brass,1.29)
      patch(0,110.16,2.17,1.84,darken,1.46)
      path([[-.06,110.19],[1.48,110.19],[6.86,109.93],[9.42,106.08],[11.89,98.71]],main,1.17,1.74)
    }
  }
  if(cut==='shirt'||cut==='shortshirt'){
    placket(.31,145.38,lit,.94)
    for(let i=0;i<7;i++)button(0,102.24+6.62*i,lining,.43,1.05)
    pocket(1,10.87,130.94,4.19,4.74,false)
    if(cut==='shortshirt')pocket(-1,10.87,130.94,4.19,4.74,false)
    else for(const side of sides)path([[side*8.11,101],[side*6.2,113.74],[side*8.22,123.69]],tint(main,.78),.13,.48)
  }
  if(cut==='vest'||cut==='cardigan'||cut==='denim'||cut==='utility'){
    const start=cut==='vest'?131.4:121.88
    if(cut!=='vest'){
      placket(.17,start+.12,cut==='utility'?dark:darken,.91)
      for(let i=0;i<4;i++)button(.17,hem+2.18+5.69*i,cut==='utility'?accent:brass,.55,1.1)
    }
    for(const side of sides){
      path([[0,start],[side*1.68,start+(148-start)*.25],[side*3.34,(start+148)*.5],[side*6.31,148]],
        cut==='vest'?accent:darken,.69,1.17)
      if(cut==='utility'){
        pocket(side,10.77,107.82,5.39,6.28,true)
        pocket(side,10.21,131.64,4.85,5.37,true)
        path([[side*6.67,123.53],[side*10.61,123.51],[side*15.41,123.28]],accent,.47,.82)
      }
      if(cut==='denim'){
        pocket(side,10.67,133,4.3,4.21,true)
        for(const dx of [0,.39]){
          path([[side*(6.07+dx),99.62],[side*(6.87+dx),113],[side*(6.66+dx),127.91]],accent,.098)
        }
      }
      if(cut==='cardigan')pocket(side,10.63,108.56,4.26,5.32,false)
    }
    if(cut==='vest'){
      band(m,style,100.41,101.21,accent)
      for(let row=0;row<2;row++)for(let j=-2;j<=2;j++){
        const y=113+row*9.37,x=j*6.1
        m.grid(5,7,(i,u)=>{
          const r=i/3-1,xx=x+(u*2-1)*2.92*(1-Math.abs(r)),yy=y+r*4.59
          m.v(...pos(xx,yy,.48),(j+row)%2?darken:accent,joint(yy))
        },false)
        path([[x-3.01,y],[x,y+4.56],[x+3.01,y]],lining,.123,.74)
      }
    }
    if(cut==='denim')band(m,style,hem+.21,hem+3.34,darken,.53)
  }
  if(cut==='tweed'||cut==='varsity'){
    const varsity=cut==='varsity'
    placket(.15,145.23,varsity?darken:accent,varsity?.83:1.38)
    for(let i=0;i<7;i++)button(.26,hem+2.39+i*(143.04-hem)/6,varsity?lining:brass,.69,1.19)
    band(m,style,hem+.92,hem+1.96,varsity?lining:accent,.46)
    for(const side of sides){
      if(!varsity){
        pocket(side,10.55,132.06,3.58,3.14,false)
        pocket(side,10.17,112.23,4.29,3.67,false)
        for(const y of [116.24,135.31])path([[side*6.18,y],[side*10.34,y],[side*14.42,y]],accent,.62,1.02)
      } else {
        path([[side*10.46,105.29],[side*13.16,109.44],[side*15.49,114.46]],lining,.61,.72)
      }
    }
    if(varsity){
      const letter=[[12.59,138.62],[10.17,139.71],[7.04,138.24],[7.11,135.67],[11.93,133.89],
        [12.78,131.6],[10.04,129.64],[6.98,130.61]]
      path(letter,accent,1.22,1.12)
      path(letter,lining,.73,2.13)
    }
  }
  if(cut==='polo'){
    placket(137.26-hem,145.17,lining,1.19)
    for(let i=0;i<2;i++)button(.08,139.38+i*3.44,main,.49,1.11)
    band(m,style,132.11,134.27,lining)
    band(m,style,130.24,131.18,accent)
  }
  if(cut==='hoodie'){
    m.grid(19,10,(i,u)=>{
      const t=i/9,x=(u*2-1)*(13.37-5.43*t)
      const y=hem+7+13.89*t
      m.v(...pos(x,y,.77+.76*Math.sin(t*3.14)),main,joint(y),.86+Math.sin(t*3.14)*.16)
    },false)
    for(const side of sides){
      path([[side*13.41,hem+7],[side*10.74,hem+13.94],[side*8.1,hem+20.77]],darken,.51,1.14)
    }
    for(let j=0;j<3;j++)path([[-2.26+j*2,133.71],[-1.16+j*2,130.66]],lining,.38)
  }
  if(cut==='shell'||cut==='sprint'){
    placket(cut==='shell'?.19:31.89,cut==='shell'?148.27:145.36,dark,.63)
    for(const side of sides){
      path([[side*.91,129.48],[side*8.14,133.71],[side*15.22,136.13],[side*19.02,135.89]],accent,.64,.76)
      path([[side*14.72,109.63],[side*15.74,115.67],[side*17.32,123.26]],darken,.34)
    }
    if(cut==='shell'){
      band(m,style,127.46,129.39,accent)
      path([[0,143.81],[.07,137.68]],accent,.41,1.22)
    }
  }
  if(cut==='mariner')for(let i=0;i<8;i++)band(m,style,103+i*4.66,104.87+i*4.66,lining,.48)
  if(cut==='graphic'){
    // Sunset, skyline and waves printed on the chest.
    m.oval(...pos(0,129.23,.62),8.14,8.14,.83,accent,b.spine,28,8)
    for(let i=0;i<5;i++){
      const x=-6.21+i*2.96,h=[2.74,4.64,7.36,3.74,5.67][i]
      patch(x,121.97+h,1.3,h,lining,1.61)
    }
    for(let j=0;j<2;j++){
      const pts=[]
      for(let i=-9;i<=9;i++)pts.push([i,120.69+j*2.47+.42*Math.sin(i*.77)])
      path(pts,j===0?lining:main,.54,2.21)
    }
  }
}

// The chase camera usually sees the back. Use construction seams on work
// jackets and artwork on sportswear, following the same spine weights.
function reverseSide(m,style){
  const {cut,hem,joint,back,lining,accent,main}=style
  const shade=tint(main,.61), light=tint(main,1.24)
  const point=(x,y,d=.49)=>[x,y,back(x,y)-d]
  function sew(points,color,r=.18,d=.49,steps=2){
    m.tube(points.map(([x,y])=>point(x,y,d)),color,joint,r,5,[0,0,-1],steps)
  }
  function horizontal(y,dy,color,w=.19,d=.49){
    const p=[]
    for(let i=-12;i<=12;i++)p.push([i*1.51,y+dy*(i/12)**2])
    sew(p,color,w,d,1)
  }
  function dart(x1,x2,y1,y2,color){
    const p=[]
    for(let i=0;i<=10;i++){
      const t=i/10
      p.push([x1+(x2-x1)*t,y1+(y2-y1)*t])
    }
    sew(p,color,.13,.46,1)
  }
  if(cut==='trench'||cut==='blazer'){
    dart(0,0,hem+.49,146.67,shade)
    for(const side of sides){
      dart(8.31*side,10.71*side,111.47,135.38,shade)
      sew([[5.36*side,hem+.27],[5.68*side,hem+6.31],[5.37*side,hem+12.41]],shade,.26)
    }
    if(cut==='trench'){
      // A rain cape lifts away from the back, with a centre stud.
      m.grid(27,8,(i,u)=>{
        const v=2*u-1,t=i/7
        const x=v*(18.59-3.21*t), y=132.71+4.15*v*v+t*(13.31-4.96*v*v)
        m.v(...point(x,y,.61+.96*(1-t)),main,joint(y),1.12-.24*v*v)
      },false,true)
      horizontal(132.74,3.96,shade,.21,1.56)
      m.oval(...point(0,134.63,1.74),.72,.72,.31,dark,joint(134.63),8,5)
      horizontal(109.89,.11,shade,.37,1.21)
      for(const side of sides){
        const x=side*11.71
        sew([[x,107.37],[x,110.12],[x,112.83]],light,.72,1.19)
      }
    }
  }
  if(cut==='shirt'||cut==='shortshirt'||cut==='denim'||cut==='tweed'){
    const denim=cut==='denim'
    horizontal(denim?134.39:138.31,denim?3.07:1.26,shade,.27)
    horizontal(denim?134.97:138.91,denim?3.07:1.26,denim?accent:light,.124)
    for(const side of sides)dart(side*(denim?8.36:1.31),side*(denim?11.11:.93),hem+3.17,denim?135.47:138.29,denim?accent:shade)
  }
  if(cut==='sprint'||cut==='shell'){
    for(const side of sides){
      const stripe=[]
      for(let i=0;i<8;i++)stripe.push([side*(i*2.43+.49),130.74+4.24*Math.sin(i*.21)])
      sew(stripe,accent,.58)
      sew(stripe.map(([x,y])=>[x,y-1.67]),lining,.27)
    }
    if(cut==='sprint'){
      for(let i=0;i<3;i++)sew([[-2.44,124.91-i*3.11],[0,123.58-i*3.11],[2.44,124.91-i*3.11]],accent,.53)
    }
  }
  if(cut==='utility'){
    horizontal(133.11,.82,shade,1.23)
    horizontal(133.11,.82,accent,.36,1.43)
    for(let i=0;i<4;i++){
      const x=i*4.6-7.1
      sew([[x,122.4],[x,126.8],[x,131.19]],light,1.04,.91)
    }
  }
  if(cut==='varsity'){
    // Two stitched numerals, mirrored in model space for the rear view.
    const zero=[[3.2,135.63],[4.66,137.27],[9.32,137.27],[10.98,135.28],[10.98,120.86],
      [9.32,119.07],[4.66,119.07],[3.2,120.86],[3.2,135.63]]
    const seven=[[-.48,137.16],[-10.39,137.16],[-7.09,129.81],[-4.47,123.27],[-3.12,118.72]]
    // Subdivide the long strokes to keep the thread on the fabric.
    for(const glyph of [zero,seven]){
      const samples=[]
      for(let i=1;i<glyph.length;i++){
        const [x,y]=glyph[i-1],[u,v]=glyph[i],n=Math.ceil(Math.hypot(u-x,v-y)/2.29)
        for(let j=0;j<n;j++)samples.push([x+(u-x)*j/n,y+(v-y)*j/n])
      }
      samples.push(glyph.at(-1))
      sew(samples,accent,1.53,.51,1)
      sew(samples,lining,1.11,1.14,1)
    }
    horizontal(140.64,1.29,shade,.17)
  }
  if(cut==='graphic'){
    for(const r of [3.72,6.56,8.74,9.93]){
      const circle=[]
      for(let i=0;i<=31;i++)circle.push([r*Math.sin(i*2*Math.PI/31),128.11+r*Math.cos(i*2*Math.PI/31)])
      sew(circle,r===3.72?accent:lining,r===3.72?1.12:.56,.48,1)
    }
    for(const side of sides){
      const wave=[]
      for(let i=0;i<14;i++)wave.push([side*(8.11+i*.61),128.11+2.16*Math.sin(i*.86)])
      sew(wave,accent,.52,.97)
    }
  }
  if(cut==='polo'||cut==='mariner'){
    const patch=cut==='polo'?lining:accent
    sew([[-1.62,143.14],[0,141.31],[1.62,143.14]],patch,.47)
    sew([[-1.61,141.71],[0,139.96],[1.61,141.71]],accent,.24)
  }
}

export function tailor(m,p,s,b,look,cloth){
  const main=tint(cloth,.957)
  const style=body(m,s,b,look,main)
  for(const side of sides)sleeve(m,p,s,b,look,side,main)
  neckline(m,s,b,style)
  details(m,s,b,style)
  reverseSide(m,style)
  if(p.details)adorn(m,s,b,look,style.front)
}
