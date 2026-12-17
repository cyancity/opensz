// 同一张 4096 图集底部三行。坐标以厘米表示，随实际门头宽度和街面高度变化。
// 所有材质一次绘制，无外部图片、附加贴图或每帧 Canvas 操作。
export const WINDOW_ROWS = 3
const slots = {
  shop_mcdonalds: [0, 3], shop_milktea: [3, 2], shop_rest: [5, 3],
}

function brushes(ctx) {
  const box=(x,y,w,h,color,r=0)=>{
    ctx.fillStyle=color
    if (!r) { ctx.fillRect(x,y,w,h); return }
    ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()
  }
  const oval=(x,y,a,b,color,angle=0)=>{
    ctx.beginPath();ctx.ellipse(x,y,a,b,angle,0,Math.PI*2);ctx.fillStyle=color;ctx.fill()
  }
  const poly=(color,...p)=>{
    ctx.beginPath();ctx.moveTo(p[0],p[1])
    for(let i=2;i<p.length;i+=2)ctx.lineTo(p[i],p[i+1])
    ctx.closePath();ctx.fillStyle=color;ctx.fill()
  }
  const ramp=(x1,y1,x2,y2,colors)=>{
    const g=ctx.createLinearGradient(x1,y1,x2,y2)
    colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c))
    return g
  }
  const v=(top,h,...colors)=>ramp(0,top,0,top+h,colors)
  const u=(left,w,...colors)=>ramp(left,0,left+w,0,colors)
  const glow=(x,y,r,color)=>{
    const g=ctx.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,color);g.addColorStop(1,'rgba(255,209,134,0)')
    box(x-r,y-r,r*2,r*2,g)
  }
  const text=(word,x,y,size,color,max=250)=>{
    ctx.font='600 '+size+'px "Microsoft YaHei","PingFang SC",sans-serif'
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(word,x,y,max)
  }
  return {box,oval,poly,v,u,glow,text}
}

// 室内后墙、灯带、天花和砖缝指向同一消失点。保留门中央可看到地面的纵深。
function room(b,w,h,ceiling,wall,floor,wood) {
  const {box,poly,oval,v,glow}=b
  const cx=w*.5, top=h*.216, foot=h*.655, vx=h*.387, inset=w*.13
  box(0,0,w,h,v(0,h,ceiling,wall,wood))
  poly(v(0,top,ceiling,wood),0,0,w,0,w-inset,top,inset,top)
  for(let i=0;i<w;i+=54){
    const a=(i-cx)*.67+cx
    poly('#21191244',i,0,i+2,0,a+1,top,a,top)
  }
  for(const t of [.23,.76]){
    const y=t*top
    for(let i=-4;i<=4;i++){
      const x=cx+i*w*.118*(1-.37*t)
      oval(x,y,6-t*2,1.9,'#241d19')
      glow(x,y,23,'#fff3bd85')
      oval(x,y+.7,4.6-t*2,1.2,'#fffbcd')
    }
  }
  box(inset,top,w-2*inset,foot-top,v(top,foot-top,wall,wood))
  box(inset,top,w-2*inset,2,'#fff4cd')
  for(const e of [-1,1]){
    const x=cx+e*(cx-inset)
    poly('#0e161938',x,top,x,foot,cx+e*cx,h,cx+e*cx,0)
    poly('#ffefc7',cx+e*cx,0,cx+e*cx,2.7,x,top+1.4,x,top)
  }
  poly(v(foot,h-foot,wood,floor,floor),inset,foot,w-inset,foot,w,h,0,h)
  for(let i=-12;i<=12;i++){
    const x=cx+i*78, x1=cx+(x-cx)*(foot-vx)/(h-vx)
    poly('#15171745',x1,foot,x1+.65,foot,x+1.6,h,x,h)
  }
  for(const t of [.08,.24,.46,.77])box(0,foot+t*(h-foot),w,.9,'#201b1a42')
  box(0,h-28,w,28,v(h-28,28,'#1c242700','#1c242777'))
}

function planks(b,x,y,w,h,primary,shadow,pitch=8) {
  const {box,v}=b
  box(x,y,w,h,v(y,h,shadow,primary,primary,shadow))
  for(let i=0;i<w;i+=pitch){
    box(x+i,y,1.25,h,'#21140858')
    box(x+i+1.4,y,.7,h,'#ffe5b135')
  }
}

