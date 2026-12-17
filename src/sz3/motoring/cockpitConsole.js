import {ink, steel, tau} from './cockpitTrim.js'

// 中控相对方向柱向右偏置。竖屏横向单位更短，压缩可见范围，放大旋钮宽度。
const layouts = {
  // 中心，宽，高度中心，高，切角，屏幕边饰
  gt:    [.15,.361,-.731,.199,.11,0x77818b],
  rs:    [.16,.31,-.802,.138,.09,0x4c4340],
  m4:    [.156,.318,-.574,.17,.14,0x868f9b],
  svj:   [.165,.306,-.785,.23,.53,0x919e99],
  rev:   [.175,.237,-.817,.354,.22,0xbfc3c9],
  em:    [.161,.342,-.688,.218,.26,0x9b9286],
  ev:    [.16,.198,-.788,.33,.61,0x80b9bc],
  hatch: [.155,.269,-.732,.177,.19,0x46484c],
  cross: [.197,.416,-.684,.281,.12,0xdee5df],
}

function layout(p,portrait) {
  const [center,w,y,h,cut,rim] = layouts[p.name]
  return {x : portrait ? .763 : center,w : portrait ? Math.min(.48,w*1.56) : w,y,h,cut,rim}
}

function vent(b,p,x,y,w,h,cut) {
  const {line,plate} = b
  const round = cut<0, angular = cut>.35
  const edge = round ? p.trim : steel
  plate(x,y,w,h,cut,[[1,-.185,ink],[.957,-.182,edge,.69],[.89,-.18,0x242b34],[.82,-.181,ink],[0,-.182,ink]])
  for (let i=-1;i<=1;i++) {
    const dx = w*(.385-(round ? .076 : angular ? .04 : 0)*Math.abs(i))
    const Y = y+h*i*.204
    line(x-dx,Y,x+dx,Y,.009,-.178,0x4d5961,1,.49)
    line(x-dx,Y-.004,x+dx,Y-.004,.005,-.177,0x151a20)
  }
  line(x-w*.088,y,x+w*.088,y,.026,-.175,ink)
  line(x-w*.076,y+.003,x+w*.076,y+.003,.01,-.174,steel,1.4,.5)
}

export function air(b,p,portrait) {
  const {x,y,w,h} = layout(p,portrait)
  const {name} = p
  const round = ['hatch','em'].includes(name)
  const angular = name==='rev'||name==='svj'
  const low = name==='ev'||name==='cross'
  const cut = round ? -16 : angular ? .55 : .17
  const height = round ? .169 : low ? .061 : angular ? .126 : .113
  const dx = portrait ? .24 : round ? .094 : angular ? .133 : .157
  vent(b,p,portrait ? -.797 : -.784,-.779,dx,height,cut)
  if (!portrait) {
    vent(b,p,.832,-.764,dx,height,cut)
    if (round||angular) {
      vent(b,p,x-w/2-.056,y,.095,height,cut)
      vent(b,p,x+w/2+.056,y,.095,height,cut)
    }
  }
  if (round) return
  const Y = name==='m4' ? -.757 : name==='gt' ? -.902 : angular ? -.563 : name==='rs' ? -.648 : -.886
  const count = name==='ev'||name==='rs' ? 1 : 2
  const width = w*(angular ? 1.14 : 1)
  for (let i=0;i<count;i++) {
    vent(b,p,x+(i-(count-1)*.5)*width/count,Y,width/count-.012,low ? .051 : angular ? .094 : .099,cut)
  }
}

