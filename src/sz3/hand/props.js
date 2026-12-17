import {Sculpt,tint} from '../avatar/modeling.js'
import {hexColor} from '../avatar/appearance.js'
import {bags,bowl,chopsticks,lemonSlices} from './shoppingProps.js'

const paper=0xfff2d8, ink=0x253548, jade=0x0c796d
function ring(m,y,y2,r,r2,color,n=24){
  m.loft([[y,r,r,0,0,1,.8],[y2,r2,r2]],color,0,n)
}

// Small contrasting skyline seal, visible on either side. No external logos,
// typefaces or textures are needed even when the camera approaches the label.
function seal(m,y,depth,size,side){
  const z=side*depth
  m.oval(0,y,z,size,size,.17,jade,0,16,5)
  for(let i=-2;i<=2;i++){
    const x=i*.28*size
    const top=y+size*[.03,.37,.64,.19,-.03][i+2]
    m.tube([[x,y-.34*size,z+side*.16],[x,top,z+side*.16]],paper,0,.082*size,5)
  }
  m.tube([[-size*.5,y-size*.48,z+side*.15],[0,y-size*.55,z+side*.17],
    [size*.54,y-size*.46,z+side*.15]],paper,0,.045*size,5)
}

function tea(m,dye,lemon=false){
  const amber=tint(dye,.75,0xbf7743,.44)
  const milk=tint(dye,1,0xffedc0,lemon?.28:.5)
  const levels=[
    [-8.6,3.09,0xe4dac7],[-8.29,3.37,0xf9d594],[-7.84,3.44,0x784126],
    [-6,3.56,0x975330],[-4.6,3.64,amber],[-1.6,3.86,dye],[2.6,4.15,milk],
    [5.81,4.39,milk],[6.12,4.41,0xfff0ca],[6.77,4.45,0xfde4be],[7.18,4.48,0xf4dcac],
  ]
  m.loft(levels.map(([y,r])=>[y,r,r]),milk,0,28,(q,a,x,z,r)=>{
    q.color=levels[r][2]
    if(r>2&&r<7)q.y+=.24*Math.sin(4*a+r)
    q.light*=.85+.18*Math.abs(z)+.14*Math.max(0,x)**8
  })
  // Irregular dark pearls are shallow relief on an opaque cup. This avoids
  // transparency sorting problems against car windows and building glass.
  if(lemon)lemonSlices(m)
  else for(let i=0;i<29;i++){
    const a=i*2.39996,y=-7.47+(i%4)*.68+.13*Math.sin(i)
    const r=3.37+.069*(y+7.47)
    m.oval(Math.sin(a)*r,y,Math.cos(a)*r,.49,.46,.22,
      i%3===1?0x573328:0x382126,0,7,4,0,a)
  }
  ring(m,6.96,7.18,4.61,4.73,0xd7c7aa)
  ring(m,7.16,7.56,4.73,4.74,paper)
  ring(m,7.55,7.86,4.62,4.34,0xfff8e0)
  ring(m,7.85,7.94,4.26,4.16,0xece3cf)
  m.tube([[0,7.87,-1,.75],[0,8.03,-1,.76]],0xc8bca5,0,.1,14)
  m.tube([[0,7.92,-1],[0,15.94,-2.29]],jade,0,.56,14)
  m.tube([[0,15.92,-2.29],[0,16,-2.3]],0x9dd8c5,0,.57,14)
  m.tube([[0,15.99,-2.3],[0,16.03,-2.305]],0x123835,0,.416,14)
  for(const side of [-1,1]){
    seal(m,.41,4.03,1.95,side)
    m.tube([[2.71,-3.22,side*2.64],[3.27,5.8,side*2.93]],0xfce4be,0,.067,6)
  }
}
function coffee(m,dye){
  ring(m,-6.71,-6.32,2.93,3.06,0xd8c9af)
  ring(m,-6.3,5.54,3.12,4.23,paper)
  m.loft([[-4.13,3.44,3.44],[-3.93,3.54,3.54],[2.09,4.07,4.07],[2.27,4.05,4.05]],
    tint(dye,.88,0xbd7547,.5),0,28)
  for(const side of [-1,1])seal(m,-.83,3.83,2.03,side)
  ring(m,5.18,5.57,4.37,4.55,ink)
  ring(m,5.54,6.02,4.54,4.52,0x3e4550)
  ring(m,6,6.68,4.34,4.17,ink)
  ring(m,6.68,6.77,3.79,3.68,0x303847)
  m.oval(0,6.75,-3.81,.97,.085,.34,0x111319,0,12,4)
  m.oval(0,6.78,1.42,.16,.06,.16,0x161d2a,0,8,4)
}