function burger(b,x,y,k) {
  const {box,oval,v,poly}=b
  oval(x,y+10*k,16*k,2.8*k,'#28160866')
  box(x-14*k,y+4*k,28*k,5*k,v(y+4*k,5*k,'#ffe28b','#c66a20'),2*k)
  box(x-14*k,y+.6*k,28*k,5*k,'#70351b',2*k)
  poly('#ffbc2d',x-15*k,y,x+15*k,y,x+7*k,y+4.5*k,x-4*k,y+2*k,x-10*k,y+4*k)
  oval(x,y-k,14*k,2*k,'#cf3a24')
  for(let i=-2;i<=2;i++)oval(x+i*5.8*k,y-2*k,4*k,1.9*k,i%2?'#6aa037':'#b4cc46')
  oval(x,y-5.5*k,14*k,5*k,v(y-10*k,9*k,'#ffec9c','#ee9b32','#b75919'))
  box(x-14*k,y-6*k,28*k,3.1*k,v(y-6*k,3*k,'#ef992c','#db7621'),k)
  for(let i=-2;i<=2;i++)oval(x+i*4.5*k,y-(i%2?7:8.5)*k,k,.38*k,'#ffebbe',i*.45)
}

function fries(b,x,y,k) {
  const {poly,box}=b
  for(let i=-3;i<=3;i++){
    const dx=x+i*3.7*k,ty=y-(13+(i*i+4*i+15)%9)*k
    poly(i%2?'#ffd157':'#efa126',dx,ty,dx+3*k,ty,x+(i+1)*2.4*k,y+3*k,x+i*2.4*k,y+3*k)
  }
  poly('#d2341b',x-14*k,y-5*k,x+14*k,y-5*k,x+11*k,y+13*k,x-11*k,y+13*k)
  box(x-6*k,y+2*k,12*k,2*k,'#ffca43')
}

function cup(b,x,foot,h,top,bottom,tea=true) {
  const {box,poly,oval,v}=b
  const w=h*.33
  oval(x,foot,w*1.1,1.8,'#2f210f60')
  poly(v(foot-h,h,top,bottom),x-w,foot-h,x+w,foot-h,x+w*.75,foot,x-w*.75,foot)
  if(tea){
    for(let i=0;i<7;i++)oval(x+w*((i%4)*.34-.55),foot-1.2-(i%3)*1.35,1,1,'#532838')
    box(x-2.8,foot-h*.68,5.6,h*.35,'#f4f1dacc',1)
  } else box(x-w*.5,foot-h*.64,w,h*.18,'#fff4d8')
  box(x-w*.58,foot-h*.93,1.7,h*.8,'#ffffff52')
  box(x-w-1,foot-h-1,2*w+2,2.7,'#fffae8',.9)
  poly(tea?'#006855':'#e8dcc0',x+1,foot-h,x+3.6,foot-h,x+5.5,foot-h*1.33,x+3.5,foot-h*1.33)
}

function till(b,x,y) {
  const {box,poly}=b
  box(x-11,y-2,22,2,'#222a28')
  poly('#1a1714',x-6,y,x+4,y,x+1,y-10,x-4,y-10)
  box(x-11,y-20,22,14,'#202524',1.7)
  box(x-9.5,y-18.4,19,10,'#758a87')
  box(x-9.5,y-18.4,19,2,'#baded9')
  box(x-8,y-13,10,1,'#e3e0c3')
}

