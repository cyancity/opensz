import { seeded } from '../../avenue/streetKit.js'

// One mipmapped sheet for both render batches. Leave at least 12px per side
// around every island to keep anisotropic samples away from neighbouring art.
export const SIZE=1024
export const tiles={
  rain:[12,12,232,232], sewer:[268,12,232,232], grate:[524,12,232,110],
  oil:[524,140,232,104], crack:[780,12,232,110], seal:[780,140,232,104],
  cap:[12,268,1000,58], inlet:[12,350,1000,58],
  face:[12,432,1000,24], slot:[12,480,1000,24], gutter:[12,528,1000,26],
  resurface:[12,580,488,210], repair:[524,580,488,210], scuff:[12,814,1000,198],
}

function gradient(c,w,h,...stops) {
  const g=c.createLinearGradient(0,0,w,h)
  stops.forEach((col,i)=>g.addColorStop(i/(stops.length-1),col))
  return g
}
function fill(c,color,x,y,w,h,r=0) {
  c.fillStyle=color
  if(r){c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}
  else c.fillRect(x,y,w,h)
}
function dot(c,x,y,r,col){
  c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill()
}
function stroke(c,points,color,width) {
  c.strokeStyle=color;c.lineWidth=width;c.beginPath()
  for(let i=0;i<points.length;i++){
    if(!i)c.moveTo(...points[i])
    else c.lineTo(...points[i])
  }
  c.stroke()
}
function bolt(c,x,y,r) {
  dot(c,x,y,r+1,'#282923')
  dot(c,x,y+1,r,'#85837b')
  dot(c,x,y,r*.63,'#474847')
  stroke(c,[[x-r*.5,y+r*.4],[x+r*.5,y-r*.4]],'#191b1d',r*.41)
}

// Cast ring, bolt heads, two lifting eyes, embossed tread and utility label.
function cover(c,rnd,sewer) {
  const disc=(r,color)=>dot(c,116,116,r,color)
  const metal=gradient(c,160,186,'#74746f','#414445','#595b5a')
  disc(114,'rgba(17,21,24,.14)')
  disc(109,'rgba(17,21,24,.30)')
  disc(106,'rgba(118,115,109,.65)')
  disc(102,'#242729')
  disc(100,gradient(c,206,182,'#a09782','#575657','#323534'))
  disc(95,'#3e3f3d')
  for(let i=0;i<12;i++) {
    const a=i*Math.PI/6
    bolt(c,116+91*Math.cos(a),116+91*Math.sin(a),2.6)
  }
  disc(87,'#181c1e')
  disc(83,gradient(c,115,220,'#92928c','#5a5f60','#282b2b'))
  disc(80,metal)
  disc(74,'#383a39');disc(72,'#66665e');disc(70,metal)
  for(let row=-5;row<=5;row++) for(let j=-6;j<=6;j++) {
    const x=j*12+(row%2)*6,y=row*11
    if(x*x+y*y>64**2 || (Math.abs(x)<46 && Math.abs(y)<23)) continue
    const slant=(row%2?1:-1)*2.9
    const ends=dy=>[[x+113,y+116+dy+slant],[x+119,y+116+dy-slant]]
    stroke(c,ends(1.4),'#22282a',4)
    stroke(c,ends(-.5),rnd()>.4?'#848781':'#83817b',2.6)
  }
  for(const s of [-1,1]){
    fill(c,'#8b8a84',109,112+s*56,14,10,4)
    fill(c,'#17191b',109,110+s*56,14,10,4)
    fill(c,'#2c3030',110,111+s*56,12,3,1)
  }
  fill(c,'#88897e',73,96,86,43,8)
  fill(c,'#242627',73,94,86,43,8)
  fill(c,'#464a49',75,96,82,39,6)
  c.textAlign='center';c.textBaseline='middle'
  c.font='bold 29px "Microsoft YaHei","PingFang SC",sans-serif'
  const text=sewer?'污 水':'雨 水'
  c.fillStyle='#222527';c.fillText(text,117,118)
  c.fillStyle='#98978b';c.fillText(text,116,116)
}

function grate(c,x,y,w,h) {
  const paint=(color,a,b,u,v,r)=>fill(c,color,x+a*w,y+b*h,u*w,v*h,r*h)
  paint('#252725',0,0,1,1,.075)
  paint(gradient(c,w/2,h,'#86827b','#40413f','#807c71'),.012,.025,.976,.95,.055)
  paint('#292d30',.027,.06,.946,.88,.045)
  paint('#696a67',.036,.081,.928,.84,.033)
  for(let i=0;i<13;i++) for(const row of [.129,.533]){
    const u=.06+i*.0685
    paint('#9c998f',u,row+.026,.05,.348,.04)
    paint('#161b1d',u,row,.05,.348,.04)
    paint('#2e3231',u+.006,row+.032,.015,.28,.02)
  }
  for(const u of [.017,.983]) bolt(c,x+w*u,y+h*.5,h*.028)
}

