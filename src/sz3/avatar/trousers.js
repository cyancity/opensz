import { blend, smooth, tint } from './modeling.js'

export function trousers(m,p,s,b,cloth,look){
  const fabric=tint(p.pants), crease=tint(fabric,.72), top=tint(fabric,.84)
  const hem=s.hip
  const cut=look?.bottom
  const short=cut==='pleat'||cut==='shorts'||cut==='skort'
  const pocket=tint(fabric,.96,0x887769,.15)
  m.loft([[83.86,6.41*hem,4.31,0,-.6,.71,.71],[86.3,12.24*hem,6.87,0,-.54,.75,.86],
    [90.2,16.55*hem,8.47,0,-.47,.77],[95.92,17.87*hem,10.16,0,-.33,.78,.79],
    [100.42,16.77*hem,11.03,0,0,.84,.73],
    ...(look?[[104.56,16.28*hem,10.21,0,0,.91,.68]]:[])],top,b.hips,24)
  for(const side of [-1,1]){
    const thigh=b['thigh'+side], knee=b['shin'+side]
    const joint=y=>y>83?blend(thigh,b.hips,smooth(83,98,y)):blend(knee,thigh,smooth(46,58,y))
    const x=s.leg*side, w=hem*(s.female?.968:1)
    if(short){
      summerLeg(m,p,s,look,x,w,side,joint,fabric)
      shoes(m,s,x,side,b['foot'+side],cloth,look)
      continue
    }
    if(cut==='cuff'||look?.shoe==='loafer'){
      m.loft([[7.64,3.53*w,4.75*w,x,.17],[15.77,3.81*w,4.97*w,x,-.49],
        [24.97,4.43*w,5.39*w,x,-.56]],cut==='cuff'?0xe1dfd5:0x34323b,knee,14)
    }
    const rows=[
      [11.52,5.78,6.53,.46,-.12,.82,.69],[12.21,6.08,6.88,.51,-.07,.82,.86],
      [14.82,6.14,6.92,.46,-.11,.81,.94],[15.31,6.19,6.96,.45,-.17,.81,.73],
      [16.74,6.5,7.39,.48,-.49,.84,1.05],[18.64,6.64,7.62,.41,-.55,.87,.91],
      [19.78,6.23,7.41,.36,-.62,.91,.88],[23.91,6.51,7.56,.32,-.72],
      [31.48,7.34,8.38,.15,-.82],[37.77,7.54,8.49,.06,-.74],
      [43.54,7.12,7.54,.05,-.25],[46.31,7.43,7.74,.02,.04,1,1.02],
      [48.77,7.09,7.49,.02,.39,1,.83],[50.51,7.5,7.93,0,.67,.97],
      [53.75,7.31,8.03,-.03,.67,.96,.94],[55.65,7.68,8.26,-.08,.58,1,1.06],
      [57.38,7.59,8.36,-.15,.67,.97,.86],[60.62,7.93,8.66,-.17,.61],
      [69.85,8.65,9.54,-.34,.36],[76.94,9.13,10.34,-.63,-.12],
      [82.78,9.41,10.85,-.79,-.34,.91,.92],[86.36,9.48,11.32,-.85,-.59,.93,.86],
      [91.1,9.53,11.31,-1.01,-.76,.95,.87],[96.79,8.79,10.45,-1.26,-.35,.96,.68],
    ].map(([y,rx,rz,dx,z,n=1,k=1])=>{
      const low=1-smooth(13,81,y),atHem=1-smooth(13,45,y)
      if(cut==='wide'){
        const shift=smooth(58,84,y)
        rx=10.64+(rx-10.64)*shift
        rz=10.91+(rz-10.91)*shift
        dx+=atHem*.36
        n=.84+.16*shift
      }
      if(cut==='straight'){
        rx+=2.54*low;rz+=1.95*low
        y-=1.12*atHem
      }
      if(cut==='flare'){
        rx+=4.31*atHem-.26*(1-low)
        rz+=4.84*atHem-.31*(1-low)
        y-=1.64*atHem
      }
      if(cut==='cuff'){
        y+=6.61*atHem;rx+=1.03*low;rz+=1.14*low
      }
      if(cut==='jog'){
        rx+=.71*low-1.49*(1-smooth(14.1,16.7,y))
        rz+=.69*low-1.71*(1-smooth(14.1,16.7,y))
      }
      if(cut==='fit'){
        rx-=1.19*low+.49;rz-=1.14*low+.56
      }
      if(cut==='cargo'){
        rx+=1.03*(1-smooth(53,81,y));rz+=.91*(1-smooth(53,81,y))
      }
      if(cut==='taper'){rx-=.49*low;rz-=.31*low}
      return [y,w*rx,w*rz,x+dx*side,z,n,k]
    })
    m.loft(rows,fabric,joint,20,(q,a,xx,zz,i)=>{
      const ankle=smooth(0,4,i)*(1-smooth(6,8,i))
      const knee=smooth(9,12,i)*(1-smooth(15,18,i))
      const relaxed=cut==='jog'||cut==='cargo'||!look
      const bunch=(ankle+knee)*(relaxed?1:cut==='fit'?.16:.28)
      if(!relaxed)q.light=.67*q.light+.33
      q.light*=.9+.11*side*xx+.089*bunch*Math.sin(4*a+i*1.54)
      q.y+=bunch*(1.38*Math.sin(a+side*i*1.59)+.65*Math.cos(a*3+i))
      q.z+=bunch*.45*Math.sin(3*a+i)
      if (i>=19 && xx*side<0) {
        const mix=smooth(78,91,q.y)
        const [,,d,cx,z]=rows[i]
        q.x+=(cx*(1-Math.abs(xx)**.45)-q.x)*mix
        q.z+=(z+Math.sign(zz)*d*Math.abs(zz)**.57-q.z)*mix
      }
      if(i<3)q.color=cut==='cuff'?tint(fabric,1.21,0xdeebed,.11):top
    })
    const outseam=rows.slice(1,22).map(([y,w,d,xx,z])=>[xx+side*(w+.028),y,z,.095])
    m.tube(outseam,crease,joint,.084,5)
    if(cut==='cargo'){
      const cx=x+side*8.34*w
      const pouch=(lo,hi,dx,dy,tone)=>m.loft([[lo,dx-.23,5.53,cx,dy,.43,.74],
        [lo+.73,dx,6.11,cx,dy,.43,.99],[hi,dx,6.12,cx,dy,.42]],tone,joint,16)
      pouch(62.17,76.03,2.51,.11,fabric)
      pouch(72.46,76.47,2.84,.18,crease)
      m.oval(cx+side*2.93,74.26,.04,.17,.58,.58,look.accent,thigh,8,4)
    }
    if(cut==='jog'){
      const stripe=rows.slice(5,21).map(([y,w,d,xx,z])=>[xx+side*(w+.11),y,z+.61,.39,.22])
      m.tube(stripe,look.accent,joint,.27,5,[side,0,0])
    }
    if(cut==='wide'||cut==='straight'||cut==='flare'){
      const creaseLine=rows.slice(1,21).map(([y,w,d,xx,z])=>[xx,y,z+d+.04])
      m.tube(creaseLine,tint(fabric,.89),joint,.142,5)
    }
    const hip=x+side*7.31*w
    m.tube([[hip,80.42,4.25],[hip-.21*side,84.42,5.31],[hip-2.32*side,90.31,8.41],
      [hip-2.99*side,92.71,8.72]],pocket,joint,.18,6)
    shoes(m,s,x,side,b['foot'+side],cloth,look)
  }
}