// 快餐店。左侧是后厨取餐台和背光餐牌，正中保留走道，右侧是点单屏和卡座。
function diner(b,w,h) {
  const {box,oval,poly,v,u,glow,text}=b
  room(b,w,h,'#242121','#d7ad69','#b7a696','#704135')
  const y=h*.53
  planks(b,13,21,380,101,'#9a5c32','#4e3024',12)
  box(7,22,386,48,'#191f21')
  const food=['麦辣鸡腿汉堡','中薯条','中杯可乐']
  for(let i=0;i<3;i++){
    const x=12+i*133
    box(x,26,115,40,i===0?'#b62616':'#fff2cb',1.5)
    if(i===0)burger(b,x+29,48,1.53)
    if(i===1)fries(b,x+26,49,1.08)
    if(i===2)cup(b,x+26,62,26,'#bc201a','#de4f32',false)
    const ink=i===0?'#fff8eb':'#733422'
    text(food[i],x+82,41,10,ink,56)
    box(x+60,52,45,2.4,i===0?'#ffd04e':'#cb3325',1)
    box(x+66,58,33,1.5,ink)
  }
  box(100,77,246,36,'#272628')
  box(99,76,247,2,'#ffdc83')
  for(const x of [107,166,225,284]){
    box(x,82,49,23,v(82,23,'#767576','#484749'))
    for(let j=0;j<5;j++)box(x+3,85+3.6*j,38,1,'#252829')
  }
  box(426,52,148,84,'#492e25')
  box(432,56,136,21,'#292d2e')
  text('取餐',470,67,11.5,'#ffdb7d')
  text('PICK UP',531,67,10.7,'#ffdb7d')
  box(434,82,131,33,'#2b2726')
  box(427,111,145,6,'#ded3b5')
  planks(b,430,117,140,23,'#ae6437','#774529')
  for(const x of [445,462,531]){
    box(x,93,13,18,'#bb8351')
    box(x,93,13,3,'#dcb077')
    box(x+3,100,7,6,'#fff0bd')
  }
  // 工作台、纸袋及叫号灯。
  const finish=h*.82
  oval(222,finish,193,9,'#1f0e0a69')
  planks(b,48,y,340,finish-y,'#af6335','#47291e',10)
  box(48,y+4,340,3,'#f3b843')
  box(48,y-3,340,5,'#f6dfb9')
  poly('#643827',388,y+1,404,y-6,404,finish-13,388,finish)
  for(const x of [89,181,291])till(b,x,y-3)
  for(const x of [134,228,247,347]){
    box(x,y-27,15,24,'#bb874f')
    box(x,y-27,15,4,'#f7c677')
    box(x+3,y-21,10,8,'#ffdf94')
    box(x+5,y-20,6,5,'#ab281c')
  }
  // 临窗木栅卡座和金属灯罩。
  planks(b,641,19,355,127,'#b6864d','#75432b',7)
  for(const x of [693,818,923]){
    box(x,0,1.9,42,'#202428')
    poly('#262724',x-8,33,x+8,33,x+21,49,x-22,49)
    oval(x,49,21,3,'#f8c766')
    glow(x,52,42,'#ffe49699')
  }
  box(710,107,287,61,'#84412c',10)
  box(710,145,287,15,'#d38740',6)
  for(const x of [802,934]){
    oval(x,194,39,7,'#100e0e66')
    box(x-5,133,10,52,'#39312b')
    box(x-23,183,46,4,'#252324')
    box(x-50,130,100,7,'#643522',2)
    box(x-50,128,100,4,'#eac28b',2)
    box(x+15,115,14,13,'#eee0b9')
    cup(b,x-17,128,22,'#e14a2b','#b91f1a',false)
    for(const dx of [-33,32]){
      box(x+dx-13,153,3,43,'#312c27')
      box(x+dx+10,153,3,43,'#312c27')
      box(x+dx-15,142,30,19,'#4b3830',4)
      box(x+dx-16,157,32,6,'#916449',2)
    }
  }
  // 两台自助点单机有独立底座、触摸屏、取票口及小票。
  for(const x of [636,699]){
    oval(x,193,32,5,'#2b1d1866')
    box(x-21,184,43,6,'#27282a',2)
    box(x-10,127,20,58,u(x-10,20,'#716f68','#ededdf','#92938b'))
    box(x-29,38,58,105,'#d8d3b9',6)
    box(x-29,38,54,101,'#fff8e0',6)
    box(x-25,44,46,72,'#292524',3)
    box(x-22,47,40,66,'#ffecba')
    box(x-22,47,40,12,'#c53321')
    text('自助点餐',x-2,53,7.4,'#fff7d7')
    burger(b,x-2,77,1.17)
    box(x-16,95,28,8,'#eca423',2)
    box(x-16,123,27,4,'#303336')
    box(x-9,125,13,6,'#fffef4')
    box(x+15,120,7,11,'#323739',1)
  }
}

