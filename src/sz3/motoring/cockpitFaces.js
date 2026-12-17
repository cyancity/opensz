// 固定 480 × 184 纹理，坐标以表心和文字中心为基准。表盘刻度顺时针，0° 向右。
const ink = '#080d12', white = '#f7fbff', silver = '#b8cbd5', hot = '#ff6048'
const cream = '#fff0cf', amber = '#ffc164', mint = '#76ffdb'
const rad = Math.PI / 180

function rect(c, x, y, w, h, color) {
  c.fillStyle = color
  c.fillRect(x,y,w,h)
}

function label(c, value, x, y, size, width, color, weight = 700) {
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = weight + ' ' + size + 'px Arial, sans-serif'
  c.fillStyle = color
  c.fillText(String(value),x,y,width)
}

function disc(c, x, y, r, color) {
  c.beginPath()
  c.arc(x,y,r,0,2*Math.PI)
  c.fillStyle = color
  c.fill()
}

function arc(c, x, y, r, start, end, width, color) {
  c.beginPath()
  c.arc(x,y,r,start*rad,end*rad)
  c.lineWidth = width
  c.strokeStyle = color
  c.stroke()
}

function polygon(c, color, ...p) {
  c.beginPath()
  c.moveTo(p[0],p[1])
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i],p[i+1])
  c.fillStyle = color
  c.fill()
}

function rev(d) {
  return Math.min(1,d.rpm/d.limit)
}

function gearColor(d, accent) {
  if (d.mode === 'R') return amber
  if (d.mode === 'N') return silver
  return accent
}

function rpmColor(d, accent) {
  return !d.electric && rev(d) >= .92 ? hot : accent
}

// 双层金属表圈。圆表下沿留出数显窗口，指针在窗口后方运动。
function bezel(c, x, y, r, classic = false) {
  disc(c,x,y,r,'#030609')
  arc(c,x,y,r-2,0,360,3,classic ? '#655e55' : '#45505c')
  arc(c,x,y,r-2,205,335,2,classic ? '#c7bfaa' : '#c6d3da')
  disc(c,x,y,r-5,classic ? '#191a19' : '#111923')
  arc(c,x,y,r-6,25,155,1,'#354047')
}

function ticks(c, x, y, r, count, major, color, start = 160, span = 220) {
  for (let i = 0; i <= count; i++) {
    const a = (start + span*i/count)*rad, dx = Math.cos(a), dy = Math.sin(a)
    const bold = i % major === 0
    const inner = r - (bold ? 10 : 5)
    c.beginPath()
    c.moveTo(x+r*dx,y+r*dy)
    c.lineTo(x+inner*dx,y+inner*dy)
    c.strokeStyle = color
    c.lineWidth = bold ? 3 : 1.4
    c.stroke()
  }
}

function needle(c, x, y, r, value, color) {
  const a = (160 + 220*Math.min(1,value))*rad
  const dx = Math.cos(a), dy = Math.sin(a), w = r > 40 ? 4 : 2
  polygon(c,color, x-dx*w*2-dy*w,y-dy*w*2+dx*w, x+r*dx-dy,y+r*dy+dx,
    x+r*dx+dy,y+r*dy-dx, x-dx*w*2+dy*w,y-dy*w*2-dx*w)
  disc(c,x,y,w*2.5,'#5d6367')
  disc(c,x,y,w*2,ink)
}

function tachMax(d) {
  return Math.ceil(d.limit/1000 + .5)
}

function scale(c, d, x, r, speed = false, classic = false) {
  const n = speed ? 8 : tachMax(d), color = classic ? cream : white
  bezel(c,x,92,r,classic)
  const redline = 160 + 220*d.limit/(n*1000)
  if (!speed) arc(c,x,92,r-12,redline,380,9,'#de372b')
  ticks(c,x,92,r-8,n*5,5,color)
  for (let i = 0; i <= n; i++) {
    const a = (160 + 220*i/n)*rad
    label(c,speed ? i*40 : i,x+(r-28)*Math.cos(a),92+(r-28)*Math.sin(a),
      classic ? 13 : 16,20,color)
  }
  label(c,speed ? 'km/h' : '×1000',x,67,12,50,silver)
}

