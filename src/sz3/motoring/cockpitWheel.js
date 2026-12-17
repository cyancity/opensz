import {builder, defaultCar, ink, interior, steel, tau} from './cockpitTrim.js'

// 轮圈截面半径、上下削平量、拇指托、横辐上扬量、下辐分叉、换挡拨片高度
const wheels = {
  gt:    [.047,0,.016,.022,.074,.048,.213],
  rs:    [.035,0,0,0,-.018,0,0],
  m4:    [.051,0,0,.017,.061,.066,.196],
  svj:   [.049,.026,.083,.024,.088,.128,.252],
  rev:   [.046,.057,.064,.03,.108,.104,.239],
  em:    [.044,.009,.053,.022,.054,.078,0],
  ev:    [.051,.096,.104,.02,.075,0,0],
  hatch: [.041,0,.022,.009,-.035,0,0],
  cross: [.043,.022,.046,.008,.007,0,0],
}

function leather({grid}, p, [tube,top,bottom,thumb]) {
  const {name,grip,rim,thread} = p
  const facets = ['svj','rev','ev'].includes(name)
  function surface(a,b,extra=0,paint,k=1) {
    const x = Math.sin(a), y = Math.cos(a)
    const swell = Math.exp(-(((y-.39)/.19)**2))*thumb
    const pad = .008*x**10
    const cs = Math.cos(b)
    const r = .359+(tube+extra+pad)*cs-swell*(1-cs)*.5
    // 削平中心线后再加截面，保留底部厚度。超跑两侧为切面握把。
    const dy = Math.max(bottom-.35,Math.min(.35-top,.35*y))-.35*y
    const dx = facets ? Math.sign(x)*Math.min(0,(name==='ev' ? .313 : .337)-Math.abs(.35*x)) : 0
    const z = (.0059+pad*.10+extra*.11)*Math.sin(b)
    return [x*r+dx,y*r+dy,z,paint ?? rim,k*(.82+.29*y)]
  }
  const light = [.21,.68,1.68,1.05,.48,.27,.12,.23,.15,.11,.13,.17,.21]
  // 独立分段使翻毛皮与光面握把接缝清楚，避免在相邻顶点间串色。
  for (let i=0;i<88;i++) {
    const a = (i+.5)*tau/88, y = Math.cos(a)
    const hand = y<.56 && y>-.48
    grid(1,12,(u,j) => surface((i+u)*tau/88,j*tau/12,0,hand ? grip : rim,
      light[j]*(hand && i%2 ? .91 : 1)),true)
    if (hand && thumb>.01) {
      for (let row=0;row<2;row++) {
        grid(1,1,(u,v) => surface(a+(u-.5+row*.42)*.022,1.15+row*.47+v*.155,.0011,ink,.62),true)
      }
    }
  }
  function wrap(a,span,paint,k) {
    grid(2,12,(u,j) => surface(a+(u-1)*span,j*tau/12,.0017,paint,k*light[j]),true)
  }
  for (const s of [-1,1]) for (const angle of [14,29]) wrap(s*angle*tau/88,.012,ink,1)
  if (name==='gt') wrap(0,.079,0xffcf20,1.55)
  if (name==='svj' || name==='em') for (const s of [-1,1]) wrap(s*.085,.022,thread,1.2)
  if (name==='rev') for (const s of [-1,1]) wrap(s*.73,.041,thread,1.3)
  if (name==='ev') wrap(0,.15,thread,1.2)
  const classic = name==='rs', stitches = classic ? 58 : 88
  for (let i=0;i<stitches;i++) {
    const paint = name==='m4' ? [thread,0x4774e2,0xf55250][i%3] : thread
    grid(1,1,(u,v) => surface((i+.65*u)*tau/stitches,2.17+.14*v+(i%2 ? u : 1-u)*.17,
      .0016,paint,classic ? .55 : .91),true)
  }
}

function paddle({grid,line},s,h,p) {
  const tall = h>.22, x = tall ? .113 : .146
  const shape = [[.208,.218],[x-.011,x+.079],[x-.034,x+.031],[x-.023,x+.018]]
  const colors = [ink,steel,0x58646b,0x232c33,0x4e575f,tall ? p.thread : steel,ink]
  grid(6,3,(i,j) => {
    const [lo,hi] = shape[j]
    return [s*(lo+(hi-lo)*[0,.07,.18,.29,.82,.94,1][i]),[-.095,.088,h-.016,h][j],
      -.0065+j*.00042,colors[i],j===0 ? .2 : 1]
  })
  line(s*x-.014,h-.04,s*x+.022,h-.04,.008,-.005,0xffffff)
  if (s>0) line(x+.004,h-.058,x+.004,h-.022,.008,-.0049,0xffffff)
  for (let j=0;j<3;j++) line(s*x-.012,h-.069-j*.011,s*x+.012,h-.069-j*.011,.004,-.005,ink)
}