function plant(b,x,y,k) {
  const {box,oval,poly,u}=b
  oval(x,y,21*k,3*k,'#31453163')
  poly(u(x-16*k,32*k,'#766654','#ead7af','#806e55'),x-16*k,y-31*k,x+16*k,y-31*k,x+12*k,y,x-12*k,y)
  box(x-17*k,y-31*k,34*k,3*k,'#eadab7')
  for(let i=0;i<15;i++){
    const t=(i*2.39996),dx=Math.cos(t)*(20-i*.83)*k
    const dy=(42+(i*17)%53)*k
    poly('#627846',x-1,y-31*k,x+1,y-31*k,x+dx,y-dy)
    const leaf=i%3===0?'#546f31':i%2?'#274c2c':'#6b8c41'
    oval(x+dx,y-dy,7*k,15*k,leaf,dx/(-25*k))
    oval(x+dx-1.5*k,y-dy,1.4*k,12*k,'#b4cf7055',dx/(-25*k))
  }
}

// 茶饮店。浅木与水磨石、暖白球灯、烘焙陈列和现制饮品吧台。
function teaHouse(b,w,h) {
  const {box,oval,poly,v,u,glow,text}=b
  room(b,w,h,'#c3a77b','#fff4d5','#deceae','#937b56')
  box(70,39,565,108,v(39,108,'#fff3cd','#f2e1c1','#b19b78'))
  // 墨绿瓷砖茶墙和叶形招贴。
  box(250,42,200,94,v(42,94,'#497b60','#175947','#174134'))
  for(let x=257;x<450;x+=8)box(x,42,.7,94,'#b9e0bb39')
  for(let y=49;y<135;y+=19)box(250,y,200,.65,'#b9e0bb39')
  oval(350,60,14,14,'#ead6a6')
  oval(345,62,3.8,7,'#2c6b50',-.65)
  oval(354,58,4,8,'#2c6b50',.61)
  text('现 制',329,83,12,'#f8e0ae')
  text('鲜 茶',371,83,12,'#f8e0ae')
  box(277,119,146,7,'#e7ce9d')
  planks(b,279,126,142,h*.655-126,'#d2ac79','#876240',5.4)
  plant(b,262,h*.68,.73)
  plant(b,437,h*.68,.73)
  for(const side of [0,1]){
    const x=side?465:65
    planks(b,x,40,164,90,'#d6b78a','#ad875f',8)
    for(let j=0;j<2;j++){
      const y=78+j*31
      box(x,y,164,3,'#9e744c')
      box(x+2,y+3,160,1.5,'#fff4ce')
      glow(x+80,y+10,86,'#ffeba977')
      for(let i=0;i<8;i++){
        const px=x+9+i*19
        const color=i%3===1?'#f0ead0':i%3===2?'#b26f4b':'#3d785d'
        box(px,y-17,13,17,color,1.2)
        box(px,y-17,13,2,'#d9b567')
        box(px+3,y-12,7,6,'#f4e0af')
      }
    }
  }
  for(const [x,y,r] of [[67,45,10],[172,29,15],[478,37,12],[607,50,16],[545,21,8]]){
    box(x-.7,0,1.4,y,'#947044')
    box(x-3,y-r-4,6,8,'#bc9856',1)
    glow(x,y,3*r,'#fff7c3c9')
    oval(x,y,r,r,v(y-r,2*r,'#fffde8','#fff6c8','#edc381'))
  }
  // 烘焙柜三层，各有独立的灯带和盘托。
  const top=h*.53,foot=h*.86
  box(23,top,187,foot-top,'#9e8666')
  for(let j=0;j<3;j++){
    const row=top+j*(foot-top)/3,high=(foot-top)/3
    box(26,row+1,181,high-2,v(row,high,'#fff0b4','#b98c56','#705239'))
    box(28,row+1,177,1.5,'#fff5c8')
    for(let i=0;i<5;i++){
      const x=44+36*i, y=row+high-4
      oval(x,y,15,2.7,'#f3e6cc')
      oval(x,y-4.5,11,5.2,v(y-9,8,'#f5cd7a','#b06429'))
      for(let m=-1;m<=1;m++)oval(x+5*m,y-7,1.2,3.3,'#ffe4a5',.6)
    }
  }
  poly('#d8eef22b',31,top,58,top,121,foot,90,foot)
  box(21,top-4,191,4,'#dbcba8')
  box(21,foot,191,6,'#665640')
  // 右侧柜台，海盐粉、浅茶色、翠绿三杯，玻璃杯壁、封口和吸管各自分层。
  const bar=h*.57
  planks(b,468,bar,226,foot-bar,'#d5ad71','#90724b',6)
  box(464,bar-5,230,7,'#fcf0d7')
  box(470,bar+2,222,2,'#fff4c3')
  box(482,bar+13,79,foot-bar-24,'#f2e4c6',4)
  text('取 茶',521,(foot+bar)*.5,15,'#15604a')
  till(b,489,bar-5)
  cup(b,533,bar-5,25,'#fff0db','#e67271')
  cup(b,563,bar-5,28,'#fff6de','#b2723a')
  cup(b,594,bar-5,25,'#e4f7a9','#5aa275')
  plant(b,659,foot+12,1.35)
}

