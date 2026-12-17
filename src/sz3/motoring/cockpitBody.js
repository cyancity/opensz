import {builder, defaultCar, ink, interior, steel} from './cockpitTrim.js'
import {cabinSides} from './cockpitCabin.js'
import {air, consoleTrim} from './cockpitConsole.js'
export {wheelGeometry} from './cockpitWheel.js'

// 半视场坐标系，前方 -Z。驾驶侧隆起、台面落差、乘客侧折线、手套箱切角。
const fascia = {
  gt:    [.079,.002,.03,.21],
  rs:    [.094,.016,.006,.085],
  m4:    [.071,-.012,.062,.19],
  svj:   [.092,-.005,.088,.56],
  rev:   [.083,.008,.108,.38],
  em:    [.062,.013,.046,.27],
  ev:    [.045,-.013,.083,.62],
  hatch: [.1,.012,.025,.35],
  cross: [.029,-.016,.009,.14],
}

function shell(b,p,portrait) {
  const {name,top,pad,trim,thread} = p
  const [rise,offset,sweep,cut] = fascia[name]
  const sharp = ['svj','rev','ev'].includes(name)
  const left = portrait ? -.08 : -.31
  const span = portrait ? .558 : .282
  const bands = [
    [-.538,.271,ink],[-.553,.262,0x252d34],[-.56,.252,ink],
    [-.586,.241,top,.61],[-.637,.219,top,1.39],[-.659,.209,top],
    [-.672,.207,top,.45],[-.684,.206,ink],[-.69,.205,steel,.7],
    [-.698,.205,trim],[-.709,.204,ink],[-.783,.209,ink],
    [-.794,.204,trim,.53],[-.801,.203,thread,.82],[-.807,.203,ink],
    [-.827,.202,pad,.53],[-.86,.201,pad],[-.993,.201,pad,.45],
    [-1.053,.207,ink],[-1.31,.188,top,.31],[-2.45,.127,ink],
  ]
  function curve(x) {
    const driver = Math.abs(x-left)/span
    const arch = sharp ? Math.max(0,Math.min(1,1.94-1.83*driver)) : Math.exp(-(driver**4))
    const wing = sharp ? Math.abs(.53-x) : (x-.53)**2
    return offset+rise*arch-.037*x*x+sweep*(x>0 ? wing-.22 : 0)
  }
  const xs = Array.from({length : 31},(_,i) => (i-15)*.078)
  b.grid(xs.length-1,bands.length-1,(i,j) => {
    const x = xs[i], [y,d,tint,k=1] = bands[j]
    const lift = curve(x)*[.64,.64,.67,.86,1,1][Math.min(5,j)]
    return b.point(x,y+lift,-d*(1-.047*x*x),tint,k*(.76+.16*Math.cos(7*x+1)))
  })
  // 仪表眉与副驾沿边的明线。副驾面板单独收边，浅色饰条在右车门处折回。
  for (let i=-44;i<44;i++) {
    const x = i*.023, X = x+.014
    b.line(x,-.665+curve(x),X,-.665+curve(X),.0038,-.193,thread,.65)
  }
  if (portrait) return
  const {line,plate} = b
  const x = name==='cross' ? .643 : .613, w = name==='cross' ? .44 : .505
  plate(x,-.96,w,.219,cut,[[1,-.193,ink],[.973,-.191,pad,1.09],[.932,-.189,pad,.79],[0,-.189,pad,.52]],-.019)
  plate(x,-.896,.114,.038,.26,[[1,-.186,ink],[.8,-.184,trim],[.55,-.183,ink],[0,-.183,ink]])
  line(x-.042,-.888,x+.042,-.888,.006,-.181,steel,.57,1.11)
  const start = name==='cross' ? .42 : .381
  // 不同饰面：风冷车为细纹，运动型号为斜切饰片，电动跨界车为木色宽饰板。
  const bar = name==='cross'||name==='rs'
  const n = sharp ? 4 : 14
  b.grid(n,4,(i,j) => {
    const X = start+(.737-start)*i/n
    const Y = -.746+curve(X)
    return b.point(X,Y+[.042,.035,.021,-.028,-.034][j],-.19,
      [ink,trim,bar ? trim : top,bar ? pad : ink,ink][j],.48+.36*i/n)
  })
  for (let i=0;i<(bar ? 4 : 25);i++) {
    const X = start+.009+i*.012
    if (bar) line(start,-.746+curve(start)+i*.009,.728,-.746+curve(.728)+i*.009,.003,-.188,ink,.53)
    else line(X,-.766+curve(X),X+.016,-.727+curve(X+.016),.0028,-.188,trim,i%2 ? .37 : .18)
  }
}

