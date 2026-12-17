import { hasArm, WALK_Y } from './axis.js'
import { canopy, directionPanels, endSeat, lampStyle, seating, signLayout, urban } from './boulevardDetails.js'

const PI=Math.PI,steel='#9da9aa',dark='#374449'
const white='#f7f8f2',ink='#104c9b',teal='#244947'

function arrow(c,x,y,a) {
  c.save()
  c.translate(x,y)
  c.rotate(a)
  c.fillStyle=white
  c.beginPath()
  c.moveTo(0,-34)
  c.lineTo(27,0)
  c.lineTo(7,-6)
  c.lineTo(7,32)
  c.lineTo(-7,32)
  c.lineTo(-7,-6)
  c.lineTo(-27,0)
  c.closePath()
  c.fill()
  c.restore()
}

// The atlas cells are shared with longer, thinner shelter signs. Lay out
// the road signs in their physical 4:2.4 aspect ratio before packing.
function directionBoard(stop,d,straight) {
  return (c,text)=>{
    c.scale(768/426,1)
    c.fillStyle=ink
    c.fillRect(0,0,426,256)
    c.strokeStyle=white
    c.lineWidth=5
    c.beginPath()
    c.roundRect(10,10,406,236,16)
    c.stroke()
    text(straight?'深南大道':stop.name,213,64,69,370)
    text(straight?'Shennan Blvd':stop.en,213,125,34,365)
    if(straight) {
      arrow(c,135,196,0)
      text(d===1?'东  E':'西  W',250,197,45,166)
    } else {
      for(const side of [-1,1]) if(hasArm(stop,d*side)){
        arrow(c,213+side*150,196,side*PI/2)
        text(side*d<0?'北 N':'南 S',213+side*61,196,35,109)
      }
    }
  }
}

export function addDirections({frame,post,sign},stop,x,z,d) {
  const {armStart,armEnd,post:offset,width,height,depth,y}=signLayout
  const pole=z+d*offset
  post(steel,x,1.096,pole,.047,1.997,.047)
  post('#5f6968',x,.208,pole,.059,.162,.059)
  post('#dae0df',x,2.095,pole,.048,.012,.048)
  // Double rails, mounting straps and bolts visible from the reverse side.
  for(const j of [-1,1]) {
    frame(steel,x+d*.053,y+j*.063,z+d*(armStart+armEnd)/2,.067,.047,armEnd-armStart)
    post('#657574',x,y+j*.063,pole,.052,.064,.052)
  }
  for(const p of directionPanels(x,d)) {
    const straight=p.side===-1
    const id=straight?'ahead'+d:'cross'+stop.name+d
    frame('#899495',x,y,p.z,depth,height,width)
    sign(id,directionBoard(stop,d,straight),x-d*(depth/2+.004),y,p.z,width,height,p.yaw)
    for(const j of [-1,1]) {
      frame('#59676a',x+d*.026,y,p.z+j*.281,.015,.44,.022)
      frame('#bdc4c0',x+d*.026,y+j*.197,p.z,.014,.022,.788)
    }
  }
}

const en={
  '投资大厦':'Investment Bldg','福田站':'Futian Station','市民广场':'Civic Square',
  '岗厦北':'Gangxia North','竹子林':'Zhuzilin','香蜜湖':'Xiangmihu',
  '深南香蜜立交':'Shennan Xiangmi Interchange',
}

const busBoard=name=>(c,text)=>{
  c.fillStyle=teal
  c.fillRect(0,0,768,256)
  c.fillStyle='#62bead'
  c.fillRect(0,240,768,16)
  text('深圳公交',119,93,61,193)
  text('BUS STOP',119,177,47,185,'#aee5d9')
  c.fillStyle='#96c2b4'
  c.fillRect(235,36,3,174)
  text(name,500,86,110,458)
  text(en[name],500,186,52,464)
}

// Local orientation only. No live routes or obsolete timetable numbers.
function stopPanel(name) {
  return (c,text)=>{
    c.scale(4,1)
    c.fillStyle='#e5eef0'
    c.fillRect(0,0,192,256)
    c.fillStyle='#1568a9'
    c.fillRect(0,0,192,76)
    text(name,96,27,27,168)
    text(en[name],96,56,15,171)
    text('深南大道',96,97,16,172,ink)
    text('Shennan Blvd',96,116,11,172,ink)
    for (let j=0;j<3;j++){
      const y=140+j*28
      c.fillStyle=j===1?'#28929b':'#6a95b9'
      c.fillRect(16,y,160,2)
      for(let i=0;i<9;i++){
        c.beginPath()
        c.arc(16+20*i,y+1,i===4?4:2,0,2*PI)
        c.fill()
      }
    }
    c.fillStyle='#17629f'
    c.fillRect(0,218,192,38)
    text('请排队候车',96,236,17,165)
  }
}