// 粤式餐厅。深木格扇、山水横幅、纱灯、圆桌和蒸笼形成两侧不同景别。
function canton(b,w,h) {
  const {box,oval,poly,u,v,text,glow}=b
  room(b,w,h,'#33201c','#ffce81','#936846','#4d2a20')
  const half=w/2
  for(const x of [36,w-450]){
    box(x,27,414,122,'#421e16')
    box(x+7,32,400,110,'#d4a262')
    box(x+11,36,392,102,v(36,102,'#f4deb0','#e0b874'))
    if(x<w*.5)oval(x+278,62,18,18,'#ca6340')
    for(let j=0;j<3;j++){
      const ridge=[]
      for(let i=0;i<=28;i++)ridge.push(x+11+i*14,77+16*j+13*Math.sin(i*.52+j*4+x*.008)+6*Math.sin(i*2.3))
      poly(['#bf9f72','#877553','#4c5746'][j],x+11,138,...ridge,x+403,138)
    }
    for(let i=0;i<6;i++)box(x+70+i*53,116+i%2*8,47,1.8,'#e3c29388')
  }
  planks(b,459,24,w-918,124,'#683b25','#2b1816',14)
  for(const x of [481,759]){
    box(x,38,84,106,'#cb9457')
    for(let d=0;d<5;d++)box(x+2+19*d,38,4,106,'#4c2018')
    for(let d=0;d<4;d++)box(x,41+32*d,84,3,'#4c2018')
    box(x+19,72,46,34,'#481f14')
    box(x+25,78,34,22,'#bf8c4c')
  }
  box(half-81,45,162,41,'#c89e5c')
  box(half-78,48,156,35,'#4a2018')
  text('广 式 茶 点',half,66,18,'#ffdb93')
  planks(b,half-78,124,156,41,'#8f3e25','#3a160f')
  box(half-81,119,162,6,'#ce9958')
  till(b,half+38,119)
  plant(b,half-72,120,.5)
  for(const x of [114,365,535,792,970,1210]){
    const y=37+(x%5)*4
    box(x-1,0,2,y,'#38211a')
    glow(x,y,66,'#ffb155cf')
    box(x-8,y-22,16,45,'#b57e3a',2)
    oval(x,y,22,19,u(x-22,44,'#93221e','#fa5934','#ffad49','#fa5934','#94201a'))
    for(let k=-2;k<=2;k++)oval(x+k*7,y,1.25,18-Math.abs(k)*1.7,'#7c23194f')
    box(x-4,y+22,8,3,'#651b12')
    box(x-1,y+25,2,14,'#e69c3e')
    box(x-3,y+36,6,12,'#ab261a')
  }
  for(const x of [130,392,974,1216]){
    oval(x,225,102,11,'#2b100a80')
    for(const dx of [-65,0,65]){
      box(x+dx-21,119,42,48,'#58271c',6)
      box(x+dx-16,127,32,38,'#ab6c41',4)
    }
    box(x-23,185,46,38,'#3c201c')
    oval(x,221,42,5,'#301e1a')
    box(x-92,163,184,29,v(163,29,'#cdb68c','#d8bb87','#957346'),8)
    oval(x,192,92,10,'#b09165')
    oval(x,162,93,17,'#fae4b3')
    oval(x,158,59,8.2,'#c59763')
    for(const dx of [-31,0,31]) {
      const z=dx===0?3:2
      for(let n=0;n<z;n++){
        box(x+dx-13,148-7*n,26,7,u(x+dx-13,26,'#b47533','#fdcf79','#bb7635'))
        oval(x+dx,148-7*n,13,2.3,'#f8c57a')
        if(n===z-1)for(const k of [-1,0,1])oval(x+dx+6*k,146-7*n,4,3,'#fff4da')
      }
    }
    for(const dx of [-74,-48,46,73]){
      const y=Math.abs(dx)<50?169:164
      oval(x+dx,y,12,2.7,'#c9b796')
      box(x+dx-5,y-7,10,6,'#ecdec4',2)
      oval(x+dx,y-7,5,1.5,'#9e6234')
    }
    for(const dx of [-47,47]){
      box(x+dx-21,181,4,53,'#36201a')
      box(x+dx+17,181,4,53,'#36201a')
      box(x+dx-23,176,46,28,'#62251a',6)
      box(x+dx-18,180,36,19,'#904329',5)
      box(x+dx-26,200,52,7,'#532715',2)
    }
  }
  plant(b,523,h-9,1.55)
  plant(b,800,h-9,1.55)
}