export function dashboardGeometry(id=defaultCar,portrait=false) {
  const b = builder(), p = interior(id)
  shell(b,p,portrait)
  air(b,p,portrait)
  consoleTrim(b,p,portrait)
  cabinSides(b,p)
  return b.finish()
}

// 车身漆由原批次材质相乘。车头中线偏右，两条翼子板高光向远端收束。
// 前缘高度、翼峰横距、隆起、中央折脊、出风孔间距、孔宽。
const bonnets = {
  gt:    [.438,.676,.056,.009,.157,.156],
  rs:    [.466,.713,.083,.004,0,0],
  m4:    [.452,.584,.034,.049,0,0],
  svj:   [.477,.536,.057,.031,.347,.165],
  rev:   [.461,.561,.036,.026,.397,.211],
  em:    [.472,.644,.066,.021,.238,.177],
  ev:    [.483,.696,.077,.029,.498,.151],
  hatch: [.483,.759,.024,.002,0,0],
  cross: [.453,.758,.017,.013,0,0],
}

export function hoodGeometry(id=defaultCar) {
  const b = builder(), {name} = interior(id)
  const [level,peak,flare,spine,intake,w] = bonnets[name]
  const angular = ['svj','rev','ev'].includes(name)
  const section = [
    [0,spine,.88],[.23*peak,spine*.82,.69],[.42*peak,.001,.47],
    [.67*peak,0,.63],[.73*peak,-.005,.19],[.75*peak,.002,.62],
    [.94*peak,flare*.89,.93],[peak,flare,1.37],[1.04*peak,flare*.85,.76],
    [1.15*peak,flare*.29,.31],[1.38,-.112,.52],
  ]
  function surface(i,t) {
    const [x,y,k] = section[Math.abs(i)]
    const spread = angular ? .49 : .195
    const X = .143+Math.sign(i)*x*(1+t*spread)
    const Y = -level-.171*t+y-.044*x*x
    return b.point(X,Y,-.412+t*.129,0xffffff,k*(1.19-.99*t))
  }
  const last = section.length-1
  b.grid(last*2,3,(i,j) => surface(i-last,j/3))
  if (intake) for (const s of [-1,1]) {
    const x = .143+s*intake
    const y = -level-.048+(intake/peak>.63 ? flare*.32 : 0)
    b.plate(x,y,w,.054,angular ? .54 : .21,[[1,-.326,0xffffff,.86],
      [.934,-.325,0x181c21],[.78,-.324,ink],[0,-.324,0x272e35]],-s*(angular ? .057 : .014))
    b.line(x-w*.31,y,x+w*.31,y,.006,-.322,0x787d81)
  }
  return b.finish()
}

export function binnacleGeometry(id=defaultCar) {
  const b = builder(true), {name,top,trim,thread} = interior(id)
  const [rise,,,cut] = fascia[name]
  // 沿 .444 × .171 动态面板保留完整矩形，所有饰面在 z=.008 后方。
  const angular = ['svj','rev','ev'].includes(name)
  const w = angular ? .512 : name==='rs' ? .513 : .488
  const h = .218+rise*.20
  b.plate(0,-.012,w,h,cut*.63,[[1,-.001,ink],[.994,.001,top],[.975,.004,trim],
    [.962,.005,steel,.72],[.942,.0056,top],[.904,.0062,ink],[0,.0072,ink]])
  if (name==='rs'||name==='m4'||name==='gt') {
    const apex = .102
    b.grid(20,4,(i,j) => {
      const t = i/10-1
      return [t*.221,apex-.013+(1-t*t)*rise*.16+j*.0035,.0073+j*.00012,
        [ink,top,trim,top,ink][j]]
    })
  }
  for (const s of [-1,1]) {
    const x = s*(w*.5-.012)
    if (angular) b.line(x-s*.009,.064,x,-.055,.009,.007,thread)
    else b.line(x,-.043,x,.043,.005,.007,trim)
  }
  return b.finish()
}