export function addShelter({frame,box,clear,light,sign},name,x,z,a,d) {
  const {width,depth,top,height,panelWidth,panelHeight,panelMiddle,panelFront}=canopy
  const face=d>0?a+PI:a,cos=Math.cos(a),sin=Math.sin(a)
  const local=(u,v)=>[x+u*cos+v*sin,z-u*sin+v*cos]
  function beam(m,col,u,y,v,w,h,b) {
    const [px,pz]=local(u,v)
    m(col,px,y,pz,w,h,b,a)
  }
  beam(frame,teal,0,top-height/2,0,width,height,depth)
  beam(box,'#b5c2bf',0,top-height,0,width-.032,.006,depth-.035)
  beam(light,'#fff6da',0,top-height-.008,-.239*d,width-.05,.008,.034)
  beam(clear,'#769ea7',0,.48,.24*d,3.54,.51,.036)
  for (const u of [-1.72,-.56,.56,1.72]) {
    beam(frame,teal,u,.457,.23*d,.044,.677,.05)
    if(!urban(x)||Math.abs(u)<1) beam(box,'#29605e',u,.187,.23*d,.053,.122,.059)
  }
  for(let i=0;i<=12;i++) beam(box,teal,(i-6)*.29,.764,0,.017,.022,.622)
  // Leave standing space between short banks. Seat height is measured
  // from the paving, independent of the height of the roof assembly.
  const seat=seating,seatTop=WALK_Y+seat.height,leg=seat.height-seat.thickness
  for(const u of seat.positions){
    for(const side of [-1,1])
      beam(box,'#637076',u+.221*side,WALK_Y+leg/2,seat.offset*d,.025,leg,.075)
    for(const row of [-1,0,1])
      beam(box,row?'#807765':'#958b76',u,seatTop-seat.thickness/2,(seat.offset+.032*row)*d,
        seat.width,seat.thickness,seat.depth-.064)
  }
  beam(frame,teal,0,panelMiddle,-panelFront*d,panelWidth,panelHeight,.023)
  const [px,pz]=local(0,-(panelFront+.014)*d)
  sign('bus'+name,busBoard(name),px,panelMiddle,pz,panelWidth-.011,panelHeight-.009,face)
  if(urban(x)){
    for(const side of [-1,1]){
      const {u:edge,width:w,depth:b,offset}=endSeat
      beam(box,'#526461',edge*side,WALK_Y+leg/2,offset*d,w,leg,b)
      beam(box,'#b8bbb2',edge*side,seatTop-seat.thickness/2,offset*d,w,seat.thickness,b)
      const u=1.15*side
      beam(box,teal,u,.479,.207*d,.304,.372,.026)
      const [qx,qz]=local(u,.191*d)
      sign('panel'+name,stopPanel(name),qx,.479,qz,.277,.351,face)
    }
  }
}

// Road-facing signs use +Z. A flat sign has its first texture axis on the
// road tangent, so each glyph is turned separately to face an approaching bus.
export function busPaint(c,text) {
  for(let i=0;i<3;i++){
    c.save()
    c.translate(640-i*256,128)
    c.rotate(PI/2)
    text('公交车'[i],0,0,212,188,'#e6e4d8')
    c.restore()
  }
}

// Both lamp families keep the verified foot position. The paired forks at
// Investment Building and the petal-shaped Civic Square arms have different
// silhouettes, but share all geometry batches and the night-light materials.
export function addLamp({box,rod,globe,light,pool},x,z,d) {
  const style=lampStyle(x)
  if(style==='standard') {
    rod('#738188',x,1.188,z,.033,2.17,.033)
    box('#738188',x,2.199,z-d*.343,.053,.063,.783,0,.18*d)
    box('#293a47',x,2.265,z-d*.77,.152,.057,.46)
    light('#fff0cb',x,2.234,z-d*.77,.139,.014,.42)
  } else {
    rod('#bac3c2',x,1.09,z,.021,1.938,.021)
    rod('#d4d7cb',x,.415,z,.029,.59,.029)
    rod('#666c6a',x,.199,z,.034,.158,.034)
    rod('#858d87',x,.71,z,.031,.039,.031)
    const civic=style==='flower'
    const trim=civic?'#765736':'#adb8b7'
    const n=civic?6:2
    // The arms follow a bent profile, tangent to the flattened lamp heads.
    for(let i=0;i<n;i++){
      const yaw=i*PI*2/n,dx=Math.sin(yaw),dz=Math.cos(yaw)
      const upper=civic&&i%2===1
      const points=civic?
        [[0,1.91],[.09,2.064],[.216,2.126],[.318,2.146]]:
        [[0,2.073],[.123,2.18],[.32,2.23],[.536,2.254]]
      if(upper) {
        for(const p of points){p[0]*=.73;p[1]+=.079}
      }
      for(let j=1;j<points.length;j++) {
        const [u,y]=points[j-1],[v,h]=points[j],r=(u+v)/2
        const w=civic?.017:.014
        rod(trim,x+r*dx,(h+y)/2,z+r*dz,w,Math.hypot(v-u,h-y)+.008,w,yaw,Math.atan2(v-u,h-y))
      }
      const [r,y]=points.at(-1),m=r+.07,tx=x+m*dx,tz=z+m*dz
      box(trim,tx,y,tz,.073,.031,.166,yaw,-.088)
      light('#fff0cf',tx,y-.018,tz,.060,.009,.143,yaw,-.088)
      if(upper){
        rod(trim,tx,y+.027,tz,.019,.064,.019)
        globe('#f5f3de',tx,y+.072,tz,.041,.05,.041)
      }
    }
    if(civic){
      rod(trim,x,2.045,z,.033,.437,.033)
      globe('#fff5db',x,2.304,z,.048,.058,.048)
    } else rod(trim,x,2.104,z,.028,.097,.028)
  }
  pool('#ffc878',x,.113,z-d*1.23,5.9,3.32,1,0,-PI/2)
}
