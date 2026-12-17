import {ink, steel} from './cockpitTrim.js'

// GT3 左舵眼点。以半屏为单位定风挡开口，避免窄屏下再把两根立柱压回路面。
// 柱顶各条滚边落在顶棚侧梁的第一段下沿 (.1,.1,-.124) → (.148,.108,-.078)。
function gtPillar(side,t,band) {
  const driver = side<0
  const width = driver ? .056 : .046
  const foot = (driver ? 1.065 : 1.162)+width*band
  const head = (driver ? .887 : .978)+width*.88*band
  const q = (.124*head-.1)/(.048+.046*head)
  const roof = .124-.046*q
  const d = (driver ? .193 : .2)*(1-t)+roof*t
  const x = foot*(1-t)+head*t+.03*t*(1-t)
  const y = -.675*(1-t)+(.1+.008*q)/roof*t
  return [side*x*d,y*d,-d]
}

// 从前风挡延伸到后窗的内衬。侧窗、后窗中心的 y=0 视线保持通透。
export function cabinSides({grid},p) {
  const {name,pad,thread,top,trim} = p
  const high = name==='hatch'||name==='cross'
  const raked = ['svj','rev','ev'].includes(name)
  const pillar = raked ? .162 : high ? .125 : .143
  const lining = name==='cross'||name==='rs' ? pad : top
  for (const s of [-1,1]) {
    const colors = [ink,0x1a2229,0x656f79,top,lining,lining,0x191e24,ink,0x1c2129]
    grid(8,9,(i,j) => {
      const t = j/9, d = .22-.098*t
      const band = [0,.058,.095,.16,.42,.7,.88,.95,1][i]
      const light = (1-.57*t)*(i===4 ? 1.32 : .85)
      if (name==='gt') return [...gtPillar(s,t,band),colors[i],light]
      const edge = .966-.259*t-.035*t*t+(high ? .016 : raked ? -.021 : 0)*Math.sin(t*Math.PI)
      const x = edge+pillar*band
      return [s*x*d,(-.675+1.83*t)*d,-d,colors[i],light]
    })
    // 三角窗底座及小高音扬声器。
    grid(2,2,(i,j) => {
      // GT3 前接柱脚外缘，后接门板上沿，沿车窗转头时仍连续。
      const pos = name!=='gt'
        ? [s*[.192,.203,.215][i],[-.135,-.115,-.086][j]-.024*Math.abs(i-1),[-.185,-.176,-.13][i]]
        : i===0 ? gtPillar(s,j/9,1)
        : i===1 ? [s*.195,[-.135,-.103,-.078][j],-.155]
        : [s*[.201,.21,.219][j],[-.11,-.097,-.078][j],-.136]
      return [...pos,[ink,top,0x14181c][j],i===1 ? .95 : .32]
    })
    grid(12,2,(i,j) => {
      const a = i*Math.PI/6, r = [.015,.013,0][j]
      return [s*.184,-.105+r*Math.cos(a),-.154+r*Math.sin(a),[trim,ink,top][j]]
    })
    const door = [ink,top,0x222930,trim,steel,ink,thread,pad,pad,ink,top,ink]
    grid(4,door.length-1,(i,j) => {
      const x = [.23,.21,.204,.21,.215][i]+(j===0 ? .009 : j===7 ? -.009 : 0)
      const y = [-.085,-.089,-.096,-.102,-.104,-.11,-.112,-.117,-.163,-.166,-.174,-.327][j]
      return [s*x,y+[0,.007,.008,0,-.016][i],[-.211,-.136,.022,.12,.24][i],door[j],
        [.39,.87,.62,.46,.25][i]*(j===8 ? .35 : 1)]
    })
    // 车门拉手的凹槽、拉丝面和扶手。
    grid(4,7,(i,j) => {
      const x = [.202,.195,.19,.188,.192,.197,.198,.189][j]
      const y = [-.113,-.117,-.12,-.124,-.13,-.134,-.14,-.158][j]
      return [s*(x+.01*Math.abs(i-2)),y-.006*i,-.134+.027*i,
        [ink,ink,steel,trim,ink,pad,pad,top][j],[.18,.84,1,.52,.16][i]]
    })
    grid(3,1,(i,j) => [s*.197,j ? .14 : -.121,.064+i*.012,[ink,top,0x191f25,ink][i]])
    grid(3,1,(i,j) => [s*(.205-i*.011),j ? .14 : -.129,.236-(j ? .069 : 0),[ink,top,0x1a242f,ink][i]])
    grid(4,3,(i,j) => {
      // 收住靠近风挡的顶棚角，避免从柱头内侧垂下一块三角黑边。
      if (name==='gt' && !i && !j) return [...gtPillar(s,1,0),ink]
      const x = [.1,.148,.198,.198,.196][i], z = [-.124,-.078,.025,.108,.17][i]
      return [s*(x-[0,0,.009,.023][j]),[.132,.14,.153,.14,.125][i]-[.032,.021,.012,0][j],
        z,[ink,lining,0x191f27,ink][j]]
    })
  }
  grid(4,4,(i,j) => [(i-2)*.5*[.1,.148,.198,.198,.196][j],
    [.132,.14,.153,.14,.125][j],[-.124,-.078,.025,.108,.17][j],
    [ink,0x27323e,0x171e27,0x1b232f,ink][j]])
  grid(1,1,(i,j) => [i ? .23 : -.23,-.3,j ? .246 : -.132,ink])
  grid(1,2,(i,j) => [i ? .21 : -.21,[-.102,-.116,-.34][j],.236,[top,0x212a34,ink][j]])

  // 副驾坐垫与侧翼。座椅靠背止于侧窗下方，避免环视时挡住玻璃。
  const bolster = high ? .014 : .029
  const section = [-1,-.94,-.78,-.69,-.66,-.59,-.51,0,.51,.59,.66,.69,.78,.94,1]
  const skin = [ink,top,pad,thread,pad,ink,pad,pad,pad,ink,pad,thread,pad,top,ink]
  function cushion(i,j) {
    const x = section[i], side = Math.abs(x)>.6
    const lift = side ? bolster*(1-Math.abs(Math.abs(x)-.78)*4) : 0
    const y = [-.283,-.194,-.178,-.171,-.18,-.199,-.177,-.095,-.059,-.066][j]
    const z = [-.123,-.124,-.121,-.109,-.051,.018,.023,.034,.046,.069][j]
    return [.128+x*.067,y+(j<6 ? lift : 0),z-(j>=6 ? lift : 0),skin[i],
      [.13,.34,.96,.76,.55,.21,.33,.79,.88,.26][j]*(side ? .9 : .66)]
  }
  grid(section.length-1,9,cushion)
  // 封闭座椅两侧及靠背后壳，俯视时不露出地板和后门。
  for (const edge of [0,section.length-1]) {
    grid(9,3,(i,j) => {
      const [x,y,z] = cushion(edge,i)
      const step = Math.max(0,9-i)
      const rear = cushion(edge,9)
      const depth = i<6 ? z : z+(rear[2]+.019*step-z)*j/3
      const base = i<6 ? -.297 : rear[1]-.077*step
      const bulge = i<9 ? [0,.002,.003,0][j] : 0
      return [x+(edge ? 1 : -1)*bulge,y+(base-y)*j/3,depth,[ink,top,pad,ink][j],.29]
    })
  }
  grid(section.length-1,3,(i,j) => {
    const [x,y,z] = cushion(i,9)
    return [x,y-.077*j,z+.019*j,[top,pad,ink,ink][j],.37]
  })
  for (let i=0;i<6;i++) {
    grid(1,2,(u,v) => {
      const z = -.098+i*.013+v*.002
      const y = z<-.051 ? -.171-(z+.109)*.009/.058 : -.18-(z+.051)*.019/.069
      return [.094+u*.068,y+.001,z,[pad,ink,pad][v],.46]
    })
  }
}