function tach(c, d, x, r, accent, classic = false) {
  needle(c,x,92,r-9,d.rpm/(tachMax(d)*1000),classic ? '#ff913d' : hot)
  const w = classic ? 99 : 120
  rect(c,x-w/2,119,w,classic ? 37 : 43,'#030609')
  label(c,d.rpm,x,classic ? 139 : 143,classic ? 44 : 52,w-4,rpmColor(d,accent))
  label(c,'RPM',x,classic ? 161 : 170,classic ? 10 : 13,42,silver)
}

// 中置机械转速表，两侧为换挡灯和车速弧，下沿独立显示踏板开度。
function trackPlate(c, d) {
  for (const x of [77,403]) {
    bezel(c,x,94,76)
    arc(c,x,94,65,160,380,4,'#384452')
    ticks(c,x,94,68,24,4,silver,201,138)
  }
  label(c,'BRK',23,176,13,30,silver)
  label(c,'THR',457,176,13,30,silver)
  scale(c,d,240,91)
}

function track(c, d) {
  for (let i = 0; i < 12; i++) {
    rect(c,145-i*9,171,7,9,i < d.brake*12 ? hot : '#392327')
    rect(c,328+i*9,171,7,9,i < d.throttle*12 ? mint : '#173631')
  }
  for (let i = 0; i < 9; i++) {
    const a = 214 + i*14
    const color = i < 4 ? mint : i < 7 ? '#ffdb44' : hot
    arc(c,77,94,55,a,a+10,8,rev(d) >= .55+i*.05 ? color : '#374452')
  }
  arc(c,403,94,65,160,160+220*Math.min(1,d.kph/320),6,'#ffdb44')
  label(c,d.mode,77,101,74,110,gearColor(d,'#ffdb44'))
  label(c,d.kph,403,100,84,115,white)
  label(c,'km/h',403,144,20,62,silver)
  tach(c,d,240,91,white)
}

// 五圆表从外向内叠放。两只小指针分别跟随制动和油门。
function classicPlate(c, d) {
  for (const x of [28,452]) {
    bezel(c,x,100,28,true)
    ticks(c,x,100,21,8,4,cream)
    label(c,x === 28 ? 'BRK' : 'THR',x,112,9,26,cream)
  }
  for (const x of [109,371]) {
    bezel(c,x,96,60,true)
    ticks(c,x,96,52,24,4,cream,202,136)
  }
  scale(c,d,240,78,false,true)
}

function classic(c, d) {
  needle(c,28,100,19,d.brake,'#ff913d')
  needle(c,452,100,19,d.throttle,'#ff913d')
  label(c,d.mode,109,100,63,87,gearColor(d,amber))
  label(c,d.kph,371,98,69,98,cream)
  label(c,'km/h',371,130,17,54,cream)
  tach(c,d,240,78,cream,true)
}

function twinPlate(c, d) {
  scale(c,d,94,90,true)
  scale(c,d,386,90)
  for (const x of [192,288]) rect(c,x,53,2,78,'#356998')
  for (const x of [94,386]) arc(c,x,92,84,178,272,3,'#5cbcff')
}

function twin(c, d) {
  needle(c,94,92,81,d.kph/320,hot)
  rect(c,34,116,120,48,ink)
  label(c,d.mode,240,95,74,94,gearColor(d,'#84d4ff'))
  label(c,d.kph,94,142,68,116,white)
  tach(c,d,386,90,white)
}

function roadPlate(c, d) {
  scale(c,d,94,90)
  polygon(c,'#143834',207,45,468,45,468,157,352,157,382,51,205,51)
  polygon(c,'#d7ff6b',350,157,378,57,382,57,354,157)
}