// 远处楼体与路边树影在玻璃上作低对比反射。跨过门扇时只改变玻璃明暗，
// 不改变室内物件比例。金属装饰条、门夹和拉手最后绘制。
function glazing(b,w,h,accent) {
  const {box,poly,v,u,oval}=b
  const mid=w/2,left=mid-100,right=mid+100
  box(0,0,w,h,v(0,h,'#d4eaff51','#b5daed19','#55748b14','#1e344437'))
  for(let i=0;i<7;i++){
    const x=w*i/6-48,top=13+Math.abs(54*Math.sin(i*2.2))
    const width=46+(i%3)*16
    box(x,top,width,h*.58-top,'#45617f18')
    for(let j=1;j<7;j++)box(x+j*width/7,top,1.2,h*.58-top,'#e3f4fb30')
    for(let j=top+7;j<h*.56;j+=10)box(x,j,width,1.6,'#d0e4f728')
  }
  for(const x of [w*.11,w*.83]){
    poly('#192d3035',x-3,h*.74,x+4,h*.74,x,h*.31)
    for(let i=0;i<35;i++){
      const t=i*2.4,r=Math.sqrt(i)
      oval(x+12*Math.cos(t)*r,h*.37+6*Math.sin(t)*r,13,9,'#1533330f',t)
    }
  }
  for(const x of [w*.07,w*.47,w*.69,w*.95]){
    const slant=h*.41
    poly('#edf8ff19',x,0,x+43,0,x+43-slant,h,x-slant,h)
    poly('#ecf9ff21',x+50,0,x+54,0,x+54-slant,h,x+50-slant,h)
  }
  box(left,0,200,h,'#182e351a')
  box(0,0,w,13,v(0,13,'#06151977','#06151900'))
  // 分段防撞标识。玻璃底座不遮挡门槛。
  box(0,h-96,w,3.1,'#edffff4d')
  for(let x=9;x<w;x+=32)box(x,h-95.3,20,1.8,accent)
  box(0,h-7,w,7,v(h-7,7,'#8b9897','#263335','#161c1f'))
  const bays=Math.ceil(left/165)
  for(let i=1;i<bays;i++)for(const x of [i*left/bays,w-i*left/bays]){
    box(x-3,0,6,h,u(x-3,6,'#17232b','#626c6e','#182125','#101a1e'))
    box(x+3,2,.9,h-5,'#e6f5ec91')
  }
  const metal=(x,a)=>u(x,a,'#444846','#dde3dc','#fdfaec','#8b9696','#595d5d','#e3e2d7')
  box(mid-1,0,2,h,'#253439b3')
  for(const side of [-1,1]){
    const x=mid+12*side
    for(const y of [h-137,h-77]){
      oval(x,y,4.5,4.5,'#17232581')
      oval(x,y,3.7,3.7,metal(x-4,8))
    }
    box(x-.5,h-139,5,71,'#09101088',2)
    box(x-2,h-142,4,70,metal(x-2,4),2)
    const end=mid+side*93-7
    for(const y of [0,h-9])box(end,y,14,9,metal(end,14),1)
  }
}

const scenes={shop_mcdonalds:diner,shop_milktea:teaHouse,shop_rest:canton}

export function drawWindow(ctx,sign,height,aw,ah,cw,ch,pad){
  const [col,cols]=slots[sign.locId]
  const x=col*cw+pad,y=ah-WINDOW_ROWS*ch+pad
  const width=cols*cw-2*pad,high=WINDOW_ROWS*ch-2*pad
  const w=sign.w*500,h=height*500,b=brushes(ctx)
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(width/w,high/h)
  ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip()
  scenes[sign.locId](b,w,h)
  glazing(b,w,h,sign.bg)
  ctx.restore()
  return {u0:x/aw,v0:1-(y+high)/ah,u1:(x+width)/aw,v1:1-y/ah}
}