function granite(c,rnd,type,w,h) {
  const side=type==='slot'||type==='face'
  if(type==='gutter'){
    const gradientColor=gradient(c,0,h,'rgba(43,42,39,.17)','#454342','#2b2f2e')
    fill(c,gradientColor,-6,-4,w+12,h+8)
    for(let i=0;i<145;i++)
      dot(c,rnd()*w,rnd()*h,.5+rnd()*1.5,rnd()>.5?'#323535':'#797364')
    return
  }
  const shade=side?gradient(c,0,h,'#a6a59e','#8c8980','#686965'):
    gradient(c,0,h,'#a6a39b','#c5c3b9','#c6c5be','#bab9b4')
  fill(c,shade,-6,-6,w+12,h+12)
  if(!side){
    fill(c,'#e0dfd6',-5,2,w+10,3)
    fill(c,'#8a8a82',-5,h-3,w+10,2)
  }
  for(let i=0;i<=6;i++){
    const x=w*i/6
    if(i<6) fill(c,'rgba(79,70,66,'+(i%3*.038)+')',x,0,w/6,h)
    fill(c,'#77776f',x-1.9,-3,4,h+6)
    fill(c,'#4f504f',x-.7,-3,1.4,h+6)
    fill(c,'rgba(248,245,228,.75)',x+2,-3,1.35,h+6)
  }
  if(type==='inlet') grate(c,w/2-59,4,118,h-8)
  if(type==='slot'){
    fill(c,'#4c4f4a',w/2-59,-3,118,h+7)
    fill(c,'#1c2020',w/2-54,4,108,h-7,2)
    fill(c,'#66675d',w/2-54,4,108,1.8)
    for(let i=-2;i<=2;i++)fill(c,'#525452',w/2-2+i*18,3,4,h-6)
  }
}

function patch(c,rnd,partial) {
  // A milled rectangle has irregular saw cuts, compressed edges and a darker
  // tar bead. Keep the existing underlying road grain visible through it.
  const path=partial?[[28,24],[465,13],[459,143],[304,142],[298,191],[19,182]]:
    [[19,15],[477,18],[467,197],[11,190]]
  const rim=[]
  for(let i=0;i<path.length;i++){
    const [x,y]=path[i],[u,v]=path[(i+1)%path.length],n=Math.ceil(Math.hypot(u-x,v-y)/6)
    for(let k=0;k<n;k++) rim.push([x+(u-x)*k/n+rnd()*3,y+(v-y)*k/n+rnd()*3])
  }
  rim.push(rim[0])
  stroke(c,rim,'rgba(28,30,30,.22)',9)
  c.fillStyle=partial?'rgba(47,48,50,.44)':'rgba(38,45,50,.34)'
  c.fill()
  stroke(c,rim,'rgba(23,24,25,.61)',2.8)
  c.clip()
  for(let i=0;i<84;i++){
    const y=rnd()*210,x=rnd()*320
    stroke(c,[[x,y],[x+50+rnd()*172,y+2]],'rgba(27,29,30,.065)',.65+rnd())
  }
}

function fissure(c,rnd,sealed) {
  const path=x=>[x,17+Math.sin(x/62)*53+x*.22+(rnd()-.5)*11]
  const points=Array.from({length:26},(_,i)=>path(10+i*8.35))
  const paint=(line,k)=>{
    stroke(c,line,'rgba(30,28,26,.25)',k*(sealed?8:4))
    stroke(c,line,'#232726',k*(sealed?4.9:1.9))
  }
  paint(points,1)
  for(const i of [5,12,18]){
    const [x,y]=points[i],h=y<52?1:-1, branch=[points[i]]
    for(let n=1;n<=5;n++)branch.push([x+n*5+rnd()*8,y+n*h*6+rnd()*4])
    paint(branch,.51)
  }
}

function stains(c,rnd) {
  for(let i=0;i<49;i++) {
    const spread=i<13?1:2.4
    const x=116+(rnd()-.5)*73*spread,y=52+(rnd()-.5)*34*spread
    const r=i<13?9+rnd()*19:1+rnd()*5
    const g=c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,'rgba(36,34,33,.25)')
    g.addColorStop(.7,'rgba(31,29,28,.13)')
    g.addColorStop(1,'rgba(34,33,34,0)')
    dot(c,x,y,r,g)
  }
}
function wheelWear(c,rnd) {
  const fade=gradient(c,1000,0,'rgba(26,27,29,0)','rgba(26,27,29,.21)',
    'rgba(26,27,29,.16)','rgba(26,27,29,0)')
  for(const y of [26,164]){
    for(let k=0;k<10;k++) {
      const x=rnd()*130,t=y+k*3.33-15
      stroke(c,[[x,t],[440,t+3],[850+rnd()*146,t-2]],fade,1+rnd()*3.5)
    }
  }
}

export function drawSheet(canvas,noise) {
  canvas.width=canvas.height=SIZE
  const c=canvas.getContext('2d'),rnd=seeded(9007)
  c.lineCap='round';c.lineJoin='round'
  for(const [type,[x,y,w,h]] of Object.entries(tiles)) {
    c.save(); c.translate(x,y)
    if(type==='rain'||type==='sewer')cover(c,rnd,type==='sewer')
    else if(type==='grate')grate(c,3,4,w-6,h-8)
    else if(type==='repair'||type==='resurface')patch(c,rnd,type==='repair')
    else if(type==='crack'||type==='seal')fissure(c,rnd,type==='seal')
    else if(type==='oil')stains(c,rnd)
    else if(type==='scuff')wheelWear(c,rnd)
    else granite(c,rnd,type,w,h)
    c.restore()
  }
  // Source-atop retains the holes and partially transparent road wear.
  noise.width=noise.height=128
  const nc=noise.getContext('2d'), image=nc.createImageData(128,128)
  for(let i=0;i<image.data.length;i+=4) {
    const grey=rnd()>.5?233:30
    image.data[i]=image.data[i+1]=image.data[i+2]=grey
    image.data[i+3]=rnd()*36
  }
  nc.putImageData(image,0,0)
  c.globalCompositeOperation='source-atop'
  fill(c,c.createPattern(noise,'repeat'),0,0,SIZE,SIZE)
  c.globalCompositeOperation='source-over'
  return canvas
}