function summerLeg(m,p,s,look,x,w,side,joint,fabric){
  const pleat=look.bottom==='pleat', sporty=look.bottom==='shorts'
  const length=sporty?(s.female?64.11:59.04):pleat?65.82:69.86
  const fit=s.female?.96:1
  const calf=[
    [9.12,3.94,4.63,.11],[15.23,3.43,4.26,-.12],[23.43,4.26,4.91,-.82],
    [31.27,5.48,6.46,-1.16],[37.22,5.97,6.82,-1.04],[42.12,5.44,6.37,-.57],
    [48.36,5.25,5.9,.09],[51.2,5.24,6.12,.59],[53.35,5.37,6.08,.68],
    [55.44,5.51,6.06,.45],[60.34,6.28,6.91,.13],[66.92,7.04,7.78,-.11],
    [73.66,7.94,8.44,-.57],[80.52,8.14,8.97,-.61],
  ]
  const boot=look.shoe==='boot'
  m.loft(calf.slice(boot?3:0).map(([y,rx,rz,z])=>[y,rx*w*fit,rz*w*fit,x,z]),p.skin,joint,18,(q,a,xx)=>{
    q.light*=.95+.047*side*xx-.28*smooth(length-6,length+3,q.y)
    if(q.y>58)q.x-=side*.37*smooth(58,76,q.y)
  })
  if(boot){
    m.loft([[7.72,4.97,6.21,x,.31],[12.32,5.11,6.41,x,.19],[15.18,5.17,6.74,x,-.27],
      [26.18,6.22,7.16,x,-.61],[34.47,6.94,7.63,x,-.82],[39.87,7.06,7.73,x,-.91]],0x40353a,joint,18)
    m.loft([[37.63,7.33,7.98,x,-.91],[40.32,7.41,8.02,x,-.92]],0x332b2c,joint,18)
  } else {
    const high=look.shoe==='loafer', top=high?34.92:look.shoe==='court'?26.1:18.94
    const sock=high?0x293047:0xebe8de
    const ring=y=>{
      const k=calf.findIndex(v=>v[0]>y),a=calf[k-1],b=calf[k],t=(y-a[0])/(b[0]-a[0])
      const at=i=>a[i]+(b[i]-a[i])*t
      return [y,at(1)*w*fit+.37,at(2)*w*fit+.37,x,at(3)]
    }
    const leg=[10.1,15.01,top-2.84,top-2.18,top-1.08,top-.47,top]
    if(top>31)leg.splice(2,0,23.27,30.01)
    m.loft(leg.map(ring),sock,joint,16,(q,a,xx,zz,i)=>{
      if(!high && (i===leg.length-3||i===leg.length-4))q.color=look.accent
    })
  }
  // Divided pleated panels follow the individual thigh bones through a
  // stride or jump. A unibody rigid skirt would intersect the lifted knee.
  const width=sporty?8.79:pleat?11.87:10.72
  const rows=[
    [length,width,sporty?9.31:13.16],[length+.54,width+.09,sporty?9.56:13.28],
    [length+1.44,width+.03,sporty?9.64:13.33],[length+2.43,width,sporty?9.77:13.41],
    [length+4.04,width-.06,sporty?9.8:13.29],[79.77,sporty?9.34:11.3,sporty?10.75:13.22],
    [85.21,10.21,12.57],[91.62,9.26,11.31],[97.41,8.19,9.99],[102.62,7.96,9.43],
  ].map(([y,rx,rz])=>[y,rx*w,rz*w,x-side*smooth(76,98,y)*1.06,-.2,sporty?.91:.56])
  m.loft(rows,fabric,joint,pleat?54:24,(q,a,xx,zz,i)=>{
    const outside=xx*side
    const fold=pleat?Math.cos(a*14)*(1-smooth(82,98,q.y)):0
    q.light*=.89+.11*outside+fold*.16
    q.z+=fold*.47*zz
    q.x+=fold*.36*xx
    q.y+=(sporty?1.64:1.17)*outside*(1-smooth(length+4,85,q.y))
    if(outside<0&&q.x*side<.22){
      q.x=side*Math.max(.046,side*q.x+.1)
      q.z+=side*.17
    }
    if(sporty && outside>.78)q.color=look.accent
    if(i===2||i===3)q.color=pleat?look.lining:tint(fabric,.84)
  })
}

