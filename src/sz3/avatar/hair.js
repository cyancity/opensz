import { blend, smooth, tint } from './modeling.js'

const pi=Math.PI, tau=pi*2

// A fitted scalp under individual tapered locks. At the back the hairline
// follows the nape; around the temples it rises to clear the ears.
export function hair(m,p,s,b,headwear){
  const base=tint(p.hairColor,1.58,0x766568,.033)
  const bone=b.head, h=s.head
  const parted=p.hair==='part', crop=p.hair==='crop', pony=p.hair==='pony', bob=p.hair==='bob'
  const bun=p.hair==='bun', wave=p.hair==='wave', buzz=p.hair==='buzz', curtain=p.hair==='curtain'
  const top=181.03+(parted?.46:0)
  const highlight=tint(base,1.26,0xb9a093,.029)
  const deep=tint(base,.59)
  const volume=buzz?.19:parted?.36:bob||wave?.75:.19
  function scalp(a,t,lift=0){
    const d=Math.abs(Math.atan2(Math.sin(a),Math.cos(a)))
    const nape=smooth(1.52,2.51,d)
    const line=173.69-1.63*smooth(.73,1.14,d)-5.46*smooth(1.1,1.39,d)-9.1*nape+
      .43*Math.cos(4*a)+.21*Math.sin(7*a)
    const phi=Math.asin((line-168)/(top-168))
    const f=phi+(1.569-phi)*t
    const y=168+(top-168)*Math.sin(f)
    const r=f<0?1-.39*f*f:Math.cos(f)
    const ridges=.075*Math.sin(a*24-1.76*f)
    const rx=(9.14+volume+ridges)*h
    const rz=11.53+volume+ridges
    const temples=.56*Math.pow(Math.sin(2*a),2)*smooth(164,169,y)*(1-smooth(174,179,y))
    return [(r*rx+lift+temples)*Math.sin(a),y+lift*Math.sin(f),-.42+(rz*r+lift+temples)*Math.cos(a)]
  }
  const locks=[]
  const crown=m.xyz.length/3
  m.grid(96,18,(i,u)=>{
    const a=u*tau,t=Math.max(0,i-1)/16
    const [x,y,z]=scalp(a,t,i===0?-2.24:0)
    const k=.77+.27*t+.129*Math.cos(32*a+3.72*t)+.054*Math.sin(59*a+1.72*t)
    m.v(x,y+(i?0:.47),z,base,bone,i?k:k*.59)
  })
  function lock(nodes,tone,axis=[0,0,1],joint=bone,n=7,steps=3){
    const start=m.xyz.length/3
    m.tube(nodes,tone,joint,.2,n,axis,steps)
    locks.push({start,n,count:(nodes.length-1)*steps+1})
  }
  function loose(nodes,color,side=1){
    lock(nodes,color,[.14*side,.18,1],bone,10,4)
    for(let f=0;f<3;f++){
      const strand=nodes.map(([x,y,z,w,d],k)=>{
        const t=k/(nodes.length-1), lean=side*(f-1)*.73
        const end=t===1
        return [x+lean*w+.1*Math.sin(t*4+f*2),y-.13*f*t,z+d*(f===1?1:.69)+.034,
          end?.013:.034+.018*Math.sin(t*pi)]
      })
      lock(strand,f===1?highlight:base,[0,0,1],bone,4,3)
    }
  }
  // Curved guide strands break up the specular band across the crown.
  for(let i=0;i<36;i++){
    const a=1+i*(tau-2)/35
    const side=a>pi?-1:1
    const points=[]
    for (let j=0;j<=7;j++){
      const t=j/7
      const angle=a+side*((pony||bun?.52:.13)*t+.086*Math.sin(i*3.43+t*3.7))
      points.push([...scalp(angle,.029+.86*t,.008),.026+.079*Math.sin(t*pi)])
    }
    lock(points,i%3===1?highlight:deep,[Math.sin(a),0,Math.cos(a)],bone,4,1)
  }
  if (parted) {
    // Asymmetric part, swept over the forehead and tucked behind the ears.
    for(let i=0;i<7;i++){
      const t=i/6
      const nodes=[
        [-3.6+t*1.22,179.64-t*.34,1.6+3.98*t,1.09,.85],
        [-.73+t*1.45,181.22-2.81*t,3+4.62*t,1.59,1.16],
        [4.05-.66*t,179.28-4.33*t,4.42+4.93*t,1.51,1.21],
        [7.15-1.17*t,175.14-2.83*t,4.08+4.31*t,1.14,.92],
        [8.19-2.75*t,170.32-.03*t,3.24+5.13*t,.041,.062]
      ]
      lock(nodes,tint(base,.86+.24*Math.sin(i*3.21+1.4)),[0,.51,.86],bone,9)
      if(i%2===1)lock(nodes.map(([x,y,z],j)=>[x,y+(j===4?.05:.33),z+(j===4?.02:.94),j===4?.01:.091]),highlight,[0,0,1],bone,5)
    }
    for(let i=0;i<5;i++){
      const t=i/4
      lock([[-3.1,179.93-t*1.06,2.81+t*3.93,.91,.68],
        [-5.46,178.77-t*2.06,4.25+t*3.69,1.42,1.25],
        [-7.6,175.7-t*2.8,3.34+t*3.47,1.51,1.02],
        [-8.66+t*1.23,169.17,1.7+t*3.92,.07,.11]],
        tint(base,.85+.26*Math.cos(3.76*i)),[0,.28,1],bone,8)
    }
    loose([[-2.97,178.68,5.68,1.06,.46],[-.18,178.34,8.71,1.46,.69],[2.93,176.34,10.24,1.37,.65],
      [4.44,173.53,9.61,1.14,.61],[4.95,171.55,8.94,.61,.39],[5.91,169.84,7.93,.011,.014]],highlight)
    loose([[-3.18,178.43,6.26,.81,.54],[-1.29,176.58,9.77,1.34,.53],[.42,174.4,11.04,1.06,.51],
      [1.86,172.53,10.82,.92,.51],[2.79,171.12,10.46,.36,.28],[2.37,170.04,10.36,.018,.012]],base)
    loose([[-3.28,177.88,6.19,.44,.33],[-2.64,175.78,9.59,.64,.37],[-1.15,174.02,10.61,.43,.32],
      [-.12,172.63,10.55,.31,.27],[.51,170.71,10.51,.013,.014]],base)
    loose([[-3.4,179.04,5.52,.77,.54],[-5.81,176.73,7.11,1.23,.64],[-6.43,174.21,8.32,1.14,.52],
      [-6.09,171.86,8.26,.63,.42],[-5.06,170.17,8.98,.012,.02]],base,-1)
    loose([[-3.27,178.63,6.14,.54,.29],[-4.51,175.82,8.97,.91,.48],[-4.77,173.46,9.65,.69,.4],
      [-4.34,171.91,9.89,.32,.18],[-3.34,170.33,10.15,.018,.016]],highlight,-1)
  }
  if (crop){
    for(let i=0;i<17;i++){
      const a=-1.1+i*.135,w=.69+.25*Math.sin(i*1.21)
      const end=scalp(a-.068,0,.16)
      lock([[...scalp(a+.17,.67,.08),.52,.49],[...scalp(a+.14,.42,.68),w+.29,.68],
        [...scalp(a+.02,.12,.59),w,.76],[end[0]-.43,end[1]-.92,end[2]+.72,w*.59,.42],
        [end[0]+.34,end[1]-1.64-.74*Math.sin(i*4.68),end[2]+.87,.034,.028]],
      tint(base,.90+.25*Math.cos(4.13*i)),[Math.sin(a),.23,Math.cos(a)])
    }
  }
  if (buzz){
    for(let i=0;i<26;i++){
      const a=-1.14+i*.092
      lock([[...scalp(a,.006,.08),.18,.16],[...scalp(a+.012,.106,.28),.39,.33],
        [...scalp(a+.032,.28,.05),.11,.12]],i%3===0?highlight:base,[0,.22,1],bone,5,2)
    }
  }
  if(curtain){
    for(const side of [-1,1]){
      for(let i=0;i<8;i++){
        const t=i/7, lift=side>0?.58:.06
        lock([[-.74,179.74,.87+5.37*t,.61,.67],
          [side*3.94-.63,180.22+lift-2.69*t,1.92+6.21*t,1.58,1.31],
          [side*7.21-.44,177.81+lift-3.01*t,2.71+5.69*t,1.78,1.34],
          [side*8.91-.22,173.01-2.14*t,2.19+3.11*t,1.43,.83],
          [side*8.81,168.64-.73*t,.09+4.19*t,.067,.058]],tint(base,.93+.16*Math.cos(i*4.23)),[0,.19,1],bone,8)
      }
      loose([[-.69,178.81,5.86,1.03,.64],[side*1.78-.61,178.99,8.31,1.83,.95],
        [side*3.84-.21,176.41,10.12,1.74,.94],[side*4.3,172.92,10.03,1.24,.71],
        [side*5.66,170.08,8.61,.71,.41],[side*6.31,169.38,7.66,.051,.047]],base,side)
      loose([[-.63,177.98,6.42,.44,.26],[side*.47-.42,175.34,9.81,.62,.43],
        [side*1.38-.31,173.27,10.93,.71,.39],[side*2.71,171.27,10.41,.43,.26],
        [side*3.61,170.08,9.96,.033,.027]],highlight,side)
    }
  }
  if(pony){
    m.oval(0,174.13,-10.24,3.14,3.59,3.11,deep,bone,14,9)
    m.oval(0,174.61,-12.41,2.61,2.88,1.41,0x353339,bone,12,7)
    for (let i=0;i<11;i++){
      const a=i*tau/11
      const x=Math.sin(a),z=Math.cos(a)
      lock([[x*1.63,174.49+z*1.55,-12.46,1.27],
        [x*2.07,174.93+z*2.22,-15.78,1.73],
        [x*2.54,168.13,-18.17+z*2.67,1.86],
        [x*2.95+.51,159.67,-18.85+z*2.47,1.78],
        [x*2.6+2.26,151.47,-19.92+z*1.92,1.33],
        [x*2.46+2.07,145.71+Math.cos(i*2.66)*2.74,-21.32+z*1.43,.053]],
        i%3===0?highlight:i%2===1?base:deep,[0,0,1],(y,k)=>blend(bone,b.tail,smooth(0,4,k)),7,2)
    }
    for(const side of [-1,1])for(let i=0;i<5;i++){
      const t=i/4
      lock([[-1.61,179.42-t*.82,5.1+t*1.64,.32],
        [side*3.81,178.34-t*2.24,6.47+t*1.76,1.11,.84],
        [side*6.62,175.57-t*2.13,5.95+t*1.47,1.36,.74],
        [side*8.39,171.23,3.51+t*1.34,.72,.49],
        [side*7.95,168.81,1.71,.061]],tint(base,.86+i*.069))
    }
  }
  if(bun){
    m.oval(0,177.21,-8.41,5.21,4.91,4.21,deep,bone,18,9)
    m.oval(0,180.44,-8.81,3.96,2.8,3.46,base,bone,14,7)
    for(let i=0;i<14;i++){
      const a=i*tau/14
      const x=Math.sin(a),z=Math.cos(a)
      lock([[x*2.54,174.61,-8.12+z*2.54,.91],
        [Math.sin(a+.89)*4.96,177.3,-9.37+Math.cos(a+.89)*4.17,1.26],
        [Math.sin(a+1.44)*4.5,181.42,-9.41+Math.cos(a+1.44)*3.42,1.17],
        [Math.sin(a+2.41)*2.56,183.46,-9.23+Math.cos(a+2.41)*1.97,.92],
        [0,183.19,-8.66,.16]],i%3===2?highlight:base,[x,.13,z],bone,6,3)
    }
  }
  if(wave){
    for(let i=0;i<20;i++){
      const a=1.31+(tau-2.62)*i/19
      const x=Math.sin(a),z=Math.cos(a),bend=Math.cos(i*4.61)
      const length=130.81+3.44*Math.sin(i*3.9)+6.71*Math.abs(x)
      const weight=(y,k)=>blend(bone,b.spine,smooth(158,142,y))
      lock([[...scalp(a,.73,-1.13),.88],[...scalp(a,.44,.29),1.93,1.23],
        [x*9.49,168.46,z*11.64,2.18,1.77],[x*10.12,161.18,z*11.78-.74,2.14,1.62],
        [x*9.85+.67*bend,154.41,z*8.94-5.01,2.32,1.72],
        [x*11.63+1.14*bend,147.84,z*4.41-12.56,2.17,1.74],
        [x*12.52-1.19*bend,141.42,z*3.49-14.61,2.11,1.58],
        [x*11.74+.97*bend,length+1.54,z*2.37-16.11,1.11,.81],
        [x*10.54+1.34*bend,length,z*2.64-16.27,.13]],i%4===1?highlight:tint(base,.81+.14*bend),[x,0,z],weight,7,2)
    }
    for(const side of [-1,1])for(let i=0;i<3;i++){
      const t=i/2
      lock([[side*3.88,177.36,6.43,1.84],[side*7.67,172.44,7.81,1.71],
        [side*(7.41+1.8*t),166.53,4.89,1.42],[side*(7.84+2.02*t),159.38,4.45,1.77],
        [side*(8.81+2.91*t),152.67,7.81,1.71],[side*(9.21+1.86*t),146.61,11.76,1.64],
        [side*(8.02+2.74*t),141.19,13.29,1.26],
        [side*(9.5+2.03*t),136.57+3.89*t,13.66,.09]],i===1?highlight:base,
        [0,0,1],y=>blend(bone,b.spine,smooth(158,142,y)),7,3)
    }
  }
  if(bob){
    for(let i=0;i<23;i++){
      const a=1.13+(tau-2.26)*i/22
      const x=Math.sin(a),z=Math.cos(a)
      const length=151+1.27*Math.sin(3.98*i)+2*z
      lock([[...scalp(a,.66,-.38),.79,.49],[...scalp(a,.44,.4),1.89,1.42],
        [x*9.59,168.32,z*11.18-.052,2.02,1.46],[x*10.13,159.57,z*11.43,1.98,1.62],
        [x*9.45,length+1.18,z*10.61+.84,1.73,1.08],[x*8.53,length-.62,z*9.33+1.63,.16,.07]],
        tint(base,.92+.22*Math.sin(4.81*i)),[x,0,z],bone,7,2)
    }
    for(const side of [-1,1]) for(let i=0;i<6;i++){
      const t=i/5
      lock([[-1.73,179.5,2.37+t*4.17,.88,.68],[side*4.51,178.83-3.94*t,4.75+t*4.01,1.42,1.08],
        [side*8.26,174.38-3.24*t,3.99+t*3.86,1.53,1.17],[side*9.02,164.21,3.13+t*3.63,.96,.82],
        [side*7.41,153.42-t*1.73,5.65,.072,.064]],tint(base,.93+.21*Math.cos(4.11*i)))
    }
  }
  if (bob||pony||bun||wave){
    for(const side of [-1,1]){
      const shift=side===1?.68:0
      loose([[-.84,178.67,5.87,.83,.56],[side*2.47-.66,177.31,8.81,1.41,.66],
        [side*4.36-.39,175.22-shift,9.5,1.26,.71],[side*6.24,172.63-shift,8.27,.97,.47],
        [side*7.13,169.04,6.42,.56,.44],[side*6.87,166.62,6.14,.032,.03]],base,side)
      loose([[-.67,177.86,6.91,.58,.49],[side*1.68-.71,175.45,9.82,.79,.38],
        [side*4.03-.24,173.87-shift,9.96,.78,.32],[side*5.91,171.72-shift,8.91,.53,.31],
        [side*6.41,169.42-shift,7.62,.12,.12],[side*6.08,167.91,7.83,.013,.012]],highlight,side)
      loose([[side*5.14,175.14,5.76,1.06,.81],[side*7.31,171.18,6.1,1.29,.67],
        [side*7.24,166.64,5.83,.79,.53],[side*7.04,162.76,5.91,.57,.41],
        [side*7.93,160.25,5.47,.29,.22],[side*7.31,bob?156.84:158.59,5.77,.013,.017]],base,side)
    }
    for(let i=0;i<8;i++){
      const x=i<4?-1:1,t=i%4
      lock([[-.93,176.1,8.72,.059],[-.74+x*1.16,174.19,10.15,.124],
        [x*(2.61+t*.46),172.35-t*.27,10.56-t*.31,.072],[x*(3.7+.42*t),171.66-t*.31,10.07-t*.34,.014]],
        i%3===2?highlight:base,[0,0,1],bone,5,3)
    }
  }
  for(const side of [-1,1]){
    if(bob)continue
    const width=pony||bun?.42:.81
    lock([[side*7.6*h,172.44,5.21,width,.81],[side*8.23*h,169.51,3.8,width,.67],
      [side*8.04*h,166.95,3.35,width*.86,.55],[side*7.74*h,pony?162.06:164.68,3.45,.052,.04]],base,[side,0,.36])
    if (parted || crop || curtain) {
      // Fill the temple with strands that sweep down and back over the ear.
      for(let j=0;j<3;j++){
        const k=j*.5
        lock([[side*6.44*h,175.41,5.92,.84,.64],[side*7.94*h,172.81,5.4-2.4*k,1.37,.89],
          [side*8.58*h,170.54,3.82-2.3*k,1.36,.86],[side*8.63*h,168.59,2.72-2.65*k,.86,.68],
          [side*8*h,165.48+1.9*k,3.27-3.11*k,.045,.06]],j===1?deep:base,[side,0,.44])
      }
    }
  }
  if(headwear==='cap'){
    // Tuck the upper locks beneath the crown while preserving the fringe,
    // ears and any ponytail hanging outside the back of the hat.
    for(let i=crown*3;i<m.xyz.length;i+=3){
      const t=smooth(171.41,175.4,m.xyz[i+1])
      if(m.xyz[i+2]<-12.3 || t<=0)continue
      m.xyz[i]*=1-.16*t
      m.xyz[i+1]-=.21*(m.xyz[i+1]-171.41)*t
      m.xyz[i+2]*=1-.16*t
    }
  }
  return geo=>{
    const uv=geo.attributes.uv
    for(let i=0;i<18;i++) for(let j=0;j<96;j++){
      uv.setXY(crown+i*96+j,.88-i*.047,.031+.022*Math.sin(j*tau/24+i*.08))
    }
    for (const {start,n,count} of locks){
      for(let i=0;i<count;i++) for(let j=0;j<n;j++){
        uv.setXY(start+i*n+j,.031+.94*i/(count-1),.031+.024*Math.sin(j*tau/n))
      }
    }
  }
}