function bag(m,dye){
  const body=tint(dye,1,0xffe5ba,.66)
  const fold=tint(body,.69)
  m.loft([[-34,6.21,10.38,0,0,.24,.65],[-33.44,6.71,10.81,0,0,.22,.92],
    [-27,6.65,11.12,0,0,.2],[-14.18,5.98,11.24,0,0,.23],
    [-11.86,5.74,11.31,0,0,.22],[-11.33,5.69,11.32,0,0,.22]],body,0,24,(q,a,x,z,r)=>{
    if(Math.abs(z)>.85&&Math.abs(x)<.93){
      q.z*=1-(1-Math.abs(x))*.27*r/5
      q.color=fold
    }
    if(r===5)q.light*=.72
  })
  m.loft([[-11.31,5.57,10,0,0,.38],[-11.26,5.31,9.83,0,0,.38]],0x785233,0,18)
  for(const s of [-1,1]){
    const edge=s*5.97
    m.tube([[edge,-13.82,-10.73],[edge,-13.89,0],[edge,-13.82,10.73]],fold,0,.092)
    for(const z of [-6,6]){
      m.oval(edge,-13.39,z,.23,.51,.51,0xb38259,0,8,5)
      m.oval(edge+s*.06,-13.39,z,.25,.36,.36,ink,0,8,4)
    }
    m.tube([[edge,-13.38,-6],[s*4.99,-10.57,-6],[s*2.7,-3.14,-5.74],
      [s*.33,-.19,-3.1],[s*.31,.02,2.9],[s*2.89,-3.29,5.87],
      [s*5.04,-10.52,6],[edge,-13.38,6]],jade,0,.36,7,[1,0,0],2)
    m.oval(s*6.52,-23,0,.4,5.17,5.17,jade,0,20,6)
    for(let i=-2;i<=2;i++){
      const h=[.13,1.17,3.38,1.89,.68][i+2]
      m.tube([[s*6.92,-25.37,i*1.4],[s*6.92,-23+h,i*1.4]],paper,0,.37,6)
    }
    m.tube([[s*6.79,-31.83,-10.18],[s*6.79,-31.84,10.18]],fold,0,.09)
  }
}

// A rounded panel on the front (-Z) or rear of the phone.
function panel(m,x,y,z,w,h,r,color){
  const base=m.xyz.length/3
  const n=20, front=z<0
  m.v(x,y,z,color,0)
  for(let i=0;i<n;i++){
    const corner=Math.floor(i/5)
    const a=(corner+(i%5)/4)*Math.PI/2
    m.v(x+(corner===0||corner===3?1:-1)*(w*.5-r)+Math.cos(a)*r,
      y+(corner<2?1:-1)*(h*.5-r)+Math.sin(a)*r,z,color,0)
    const b=base+i+1,c=base+(i+1)%n+1
    if(front)m.index.push(base,c,b)
    else m.index.push(base,b,c)
  }
}

function phone(m,dye){
  m.loft([[-7.9,2.84,.32,0,0,.21],[-7.69,3.47,.46,0,0,.2],
    [-6.99,3.78,.48,0,0,.17],[6.99,3.78,.48,0,0,.17],
    [7.69,3.47,.46,0,0,.2],[7.9,2.84,.32,0,0,.21]],0x869299,0,16)
  panel(m,0,0,.49,7.45,15.7,1.01,tint(dye,.92,0x7c9ba8,.51))
  panel(m,1.57,5.62,.54,3.66,3.77,.87,0x243146)
  for(const [x,y] of [[.86,6.36],[2.39,6.29],[1.14,4.81]]){
    m.oval(x,y,.59,.72,.72,.23,0x9fa9ae,0,12,5)
    m.oval(x,y,.73,.63,.63,.21,0x132335,0,12,5)
    m.oval(x+.13,y+.13,.91,.32,.32,.11,0x254158,0,10,4)
    m.oval(x+.21,y+.26,1.02,.094,.094,.027,0xd0efef,0,6,3)
  }
  m.oval(2.64,4.82,.58,.31,.31,.15,paper,0,10,4)
  panel(m,0,0,-.493,7.51,15.69,1.06,0x142034)
  panel(m,0,0,-.506,7.05,15.17,.88,0x345679)
  panel(m,0,2.07,-.52,6.7,9.07,.52,0x84d6d1)
  panel(m,0,6.96,-.54,2.05,.55,.266,0x091629)
  panel(m,0,-1.34,-.54,6.7,2.11,.37,0x3c7b8c)
  for(let i=-3;i<=3;i++){
    const h=[1.4,2.34,1.89,4.78,2.47,3.06,1.23][i+3]
    panel(m,i*.87,h/2-.95,-.58,.72,h,.072,i%2?0x274965:0x385d73)
  }
  panel(m,1.53,4.45,-.55,1.53,1.53,.76,0xffdb96)
  panel(m,0,-4.84,-.55,2.35,2.35,1.17,paper)
  panel(m,0,-4.84,-.57,1.97,1.97,.98,ink)
  panel(m,0,-4.84,-.59,1.71,1.71,.85,paper)
  panel(m,0,-7.09,-.54,2.81,.17,.08,paper)
  m.tube([[-3.78,1,0],[-3.78,3.09,0]],0xc4cbca,0,.14,6)
}

const models={tea,coffee,bag,phone}
const defaults={tea:'#cc8959',coffee:'#a16843',bag:'#e1a369',phone:'#537a88'}
export function propGeometry(item,color,pack=null,variant=null){
  const m=new Sculpt()
  let end=0
  if(item==='bag'&&pack?.length>1)bags(m,pack)
  else if(item==='bowl')bowl(m)
  else if(item==='bite')end=chopsticks(m)
  else models[item](m,hexColor(color,defaults[item]),variant==='lemon')
  const g=surface(m)
  if(end)g.userData.sticks=end
  return g
}
export function surface(m){
  const g=m.geometry()
  g.deleteAttribute('skinIndex')
  g.deleteAttribute('skinWeight')
  return g
}