function shoes(m,s,x,side,foot,cloth,look){
  const t=s.female?.917:1
  const ivory=0xedeadf,sole=0x2a3241,leather=0xc9c7ba
  const formal=look?.shoe==='loafer', boot=look?.shoe==='boot', hiker=look?.shoe==='hiker'
  const leatherShoe=formal||boot||hiker
  const hide=hiker?0x745341:boot?0x40353a:0x39313a
  const accent=tint(look?.accent??cloth,.68,0x233647,.28)
  const last=(rows,tone)=>{
    m.loft(rows.map(([y,w,d,z,n=.77,k=1])=>[y,w*t,d*t,x,z*t,n,k]),tone,foot,22,(q,a,xx,zz)=>{
      const front=smooth(.06,.88,zz)
      q.x-=side*front*.67
      q.y+=Math.pow(Math.max(0,zz),4)*.94
      q.x+=xx*(front*.31-.22*Math.cos(zz*3.11))
      q.light*=.94+.06*Math.cos(a*3)
    })
  }
  last([[0,5.55,13.81,5.69],[.39,5.75,14.12,5.7],[1.37,5.84,14.24,5.68]],sole)
  for(let i=0;i<7;i++){
    const z=(-4.37+i*2.78)*t
    const width=(i===0 || i===6 ? 3.39 : 4.37)*t
    m.tube([[x-width,.038,z],[x,.021,z+.97],[x+width,.038,z]],0x434e5e,foot,.102,4,[0,1,0])
  }
  last([[.79,5.92,14.21,5.75,.78,.74],[1.58,6.17,14.47,5.69],
    [3.29,6.16,14.48,5.63],[3.96,5.94,14.16,5.62,.78,.94]],leatherShoe?0x28272a:ivory)
  last([[3.83,5.79,13.98,5.62,.76,.74],[4.77,5.77,13.73,5.53,.74],
    [5.64,5.69,13.38,5.36,.77],[6.47,5.58,12.11,4.36,.84],[7.43,5.26,10.48,3.22,.83],
    [9.52,5.02,8.29,1.18,.88],[11.46,4.91,7.19,.48,.9],[12.13,4.75,6.52,.2,.93,.73]],leatherShoe?hide:0xe6e3d9)
  if(boot)return
  if(hiker){
    const cuff=19.76,w=6.79,d=7.16
    last([[9,5.31,8.54,1.28],[12.37,5.59,7.61,.49],[16.49,5.94,6.98,.14],
      [cuff-2.66,w,d,-.52],[cuff,w+.21,d+.18,-.54]],hide)
    last([[cuff-2.53,w+.43,d+.43,-.51],[cuff+.36,w+.58,d+.42,-.54]],0x332b2c)
  }
  if(formal){
    const shine=tint(hide,1.33)
    m.tube([[x-4.78*t,6.19,10.87*t],[x,8.89,11.13*t],[x+4.79*t,6.19,10.87*t]],
      shine,foot,1.04,8,[0,1,0],4)
    m.tube([[x-2.36,9.13,11.7*t],[x,9.77,11.63*t],[x+2.36,9.13,11.7*t]],0xc3a565,foot,.223,6,[0,1,0],3)
    return
  }
  last([[10.61,5.16,7.39,.41],[12.42,5.02,7.04,.25],[13.71,4.91,6.67,.11]],sole)
  // Stitched toe cap, laces over a tongue, padded heel pull and side panels.
  const toe=[]
  for(let i=0;i<15;i++){
    const a=-1.47+2.94*i/14
    toe.push([x+(5.76*Math.sin(a)-side*.57)*t,5.28+.83*Math.cos(a),t*(12.76+6.4*Math.cos(a)),.21])
  }
  m.tube(toe,hiker?0x453430:leather,foot,.22,5,[0,1,0])
  m.tube([[x,6.32,14.35*t,2.17,.35],[x,7.75,12.1*t,2.21,.48],[x,10.56,8.72*t,2.32,.55],
    [x,13.11,6.38*t,2.08,.51]],0xb5b8b3,foot,.51,7,[0,1,1])
  for(let i=0;i<4;i++){
    const k=i/3
    const z=(14.04-4.39*k)*t, y=7.21+3.48*k
    m.tube([[x-2.5*t,y-.31,z],[x,y+.24,z-.15],[x+2.51*t,y-.11,z-.49]],0xfffbef,foot,.195,6,[0,1,0])
  }
  for(const sign of [-1,1]){
    const dx=x+sign*5.38*t
    m.tube([[dx,7.72,-3.92*t,.41,.26],[x+sign*5.71*t,5.36,.18,.68,.33],
      [x+sign*5.91*t,5.17,6.45*t,.61,.36],[dx,6.56,10.03*t,.21,.16]],accent,foot,.44,6,[sign,0,0],2)
    m.tube([[dx,7.44,-3.41*t],[x+sign*5.87*t,4.18,1.3]],leather,foot,.28,5,[sign,0,0])
  }
  m.tube([[x,4.2,-8.57*t,1.72,.34],[x,8.13,-7.54*t,1.65,.43],[x,11.17,-6.93*t,1.31,.4]],accent,foot,.53,7)
  m.tube([[x,9.27,-7.32*t,.77,.21],[x,13.6,-7.31*t,.66,.36],[x,14.73,-6.41*t,.63,.34],
    [x,12.1,-6.04*t,.5,.28]],0xe19954,foot,.4,6)
}