function spokes(b,p,[,,,,rise,fork,height]) {
  const {grid,plate,line} = b
  const {name,thread,trim,pad} = p
  const classic = name==='rs', floating = name==='ev' || name==='cross'
  const sharp = name==='svj'||name==='rev'
  for (const s of [-1,1]) {
    if (height) paddle(b,s,height,p)
    const metal = classic ? 0x796557 : floating ? pad : steel
    const colors = [ink,metal,trim,ink,0x313942,0x151c23,metal,ink]
    grid(4,7,(i,j) => {
      const t = i/4, offset = (classic ? .068 : .091)-t*.03
      const y = t*rise+(sharp ? -.012*Math.sin(t*Math.PI) : 0)
      return [s*(.074+.277*t),y+offset*[-1,-.9,-.68,-.52,-.4,.76,.91,1][j]-(j<5 ? Math.max(0,rise*t)*.74 : 0),
        -.0019+.0018*t,colors[j],.54+.4*t]
    })
    if (!floating && (!classic || s===1)) {
      // 下辐留出镂空，内侧倒角接轮芯。
      grid(3,6,(i,j) => {
        const t = i/3, w = fork ? .031-.01*t : .076-.022*t
        return [s*(fork*(.47+.53*t)+(j/3-1)*w),-.084-.26*t+t*wheels[name][2],
          -.002+.001*t,[ink,metal,trim,0x1b232b,0x11161b,metal,ink][j]]
      })
    }
    if (classic) {
      line(.116*s,-.045,.317*s,-.062,.007,.0005,0x191614)
      continue
    }
    // 多功能键偏向轮缘，横屏的固定仪表留在其内侧。
    const x = .274*s, y = rise*.84
    plate(x,y,.104,.092,sharp ? .59 : .25,[[1,.0003,ink],[.92,.0008,trim],[.82,.001,ink],[0,.0011,0x222832]],s*.007)
    if (sharp || name==='gt' || floating) {
      plate(x,y,.053,.055,-12,[[1,.0014,steel],[.79,.0017,ink],[.62,.0019,sharp ? thread : 0x596371],[0,.0021,ink]])
      line(x,y+.011,x,y+.023,.005,.0023,0xffffff)
    } else {
      for (let i=-1;i<=1;i++) {
        line(x-.024,y+i*.019,x+.024,y+i*.019,.014,.0014,i ? 0x39414c : steel,.5,1.2)
        line(x-.008,y+i*.019,x+.008,y+i*.019,.004,.0016,i ? steel : ink)
      }
    }
    if (name==='m4'||sharp||name==='gt') {
      const key = .199*s, Y = sharp ? .163 : .171
      plate(key,Y-.04,.068,.125,.29,[[1,-.002,ink],[.9,-.0011,trim],[.79,-.0007,ink],[0,-.0005,0x202932]],-.013*s)
      plate(key,Y,.046,.033,.35,[[1,-.0002,ink],[.81,.0004,sharp ? thread : 0xe84138],[0,.0006,sharp ? trim : 0x851c16]])
      line(key-.009,Y+.003,key+.009,Y+.003,.004,.0009,steel)
    }
  }
}

export function wheelGeometry(id=defaultCar) {
  const b = builder(true), p = interior(id)
  const {name,rim,trim} = p
  const shape = wheels[name]
  leather(b,p,shape)
  spokes(b,p,shape)
  const classic = name==='rs', round = ['gt','m4','hatch'].includes(name)
  const cut = round ? -24 : classic ? .18 : name==='ev' ? .73 : .44
  b.plate(0,-.009,classic ? .382 : .292,classic ? .195 : .256,cut,[
    [1,-.003,ink],[.982,-.0004,trim],[.93,.0001,ink],[.88,.0009,rim],[.72,.0016,rim,.53],[0,.0022,rim,.94]])
  if (name==='gt') {
    // 下辐的哑黑镂孔衬底与抛光边，避免转向时能透视到后方饰板。
    b.grid(6,3,(i,j) => [(i/3-1)*[.036,.06,.065,.049][j],[-.1,-.18,-.272,-.32][j],
      -.0007,[steel,trim,ink,0x141922,ink,trim,steel][i],1-j*.17])
  }
  // 素面气囊盖与压印喇叭符号
  for (const s of [-1,1]) {
    b.line(-.024,.012*s,.008,.012*s,.004,.0025,steel)
    b.line(.008,.012*s,.023,.022*s,.004,.0025,steel)
    b.line(.035,.002*s,.043,.012*s,.003,.0025,trim)
  }
  b.line(-.024,-.012,-.024,.012,.004,.0025,steel)
  b.line(.023,-.022,.023,.022,.004,.0025,steel)
  return b.finish()
}