// 低亮度中控玻璃。纹理预算留给动态仪表，路网、音频电平和按键均为小色面。
function display({line,plate,grid,point},p,{x,y,w,h,cut,rim}) {
  const {name,thread} = p
  const classic = name==='rs', electric = name==='ev'||name==='cross'
  const glass = electric ? 0x18313d : 0x14202c
  plate(x,y,w,h,cut,[[1,-.179,ink],[.982,-.176,rim],[.951,-.175,ink],
    [.889,-.174,ink],[.865,-.173,classic ? 0x261c13 : glass],[0,-.173,classic ? ink : glass,.52]])
  const X = t => x+t*w, Y = t => y+t*h
  const stroke = (a,c,d,e,size,color,z=-.172) => line(X(a),Y(c),X(d),Y(e),h*size,z,color)
  if (classic) {
    stroke(-.24,.2,.24,.2,.28,ink)
    stroke(-.23,.1,.23,.1,.033,0xae9477)
    for (let i=-3;i<=3;i++) {
      stroke(i*.07-.028,-.177,i*.07+.028,-.177,.22,0x645240)
      stroke(i*.07-.011,-.16,i*.07+.011,-.16,.05,0xffad46,-.171)
    }
    return
  }
  if (['hatch','svj','ev'].includes(name)) {
    for (let i=-6;i<=6;i++) {
      const level = .12+.37*(.5+.5*Math.sin(i*4.9+.6))*(1-Math.abs(i)/9)
      stroke(i*.048,-.212,i*.048,level-.212,.024,thread)
    }
    stroke(-.236,-.306,.236,-.306,.031,0x617686)
    stroke(-.236,-.306,.067,-.306,.031,steel,-.171)
    return
  }
  // 临海路网和指向箭头，保留左侧一列快捷键。
  stroke(.21,-.35,.33,.29,.19,0x21536b)
  for (let i=-2;i<=2;i++) {
    const t=i*.124
    stroke(-.217,t-.068,.335,t+.087,.02,0x526474,-.1717)
    stroke(t+.046,.337,t+.108,-.33,.016,0x425868,-.1714)
  }
  stroke(-.121,-.35,-.144,.12,.041,0x58c7e7,-.1711)
  stroke(-.144,.12,.28,.23,.041,0x58c7e7,-.1708)
  grid(1,1,(i,j) => point(X(-.133+(i-.5)*j*.079),Y(.03-j*.2),-.17,0xfafdfb))
  for (let i=-1;i<=1;i++) stroke(-.387,i*.237,-.306,i*.237,.136,i ? 0x54798e : thread)
}

function dial({plate,line},x,y,size,ratio,accent,clock=false) {
  const dx = size*ratio
  plate(x,y,dx,size,-16,[[1,-.184,ink],[.92,-.174,steel],[.81,-.173,0x37414b],[.74,-.17,ink],[0,-.17,0x192128]])
  if (clock) {
    for (let i=0;i<12;i++) {
      const a = i*tau/12, u = dx*Math.cos(a), v = size*Math.sin(a)
      line(x+u*.26,y+v*.26,x+u*.335,y+v*.335,.004,-.168,steel)
    }
    line(x,y,x-dx*.13,y+size*.1,.006,-.167,steel)
  }
  line(x,y+(clock ? 0 : size*.18),x+dx*(clock ? .112 : 0),y+size*.31,.008,-.166,accent)
}

export function consoleTrim(b,p,portrait) {
  const spec = layout(p,portrait)
  const {x,y,w,h,cut} = spec
  const {name,thread,trim} = p, {line,plate} = b
  const ratio = portrait ? 1.73 : .54
  const width = Math.min(w+.077,portrait ? .52 : .398)
  // 中央控制桥两侧的亮面斜切边和隧道，随车型改变开口与纵向比例。
  if (name!=='cross') {
    const edge = [ink,trim,0x272e34,ink,0x11151d,ink,0x272e34,trim,ink]
    b.grid(8,4,(i,j) => {
      const t = [1,.98,.94,.89,0,-.89,-.94,-.98,-1][i]
      const d = [.193,.187,.172,.147,.107][j]
      const Y = [Math.min(-.625,y+h*.33),-.79,-.99,-1.21,-2.14][j]
      return b.point(x+.5*width*t*[1,.99,.89,.69,.63][j],Y,-d,edge[i],1-.16*j)
    })
  }
  display(b,p,spec)
  if (name==='gt') dial(b,x,-.536,.144,ratio,thread,true)
  if (name==='rs'||name==='hatch') {
    for (const s of [-1,1]) dial(b,x+s*w*.362,y,.081,ratio,thread)
  }
  if (name==='ev'||name==='cross') return
  const base = name==='m4' ? -.863 : name==='gt' ? -.985 : y-h*.5-.073
  if (name==='em'||name==='hatch'||name==='rs'||name==='m4') {
    for (let i=-1;i<=1;i++) dial(b,x+i*w*.311,base,.084,ratio,i<0 ? 0x60d4ff : i ? 0xff6655 : thread)
  } else {
    for (let i=-3;i<=3;i++) {
      const X = x+i*w*.111
      plate(X,base,w*.093,.05,cut,[[1,-.162,0x687480],[.85,-.16,i ? ink : 0xbe3428],[0,-.16,0x1d2328]])
      line(X-w*.02,base,X+w*.02,base,.009,-.159,i ? steel : 0xff5639)
    }
  }
}