function road(c, d) {
  for (let i = 0; i < 15; i++) {
    const color = i < 10 ? '#c6fa61' : i < 13 ? amber : hot
    disc(c,209+18*i,26,6,i < Math.round(rev(d)*15) ? color : '#34413e')
  }
  label(c,d.mode,420,105,68,84,gearColor(d,'#d7ff6b'))
  label(c,d.kph,273,98,108,169,white)
  label(c,'km/h',267,157,23,90,silver)
  tach(c,d,94,90,white)
}

// 两种折角横屏，分别使用贯穿式斜齿和从中间向两翼展开的转速灯。
function wedge(c, d) {
  const gold = '#ffca41'
  polygon(c,'#262b32',0,92,51,40,450,40,480,70,480,150,448,182,44,182,0,138)
  polygon(c,ink,4,94,54,44,448,44,476,72,476,148,446,178,46,178,4,136)
  polygon(c,gearColor(d,gold),9,99,54,51,142,51,111,170,51,170,9,131)
  for (let i = 0; i < 30; i++) {
    const x = 7 + 15*i, h = i < 10 ? 12+i : 22
    const color = i < 26 ? gold : hot
    polygon(c,i < Math.round(rev(d)*30) ? color : '#393b40',
      x,33,x+8,33-h,x+20,33-h,x+12,33)
  }
  polygon(c,'#493f2a',315,151,342,68,471,68,471,144,464,151)
  label(c,d.mode,72,113,70,96,ink)
  label(c,d.kph,230,102,122,177,white,900)
  label(c,'km/h',229,160,22,78,silver)
  label(c,d.rpm,402,101,58,131,rpmColor(d,gold))
  label(c,'RPM',402,137,19,83,white)
}

function wings(c, d) {
  const flame = '#ff904f', n = Math.round(rev(d)*16)
  for (const dir of [-1,1]) {
    for (let i = 0; i < 16; i++) {
      const x = 240 + dir*(i*14+7), y = i < 6 ? 35-i*4 : 11
      polygon(c,i < n ? (i < 14 ? flame : hot) : '#46312c',
        x,y,x+dir*11,y,x+dir*15,y+18,x+dir*4,y+18)
    }
  }
  polygon(c,'#35201e',0,38,172,38,207,71,332,71,365,38,480,38,480,170,0,170)
  polygon(c,ink,0,42,170,42,205,75,330,75,363,42,480,42,480,166,0,166)
  polygon(c,'#793729',345,166,383,42,480,42,480,166)
  label(c,d.mode,419,110,79,101,gearColor(d,white))
  label(c,d.kph,98,96,123,181,white,900)
  label(c,'km/h',98,151,22,90,silver)
  label(c,d.rpm,270,108,60,145,rpmColor(d,flame))
  label(c,'RPM',270,148,21,70,silver)
}

function hatch(c, d) {
  const blue = '#91dcff'
  rect(c,12,20,106,144,'#16394e')
  rect(c,12,20,106,5,blue)
  rect(c,308,20,2,144,'#445461')
  const bars = Math.round(rev(d)*12)
  for (let i = 0; i < 12; i++) {
    const h = 12+i*3
    rect(c,325+i*12,66-h,9,h,i < bars ? (i >= 10 ? hot : blue) : '#344a57')
  }
  label(c,d.mode,65,96,76,98,gearColor(d,blue))
  label(c,d.kph,214,82,123,174,white)
  label(c,'km/h',214,145,27,96,silver)
  label(c,d.rpm,395,105,62,142,rpmColor(d,blue))
  label(c,'RPM',395,149,24,80,silver)
}

function cityEV(c, d) {
  const teal = '#006856'
  rect(c,0,0,480,184,'#e2f5f3')
  rect(c,23,149,434,8,'#aecfce')
  rect(c,23,149,434*rev(d),8,teal)
  disc(c,64,83,44,d.mode === 'R' ? '#a44123' : teal)
  label(c,d.mode,64,87,74,71,white)
  label(c,d.kph,221,72,132,196,ink)
  label(c,'km/h',221,128,24,90,teal)
  label(c,d.rpm,399,79,53,142,teal)
  label(c,'EV RPM',399,119,21,103,teal)
}

function turbine(c, d) {
  const cyan = '#54eeff'
  for (const dir of [-1,1]) {
    const start = dir === 1 ? 300 : 120
    arc(c,231,92,101,start,start+120,7,'#1e3945')
    arc(c,231,92,101,start,start+120*rev(d),7,cyan)
    arc(c,231,92,108,start+34,start+86,2,mint)
  }
  label(c,d.mode,62,94,86,100,gearColor(d,mint))
  label(c,d.kph,231,83,122,172,white)
  label(c,'km/h',231,148,24,90,cyan)
  label(c,d.rpm,407,84,55,131,mint)
  label(c,'EV RPM',407,129,20,105,silver)
}

// 小屏保留全宽转速带和车型配色，给三组主读数让出空间。
// 仅支持矩形与文字的绘图环境同样可以使用这套布局。
function narrow(c, d, {accent,band}) {
  if (d.electric) {
    const w = 468*rev(d)
    rect(c,6,10,468,12,'#30414c')
    rect(c,band === 'split' ? 240-w/2 : 6,10,w,12,accent)
  } else {
    const bars = Math.round(rev(d)*24)
    for (let i = 0; i < 24; i++) {
      const step = band === 'split' ? Math.abs(i-11.5)*2-1 : i
      const red = step >= 21
      const h = band === 'ramp' ? 8+i*.65 : band === 'ticks' && i%3 ? 10 : 17
      const color = step < bars ? (red ? hot : accent) : red ? '#682d2c' : '#30414c'
      rect(c,6+19.6*i,26-h,band === 'ticks' ? 10 : 17,h,color)
    }
  }
  rect(c,6,39,111,133,'#172a36')
  label(c,d.mode,61,109,85,104,gearColor(d,accent))
  label(c,d.kph,221,90,138,196,white,900)
  label(c,'km/h',221,159,30,100,silver)
  label(c,d.rpm,401,95,67,149,rpmColor(d,accent))
  label(c,d.electric ? 'EV RPM' : 'RPM',401,147,27,135,silver)
}

const faces = {
  'gpt-992-gt3': {accent:'#ffdb44', plate:trackPlate, draw:track},
  'gpt-964-rs': {accent:cream, plate:classicPlate, draw:classic, band:'ticks'},
  'gpt-m4-f82': {accent:'#84baff', plate:twinPlate, draw:twin},
  'gpt-emira': {accent:'#d7ff6b', plate:roadPlate, draw:road},
  'gpt-aventador-svj': {accent:'#ffca41', draw:wedge, band:'ramp'},
  'gpt-revuelto': {accent:'#ff904f', draw:wings, band:'split'},
  'gpt-evija': {accent:'#54eeff', draw:turbine, band:'split'},
  'city-hatch': {accent:'#91dcff', draw:hatch, band:'ramp'},
  'city-crossover': {accent:mint, draw:cityEV},
}

export function createFacePainter(canvas, c) {
  const vector = ['beginPath','moveTo','lineTo','arc','stroke','fill'].every(k => typeof c[k] === 'function')
  // 只缓存当前机械表的静态刻度。无离屏画布时直接画到原纹理上。
  let layer, base, cachedFace, limit
  function draw(d) {
    const face = Object.hasOwn(faces,d.id) ? faces[d.id] : faces[d.electric ? 'city-crossover' : 'city-hatch']
    if (!d.compact && face.plate && c.drawImage && !layer) {
      layer = canvas.ownerDocument?.createElement('canvas')
      if (layer) {
        layer.width = canvas.width
        layer.height = canvas.height
        base = layer.getContext('2d',{alpha:false})
      }
    }
    if (!d.compact && face.plate && base) {
      if (cachedFace !== face || limit !== d.limit) {
        rect(base,0,0,480,184,ink)
        face.plate(base,d)
        cachedFace = face
        limit = d.limit
      }
      c.drawImage(layer,0,0)
    } else {
      rect(c,0,0,480,184,ink)
      if (!d.compact) face.plate?.(c,d)
    }
    if (d.compact) narrow(c,d,face)
    else face.draw(c,d)
  }
  return {vector,draw}
}
