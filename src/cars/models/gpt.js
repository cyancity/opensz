import { coachwork } from './vehicleKit.js'

const sides = [-1, 1]

function buildEvija(T, studio) {
  const car = coachwork(T, {
    name:'Lotus Evija',color:0xffcd12, floor:.096, radius:.347, axles:[-1.344,1.256],
    wheel:{width:.265,ratio:.767,color:0x242830,count:5,split:.18,breadth:.096,brake:0xffce17},
    rearWheel:{radius:.364,width:.325,ratio:.762},darkRoof:true,solidRear:true,tunnels:[-.918,studio?-.207:-.474],bow:.104,
    body:[[-2.195,.943,.756,.778],[-1.94,.981,.789,.811],[-1.394,1,.837,.864],[-.918,.971,.823,.829],
      [-.474,.927,.808,.8],[.085,.901,.74,.758],[.795,.946,.747,.779],[1.286,.981,.674,.785],
      [1.76,.954,.534,.691],[2.014,.933,.418,.526],[2.199,.862,.336,.352]],
    cabin:[[-2.031,.508,.769,.411,.776],[-1.335,.631,.849,.526,.913],[-.806,.683,.844,.579,1.016],
      [-.407,.731,.819,.623,1.067],[.061,.733,.766,.635,1.08],[.383,.717,.756,.627,1.038],
      [.757,.711,.746,.647,.906],[1.132,.675,.717,.662,.726]],roof:[3,5],posts:[-.455]
  }, studio)
  const {root,paint,carbon,black,light,red,skin,face,line,panel,side,hood,blade,band} = car
  splitter(car,.934,.074,.065)
  band(1,black,[[-.854,.112,.32],[-.723,.112,.308],[-.394,.112,.292],[0,.112,.276],[.394,.112,.292],[.723,.112,.308],[.854,.112,.32]],.022)
  for(const s of sides) {
    // 从管口上沿沿圆角矩形一圈，经后轮内侧喉部接入车门后方侧孔。
    const ring = [[.315,.611],[.414,.692],[.737,.698],[.825,.657],[.878,.533],[.885,.331],[.821,.256],[.692,.257],
      [.413,.292],[.344,.348],[.294,.458],[.293,.544],[.315,.611]]
    const rim = ring.map(([x,y])=>face(-1,s*x,y,.013))
    const throat = (z,x,w,h) => ring.map(([u,v])=>[s*(x+(u-.59)*w),.502+(v-.487)*h,z])
    const inlet = [[-.918,.664],[-.783,.672],[-.612,.664],[-.474,.651],[-.474,.54],[-.474,.39],[-.474,.261],[-.634,.261],
      [-.855,.261],[-.918,.261],[-.918,.42],[-.918,.58],[-.918,.664]].map(([z,y])=>side(s,z,y,-.01))
    const duct=[rim,throat(-1.86,.495,.576,.811),throat(-1.43,.418,.484,.704),throat(-1.02,.54,.51,.803)]
    skin(black,studio?duct:[...duct,inlet],root,'Venturi tunnel')
    if(studio){
      const opening=car.tunnelRim[s]
      // Both side lips open into a common transverse passage. The two
      // longitudinal ducts terminate at its rear wall with no end cap.
      const inner=opening.map(([,y,z])=>[s*.57,.46+(y-.46)*.82,z+.026])
      skin(carbon,[opening,opening.map(([x,y,z])=>[x-s*.11,.46+(y-.46)*.88,z+.015]),inner],root,'Venturi inlet')
      const count=(inner.length-1)/2
      for(const row of [inner.slice(0,count),inner.slice(count,-1)]){
        skin(carbon,[row,row.map(([,y,z])=>[0,y,z])],root,'Cross duct')
      }
      skin(carbon,[duct.at(-1),throat(-.932,.516,.73,.767)],root,'Diffuser throat')
    }
    const surround = [[0,.756],[.434,.744],[.726,.778],[.858,.752],[.929,.678],[.943,.338],[.894,.096],[.66,.096],
      [0,.096],[0,.277],[0,.456],[0,.602],[0,.756]].map(([x,y])=>face(-1,s*x,y,0))
    skin(paint,[surround,rim])
    line(red,.014,ring.map(([x,y])=>face(-1,s*x,y,.028)))
    for (const x of [.194,.451,.698]) blade(black,s*x,s*(x+.014),[[-2.182,.063],[-2.195,.203],[-1.929,.148],[-1.85,.073]])
    // 低矮摄像头翼，不装传统外后视镜。
    line(black,.017,[[s*.813,.766,.862],[s*.858,.849,.875],[s*.895,.85,.873]])
    blade(carbon,s*.836,s*.91,[[.814,.856],[.912,.865],[.925,.837],[.813,.831]])
    if(!studio){
      const lens = [[.505,2.095],[.741,2.029],[.847,1.709],[.773,1.736],[.665,1.884],[.597,2.044]]
      panel(black,lens.map(([x,z])=>hood(s*x,z,.022)))
      line(light,.014,[[.535,2.078],[.729,2.011],[.817,1.75]].map(([x,z])=>hood(s*x,z,.052)))
      for (const z of [1.839,1.923]) line(light,.011,[hood(s*.709,z,.057),hood(s*.766,z-.019,.057)])
    }
    if(!studio)panel(black,[[.314,1.359],[.605,1.15],[.507,1.49],[.446,1.607]].map(([x,z])=>hood(s*x,z,.022)))
    line(carbon,.023,[face(1,s*.293,.102,.043),face(1,s*.404,.297,.044)])

  }
  band(-1,black,[[-.284,.365,.62],[0,.382,.62],[.284,.365,.62]],.017)
  if(studio)band(-1,carbon,[[-.199,.092,.349],[0,.066,.39],[.199,.092,.349]],.023)
  line(red,.011,[face(-1,0,.084,.03),face(-1,0,.24,.03)])
  return root
}

function buildM4(T, studio) {
  const car = coachwork(T, {
    name:'BMW M4 F82',color:0x2a9fd8,metalness:.4,floor:.128,radius:.334,axles:[-1.45,1.362],
    wheel:{width:.265,ratio:.721,color:0x494c54,brake:0x235ba4,count:5,split:.134,breadth:.079},
    rearWheel:{radius:.34,width:.285,ratio:.747},mirror:[.616,.965],darkRoof:true,roof:[3,5],posts:[-.487],bow:.111,
    body:[[-2.302,.812,.972,.925],[-2.112,.891,.998,.964],[-1.45,.935,.973,.965],[-.835,.907,.954,.949],
      [0,.881,.925,.929],[.834,.891,.936,.928],[1.362,.925,.884,.913],[1.908,.896,.788,.811],[2.169,.858,.726,.753],[2.315,.818,.68,.697]],
    cabin:[[-1.803,.697,.973,.583,.988],[-1.384,.752,.997,.601,1.128],[-1.11,.777,.981,.646,1.235],
      [-.78,.787,.956,.675,1.311],[-.337,.797,.934,.68,1.341],[.177,.795,.914,.674,1.302],
      [.561,.787,.906,.691,1.102],[.929,.741,.901,.729,.928]]
  }, studio)
  const {root,black,carbon,silver,paint,light,red,band,face,fascia,hood,side,skin,line,blade,lamp} = car
  skin(paint,[[.824,.231,.002],[.974,.265,.012],[1.189,.261,.023],[1.458,.24,.026],[1.726,.214,.014],[1.913,.184,.003]].map(([z,w,h])=>
    [-1,-.72,0,.72,1].map(t=>hood(w*t,z,Math.abs(t)===1?.003:h))))
  band(1,black,[[-.433,.193,.211],[-.357,.193,.331],[0,.192,.335],[.357,.193,.331],[.433,.193,.211]],.017)
  band(-1,carbon,[[-.606,.112,.133],[-.441,.112,.273],[0,.112,.286],[.441,.112,.273],[.606,.112,.133]],.015)
  blade(black,-.038,.038,[[-1.017,1.31],[-.955,1.372],[-.793,1.297]])
  for(const s of sides) {
    if(studio) {
      skin(paint,[1,.91,.8,.65,.4,0].map(t=>[[-2.302,.97],[-2.287,1.011],[-2.227,1.008],[-2.106,.982]].map(([z,y])=>[s*t*.799,y-.031*t*t,z+.071*t*t])))
    }
    const kidney = [[.025,.618],[.068,.657],[.305,.654],[.394,.624],[.37,.523],[.318,.481],[.071,.478],[.028,.506]]
    fascia(1,black,kidney.map(([x,y])=>[s*x,y]),.022)
    line(carbon,.009,[...kidney,kidney[0]].map(([x,y])=>face(1,s*x,y,.033)))
    for(let i=0;i<7;i++) {
      const x = s*(.071+i*.042)
      line(carbon,.006,[face(1,x,.494,.035),face(1,x,.64,.035)])
    }
    band(1,black,[[.384,.551,.622],[.56,.514,.662],[.744,.536,.697],[.825,.604,.694]].map(([x,a,b])=>[s*x,a,b]),.024)
    for(const x of [.523,.69]) {
      const y = x>.6 ? .611:.587
      lamp(1,s*x,y,.058,.058,carbon,.031,0,10)
      line(light,.007,[[-.063,.039],[-.057,-.026],[-.033,-.052],[.032,-.052],[.055,-.027],[.063,.039]].map(([a,b])=>face(1,s*(x+a),y+b,.041)))
    }
    line(light,.009,[face(1,s*.416,.623,.043),face(1,s*.791,.688,.043)])
    fascia(1,black,[[s*.463,.282],[s*.75,.362],[s*.733,.206],[s*.555,.195]],.021)
    const vent=[[.632,.765,.771],[.707,.743,.784],[.861,.741,.786],[.921,.754,.779],[.942,.774,.777]]
    skin(black,vent.map(([z,l,h])=>[side(s,z,l,.005),side(s,z,h,.006)]))
    line(silver,.004,vent.map(([z,l,h])=>side(s,z,h,.009)))
    line(carbon,.006,[side(s,.694,.764,.01),side(s,.921,.766,.009)])
    line(paint,.022,[side(s,-.477,.845),side(s,-.266,.84)])
    line(paint,.017,[[s*.989,1.062,.554],[s*.893,1.096,.586],[s*.815,1.079,.592]])
    band(-1,black,[[.325,.777,.811],[.482,.679,.815],[.701,.677,.888],[.815,.716,.87]].map(([x,a,b])=>[s*x,a,b]),.021)
    for(const y of [.71,.753]) line(red,.015,[[.405,y+.06],[.465,y],[.724,y+.003],[.787,y+.046],[.792,y+.084]].map(([x,h])=>face(-1,s*x,h,.043)))
    for (const x of [.259,.371]) exhaust(car,s*x,.183,.049,10)
  }
  for(const dir of sides) {
    const y = dir>0?.692:.899
    lamp(dir,0,y,.048,.044,silver,.024,0,12);lamp(dir,0,y,.04,.037,black,.03,0,12)
    for(const s of sides) fascia(dir,paint,[[0,y],[s*.028,y],[s*.021,y+s*.022],[0,y+s*.029]],.039)
  }
  return root
}

// 911 的大灯不是保险杠贴片。用倾斜椭圆截面从翼子板放样到镜圈和灯碗。
function frogEye(car, s, classic) {
  const { paint, black, light, silver, carbon } = car
  // 灯罩从后向前收口，灯芯面绕圆周铺开，两者在同侧的绕序相反。
  const {skin} = car.facing?.(s>0) ?? car
  const {panel} = car.facing?.(s<0) ?? car
  const [x, y, z, r, rake] = classic ? [.618,.625,2.006,.126,.48] : [.694,.636,2.06,.138,.81]
  function ring(scale, depth, drop = 0, u = 0, v = 0, n = car.bonnet ? 48 : 12) {
    return Array.from({length: n + 1}, (_,i) => {
      const a = i * 2 * Math.PI / n
      const dx = r * (u + scale * Math.cos(a)), dy = r * (v + scale * Math.sin(a))
      return [s * (x + dx), y + dy * .97 + drop, z + depth - dy * rake - .18 * dx]
    })
  }
  const surround = ring(1.09,0), bezel = ring(1,.014)
  skin(paint,[ring(1.14,-.42,-.026),ring(1.13,-.21,-.009),surround])
  skin(classic ? paint : black,[surround,bezel])
  skin(silver,[bezel,ring(.935,.017)])
  panel(classic ? silver : black,ring(.94,.018).slice(1))
  if (classic) {
    skin(light,[ring(.886,.021),ring(.792,.025)])
    panel(light,ring(.58,.03).slice(1))
    for (let j = -2; j <= 2; j++) {
      const dx = .025 * j
      skin(silver,[-.062,.062].map(h => [dx-.002,dx+.002].map(t => [s*(x+t),y+h,z+.036-h*rake/.97-.18*t])))
    }
  } else {
    skin(carbon,[ring(.49,.023),ring(.322,.036)])
    for (const u of sides) for (const v of sides) panel(light,ring(.14,.034,0,u*.49,v*.475,6).slice(1))
  }
}

function exhaust(car, x, y, r, polygon = 32) {
  const { lamp, silver, black, carbon } = car
  lamp(-1,x,y,r*1.16,r*1.16,carbon,.04,0,polygon)
  lamp(-1,x,y,r,r,silver,.055,0,polygon)
  lamp(-1,x,y,r*.81,r*.81,black,.063,0,polygon)
}

// Arrow 短炮直通尾段：碳纤维底座上钛合金短筒向后伸出，碳纤维尾盖包口，尾口有真实内孔，上方是 AR 箭标。
function shortPipe(car, x, y, r, titanium, n = 40) {
  const { black, carbon, silver, face, lamp, line, panel, skin } = car
  const ring = (rr, depth, out = 0) => Array.from({length: n + 1}, (_, i) => {
    const a = i * 2 * Math.PI / n
    const p = face(-1, x + rr * Math.cos(a), y + rr * Math.sin(a), depth)
    return [p[0], p[1], p[2] - out]
  })
  lamp(-1, x, y, r * 1.18, r * 1.18, carbon, .036, 0, n)
  // 钛筒壁从保险杠内伸出；尾口外张的碳盖，内孔向后收进黑洞。
  skin(titanium, [ring(r * .96, -.018),ring(r * .96, .033), ring(r, .016, .033)])
  skin(carbon, [ring(r, .016, .033), ring(r * 1.09, .039, .033)])
  const bore = ring(r * .7, .029, .033), deep = bore.slice(0, n).map(p => [p[0], p[1], p[2] + .03])
  skin(black, [deep, bore.slice(0, n)])
  panel(black, deep)
  skin(carbon,[ring(r*1.09,.039,.033),bore])
}

function splitter(car, width, height, extension) {
  const { skin, black, carbon, face } = car
  if(car.bumperHalfWidth){
    // Roll both tips rearward into the bumper returns, then close the underside.
    const w=Math.min(width,car.bumperHalfWidth+.016)
    const strip=Array.from({length:57},(_,i)=>{
      const t=i/28-1, a=Math.abs(t)**8, x=w*t, push=extension-.09*a
      return [[x*.916,.03,-.19],[x,.032,push-.008],[x,.024,push],
        [x,.006,push],[x*.991,0,push-.006],[x*.912,.002,-.19],[x*.916,.03,-.19]]
        .map(([u,h,d])=>face(1,u,height+h+.008*a,d))
    })
    skin(carbon,strip,car.root,'Front lip')
    for(const edge of [strip[0],strip.at(-1)])car.panel(carbon,edge.slice(0,-1))
    return
  }
  const cuts = [-1,-.91,-.7,-.38,0,.38,.7,.91,1]
  skin(carbon, cuts.map(t => [face(1,width*t,height,extension),face(1,width*t,height+.036,extension-.008)]))
  skin(black, cuts.map(t => [face(1,width*t,height+.036,extension-.008),face(1,width*t,height+.036,-.29)]))
}

function buildGT3(T, studio) {
  const car = coachwork(T, {
    // 真实 4573/1852/1279：车高压到 1.279，前轮 255/35R20、后轮 315/30R21 异径。
    name: 'Porsche 911 GT3 992.1', outward: true, color: 0xc9c8c2, metalness:.07, floor: .106, radius: .343, axles: [-1.27,1.187],
    rearWheel: { radius: .361, width: .315, ratio: .74 },
    mirror: [.545,.986], posts: [-.53], roof: [3,5], bow: .185,
    wheel: { width: .255, ratio: .73, color: 0x343339, brake: 0xdf1924, count: 10, breadth: .081, lock: true },
    body: [[-2.276,.848,.821,.829],[-2.064,.926,.912,.906],[-1.63,.919,.967,.961],[-1.27,.926,.93,.948],
      [-.73,.883,.845,.854],[0,.868,.808,.816],[.79,.896,.79,.817],[1.187,.911,.727,.807],
      [1.666,.909,.627,.761],[1.916,.912,.549,.688],[2.14,.856,.459,.544],[2.264,.802,.422,.454]],
    cabin: [[-1.863,.692,.922,.564,.954],[-1.391,.743,.935,.608,1.054],[-1.034,.762,.9,.64,1.166],
      [-.65,.78,.85,.663,1.205],[-.281,.785,.823,.678,1.237],[.071,.78,.81,.675,1.202],
      [.462,.769,.805,.679,1.044],[.832,.742,.801,.705,.809]]
  }, studio)
  const { root, paint, black, red, carbon, light, face, band, line, blade, side, hood, skin } = car
  splitter(car,.913,.08,.074)
  band(1,black,[[-.814,.113,.144],[-.74,.113,.392],[-.558,.113,.373],[-.491,.113,.327],[0,.113,.329],
    [.491,.113,.327],[.558,.113,.373],[.74,.113,.392],[.814,.113,.144]],.026)
  band(-1,black,[-.826,-.58,0,.58,.826].map(x=>[x,.632,.764]),.017)
  band(-1,red,[-.825,-.605,-.3,0,.3,.605,.825].map(x=>[x,.705,.736]),.029)
  band(-1,carbon,[[-.835,.128,.351],[-.61,.106,.283],[0,.106,.354],[.61,.106,.283],[.835,.128,.351]],.022)
  // 定稿选普通版平盖，后窗下保留发动机格栅。
  for (let i=-10; i<=10; i+=studio?1:2) {
    const x = i*.036
    line(black,.007,Array.from({length:studio?12:4},(_,k)=>hood(x,-1.83-.22*k/(studio?11:3),.013)))
  }
  line(red,.012,[hood(-.09,-1.904,.04),hood(.09,-1.904,.04)])
  for (const s of sides) {
    frogEye(car,s,false)
    line(light,.011,[face(1,s*.537,.365,.037),face(1,s*.71,.383,.034)])
    line(carbon,.019,[face(1,s*.588,.115,.036),face(1,s*.535,.312,.041),face(1,s*.405,.33,.04)])
    line(carbon,.004,[[.408,2.208],[.496,1.92],[.588,1.667],[.653,1.19],[.708,.863]].map(([x,z])=>hood(s*x,z,.013)))
    line(paint,.018,[side(s,-.472,.693),side(s,-.291,.701)])
    if(!studio) line(carbon,.005,[side(s,-.531,.776,-.009),side(s,-.56,.651),side(s,-.433,.34),side(s,-.294,.237,-.012)])
    line(red,.014,[face(-1,s*.596,.361,.027),face(-1,s*.776,.361,.026)])
    // 意大利 Arrow 短炮：钛合金短筒消音器 + 碳纤维尾盖。
    shortPipe(car,s*.075,.216,.059,new T.MeshPhysicalMaterial({color:0xa8adae,metalness:.82,roughness:.38,side:T.DoubleSide}),studio?40:10)
    // 上挂式支架的弯钩与单层翼面分离；翼端明显低于车顶。
    const wingShape=profile=>profile.map(([z,y])=>[z+(studio?.215:0),y+(studio&&y>1?.032:0)])
    const bracket=profile=>blade(carbon,s*.456,s*.495,wingShape(profile))
    bracket([[-2.026,.829],[-1.912,.835],[-1.733,1.095],[-1.833,1.121]])
    bracket([[-1.733,1.095],[-1.83,1.144],[-1.974,1.16],[-2.031,1.129],[-1.988,1.095],[-1.866,1.109]])
    blade(paint,s*.835,s*.85,wingShape([[-2.192,1.165],[-1.929,1.149],[-1.901,1.112],[-2.076,1.061],[-2.171,1.093]]))
    for(const x of [.18,.333,.477]) blade(black,s*x,s*(x+.015),[[-2.239,.095],[-2.234,.222],[-1.974,.161],[-1.953,.082]])
  }
  blade(carbon,-.845,.845,[[-2.174,1.153],[-2.013,1.131],[-1.892,1.098],[-1.98,1.082],[-2.174,1.124]].map(([z,y])=>[z+(studio?.215:0),y+(studio&&y>1?.032:0)]))
  return root
}

function build964(T, studio) {
  // 真实 4275/1652/1270：矮且窄；Cup 17 寸前 205/50、后 255/40。
  const car = coachwork(T, {
    name: 'Porsche 964 Carrera RS', color: 0xbfc5ca, metalness: .76, floor: .144, radius: .318, axles: [-1.194,1.078],
    rearWheel: { radius: .318, width: .255, ratio: .679 },
    mirror: [.477,.898], posts: [-.486,.31], roof: [3,5], bow: .202,
    wheel: { width: .205, ratio: .679, color: 0xc3c9d1, brake: 0x252933, count: 5, breadth: .258, lip: true },
    body: [[-2.116,.702,.741,.784],[-1.949,.795,.824,.833],[-1.608,.826,.898,.905],[-1.194,.826,.875,.901],
      [-.719,.787,.841,.833],[0,.757,.807,.794],[.677,.779,.793,.812],[1.078,.821,.721,.795],
      [1.534,.81,.624,.754],[1.79,.787,.539,.718],[2,.756,.484,.579],[2.126,.71,.456,.476]],
    cabin: [[-1.73,.639,.856,.516,.902],[-1.369,.684,.89,.539,1.063],[-.991,.704,.856,.58,1.146],
      [-.606,.718,.826,.608,1.202],[-.222,.723,.812,.627,1.228],[.146,.722,.801,.627,1.19],
      [.409,.709,.795,.628,1.077],[.68,.687,.79,.66,.802]]
  }, studio)
  const { root, paint, black, red, silver, face, band, line, blade, side, hood, skin } = car
  const amber = new T.MeshPhysicalMaterial({color:0xe8790a,emissive:0xff6205,emissiveIntensity:.7,side:T.DoubleSide})
  const span = [-.703,-.56,-.373,0,.373,.56,.703]
  for (const dir of sides) band(dir,black,span.map(x=>[x,.424,.441]),.021)
  for (const y of [.193,.243]) band(1,black,span.map(x=>[x*.744,y,y+.027]),.019)
  band(-1,red,span.map(x=>[x,.518,.619]),.018)
  band(-1,black,span.map(x=>[x,.629,.642]),.02)
  for (const s of sides) {
    frogEye(car,s,true)
    band(1,silver,[[s*.377,.316,.39],[s*.568,.31,.391]],.02)
    band(1,amber,[[s*.568,.31,.391],[s*.706,.328,.398]],.022)
    band(-1,amber,[[s*.602,.543,.602],[s*.7,.548,.605]],.03)
    line(black,.005,[[.442,2.078],[.477,1.79],[.52,1.534],[.564,1.078],[.639,.69]].map(([x,z])=>hood(s*x,z,.012)))
    line(black,.014,[side(s,-.442,.698),side(s,-.288,.698)])
    line(black,.008,[side(s,-.732,.269,-.006),side(s,-.05,.269,-.009),side(s,.688,.269,-.005)])

  }
  for (let i=0;i<6;i++) {
    const z = -1.766 - .042*i
    line(black,.006,Array.from({length:studio?25:5},(_,k)=>hood((k-(studio?12:2))*(studio?.038:.228),z,.01)))
  }
  // Carrera RS 3.6 是电动升降扰流板：收起时与发动机盖齐平的一块低平翘板，不是固定鸭尾。
  skin(paint,[[-.6,-.38,0,.38,.6].map(x=>hood(x,-2.062,.014)),[-.6,-.38,0,.38,.6].map(x=>hood(x,-2.1,.034))])

  exhaust(car,-.508,.201,.052)
  return root
}

// Emira 的泪滴大灯斜插在翼子板与保险杠交界，随前脸曲面定位。
function emiraLamp(car,s) {
  const {hood,skin,line,light,black,silver} = car
  const rows = [[2.104,.516,.612],[1.997,.542,.719],[1.858,.606,.792],[1.71,.717,.796],[1.671,.761,.776]]
  skin(black,rows.map(([z,l,r])=>[hood(s*l,z,.022),hood(s*(l+r)/2,z,.028),hood(s*r,z,.024)]))
  line(light,.014,rows.slice(0,4).map(([z,,r])=>hood(s*(r-.012),z,.038)))
  for(const [z,l,r] of [rows[1],rows[3]]) line(light,.012,[hood(s*l,z,.039),hood(s*r,z,.043)])
  line(silver,.018,[hood(s*.668,1.853,.041),hood(s*.719,1.854,.045)])
}

function buildEmira(T, studio) {
  // 真实 4412/1895/1225、轴距 2575：黑顶、门后大进气。
  const car = coachwork(T, {
    name: 'Lotus Emira V6', color: 0x1d2f7e, floor: .128, radius: .322, axles: [-1.28,1.295],
    rearWheel: { radius: .341, width: .295, ratio: .745 },
    darkRoof: true, mirror: [.5,.995], posts: [-.46], roof: [3,5], bow: .17,
    wheel: { width: .245, ratio: .733, color: 0x1b1d21, brake: 0xffd400, count: 10, breadth: .072 },
    body: [[-2.2,.91,.798,.784],[-2.05,.945,.835,.821],[-1.62,.948,.82,.858],[-1.28,.948,.779,.874],
      [-.72,.942,.744,.808],[0,.93,.726,.788],[.72,.936,.704,.782],[1.295,.949,.669,.765],
      [1.66,.932,.584,.698],[1.95,.895,.497,.587],[2.14,.842,.422,.475],[2.212,.79,.384,.406]],
    cabin: [[-1.98,.656,.842,.52,.914],[-1.58,.71,.877,.545,1.037],[-1.18,.735,.837,.586,1.119],
      [-.75,.745,.798,.613,1.158],[-.33,.749,.782,.62,1.183],[.1,.745,.773,.616,1.147],
      [.43,.728,.759,.611,1.022],[.76,.701,.738,.644,.834]]
  }, studio)
  const { root, paint, black, carbon, light, red, silver, face, fascia, band, line, blade, panel, side, hood, skin } = car
  splitter(car,.88,.088,.062)
  // 前脸三段式进气：中央梯形主格栅、两侧蜂窝导流口、下方分流叶片。
  band(1,black,[[-.52,.158,.176],[-.42,.158,.335],[0,.158,.338],[.42,.158,.335],[.52,.158,.176]],.026)
  for (const y of [.204,.246,.288]) band(1,carbon,[-.42,-.21,0,.21,.42].map(x => [x,y,y+.01]),.033)
  for (const s of sides) {
    fascia(1,black,[[s*.58,.142],[s*.622,.318],[s*.762,.355],[s*.862,.27],[s*.852,.132]],.024)
    fascia(1,carbon,[[s*.62,.152],[s*.652,.298],[s*.75,.328],[s*.842,.252],[s*.834,.142]],.032)
    blade(black,s*.6,s*.615,[[2.216,.12],[2.2,.26],[1.98,.2],[1.96,.112]])
    if(!studio)emiraLamp(car,s)
    line(carbon,.007,[[.19,2.12],[.24,1.85],[.3,1.58],[.35,1.25]].map(([x,z]) => hood(s*x,z,.012)))
    // 机盖出风口紧贴头灯内缘，横向散热鳍。
    panel(black,[hood(s*.16,1.72,.02),hood(s*.3,1.7,.02),hood(s*.32,1.5,.02),hood(s*.18,1.52,.02)])
    for (const z of [1.56,1.62,1.68]) line(carbon,.007,[hood(s*.17,z,.027),hood(s*.3,z-.01,.027)])
    if (!studio) {
    panel(black,[side(s,-.28,.69),side(s,-.4,.6),side(s,-.6,.35),side(s,-.52,.24),side(s,-.3,.3),side(s,-.12,.52)])
    line(carbon,.013,[side(s,-.27,.66,.02),side(s,-.39,.57,.02),side(s,-.56,.36,.02)])
    line(carbon,.013,[side(s,-.14,.5,.02),side(s,-.3,.33,.02),side(s,-.49,.25,.02)])
    }
    line(black,.015,[side(s,.63,.63),side(s,.81,.641)])
    // 尾部 C 形回旋镖尾灯与鸭尾、轮拱后散热口。
    line(red,.015,[[.381,.704],[.624,.686],[.778,.653],[.808,.611],[.771,.584],[.511,.59],[.465,.63]].map(([x,y]) => face(-1,s*x,y,.033)))
    panel(black,[[.5,.576],[.6,.558],[.71,.532],[.786,.55],[.782,.617],[.7,.588],[.598,.617]].map(([x,y]) => face(-1,s*x,y,.027)))
    if(!studio) blade(black,s*.858,s*.876,[[-2.168,.3],[-2.153,.51],[-1.94,.44],[-1.93,.26]])
    for (const z of [-1.98,-2.03]) line(black,.006,Array.from({length:12},(_,k)=>hood(s*(.27+.022*k),z-.02*k/11,.009)))
    exhaust(car,s*.486,.22,.062)
  }
  // 机盖散热格栅嵌在黑顶前缘，高位刹车灯与蜂巢网格后盖。
  for (const z of [-1.52,-1.59,-1.66]) line(black,.012,[hood(-.4,z,.02),hood(0,z-.014,.016),hood(.4,z,.02)])
  band(-1,red,[[-.3,.76,.768],[0,.758,.766],[.3,.76,.768]],.02)
  band(-1,black,[[-.78,.14,.158],[-.42,.14,.33],[0,.14,.352],[.42,.14,.33],[.78,.14,.158]],.024)
  for (const x of [-.5,-.25,0,.25,.5]) blade(black,x-.011,x+.011,[[-2.262,.1],[-2.246,.3],[-2.06,.24],[-2.05,.1]])
  blade(paint,-.799,.799,[[-2.224,.881],[-2.136,.859],[-1.969,.831],[-2.14,.806],[-2.209,.809]])
  return root
}

function buildAventadorSVJ(T, studio) {
  // 真实 4943/2098/1136、轴距 2700：清单里最宽最扁的一台；前 255/30R20、后 355/25R21。
  const car = coachwork(T, {
    name: 'Lamborghini Aventador SVJ', color: 0x4fc81e, metalness: .35, floor: .104, radius: .332, axles: [-1.38,1.32],
    rearWheel: { radius: .341, width: .355, ratio: .742 },
    darkRoof: true, mirror: [.42,1.045], posts: [-.42], roof: [3,5], bow: .15,
    wheel: { width: .255, ratio: .722, color: 0x141619, brake: 0xc8e020, count: 5, split: .124, breadth: .088 },
    body: [[-2.4,.958,.726,.702],[-2.2,1,.756,.738],[-1.74,1.037,.734,.776],[-1.38,1.049,.686,.802],
      [-.8,.994,.652,.748],[-.2,.976,.63,.724],[.5,.98,.592,.7],[1.32,1.013,.538,.674],
      [1.76,.964,.448,.6],[2.08,.922,.374,.488],[2.32,.858,.312,.382],[2.42,.885,.258,.333]],
    cabin: [[-2.16,.668,.742,.534,.822],[-1.7,.716,.772,.558,.952],[-1.26,.74,.72,.588,1.052],
      [-.78,.75,.672,.612,1.076],[-.33,.754,.658,.618,1.094],[.13,.75,.648,.612,1.054],
      [.48,.732,.634,.606,.884],[.84,.706,.62,.63,.72]]
  }, studio)
  const { root, paint, black, carbon, light, red, silver, face, fascia, band, line, blade, panel, side, hood, skin, lamp } = car
  splitter(car,.95,.072,.08)
  // ALA 前空力：双层前铲翼、上翻导流鳍与三叉进气口。
  if (!studio) blade(carbon,-.9,.9,[[2.442,.088],[2.32,.1],[2.31,.062],[2.442,.06]])
  for (const s of sides) {
    fascia(1,black,[[s*.36,.13],[s*.4,.29],[s*.62,.3],[s*.66,.13]],.026)
    fascia(1,black,[[s*.68,.122],[s*.74,.336],[s*.928,.3],[s*.95,.16],[s*.9,.114]],.028)
    fascia(1,carbon,[[s*.72,.13],[s*.772,.3],[s*.906,.272],[s*.924,.166],[s*.886,.126]],.036)
    for (const y of [.17,.21,.25]) fascia(1,carbon,[[s*.73,y],[s*.86,y+.028],[s*.86,y+.012],[s*.73,y-.016]],.042)
    if(studio) {
      band(1,carbon,[[.322,.084,.137],[.54,.084,.158],[.691,.083,.135],[.858,.077,.128],[.937,.078,.164]].map(([x,a,b])=>[x*s,a,b]),.046)
      skin(carbon,[[.892,.283],[.947,.162],[.925,.092]].map(([x,y])=>[face(1,s*x,y,.04),side(s,2.219,y,.004),side(s,2.133,.115,.003)]))
    } else blade(carbon,s*.9,s*.918,[[2.28,.1],[2.27,.32],[2.1,.26],[2.08,.1]])
    blade(carbon,s*.6,s*.614,[[2.3,.09],[2.29,.22],[2.12,.18],[2.11,.09]])
    // Y 形日行灯向下钩入保险杠，灯眉沿翼子板挑向轮拱。
    if(!studio){
      skin(black,[[2.205,.532,.672],[2.094,.548,.784],[1.863,.709,.828]].map(([z,l,r])=>[hood(s*l,z,.031),hood(s*r,z,.03)]))
      line(light,.015,[[.588,2.119],[.684,2.114],[.794,1.922]].map(([x,z])=>hood(s*x,z,.05)))
      line(light,.013,[hood(s*.684,2.114,.05),hood(s*.639,2.199,.046)])
    }
    line(carbon,.008,[[.24,2.24],[.3,1.94],[.37,1.62],[.42,1.3]].map(([x,z]) => hood(s*x,z,.012)))
    line(carbon,.007,[[.05,2.26],[.07,1.9],[.09,1.55]].map(([x,z]) => hood(s*x,z,.012)))
    if (!studio) {
    panel(black,[side(s,-.36,.72),side(s,-.52,.62),side(s,-.88,.3),side(s,-.7,.2),side(s,-.34,.32),side(s,-.16,.56)])
    blade(paint,s*.96,s*.985,[[-.56,.68],[-.72,.6],[-1.02,.32],[-.92,.3],[-.56,.5]])
    line(carbon,.012,[side(s,-.22,.54,.02),side(s,-.44,.3,.02),side(s,-.62,.19,.02)])
    }
    line(black,.015,[side(s,.58,.62),side(s,.76,.63)])
    // 尾部三连六角箭头灯带、蜂窝散热盖与高位双出排气。
    band(-1,black,[[.27,.528,.693],[.74,.525,.697],[.906,.557,.684]].map(([x,a,b])=>[s*x,a,b]),.026)
    for (const u of [0,1,2]) {
      const cx = .388 + .168*u
      const p = (dx,y)=>face(-1,s*(cx+dx),y,.043)
      line(red,.011,[p(-.042,.664),p(.01,.612),p(-.042,.554)])
      line(red,.011,[p(.01,.612),p(.106,.612)])
    }
    exhaust(car,s*.166,.599,.062)
    // 高耸的固定大尾翼：宽碳纤翼面、加厚端板、双立柱伸进引擎盖、中央背鳍。
    blade(black,s*.915,s*.95,[[-2.28,1.122],[-2.02,1.111],[-1.96,.995],[-2.18,.961],[-2.32,1.044]])
    blade(carbon,s*.38,s*.415,[[-2.04,1.076],[-1.99,.725],[-1.79,.744],[-1.935,1.063]])
    blade(carbon,s*.955,s*.975,[[-.98,.62],[-1.24,.56],[-1.16,.46],[-.86,.52]])

  }
  // 中央背鳍从座舱后方一路接进尾翼前缘。
  blade(carbon,-.026,.026,[[-1.366,.921],[-1.934,1.106],[-2.063,1.075],[-2.002,.738],[-1.86,.754]])
  blade(carbon,-.94,.94,[[-2.3,1.134],[-2.05,1.107],[-1.9,1.049],[-2.05,1.026],[-2.3,1.083]])
  // 引擎盖百叶与后扩散器、中央双出排气两侧鳍片。
  if(studio) for(let i=0;i<8;i++){
    const z=-1.015-i*.132,w=.508-.012*i
    skin(carbon,Array.from({length:29},(_,j)=>{
      const x=w*(j/14-1)
      return [[.024,-.012],[.019,.015],[-.072,.031],[-.076,-.008]].map(([dz,dy])=>{
        const p=car.canopyPoint(z+dz,x/car.belt(z+dz)[3]);p[1]+=dy;return p
      })
    }))
  } else for (const z of [-1.56,-1.64,-1.72]) line(black,.013,[hood(-.42,z,.02),hood(0,z-.015,.016),hood(.42,z,.02)])
  panel(carbon,[hood(-.2,-1.88,.02),hood(.2,-1.88,.02),hood(.24,-2.05,.018),hood(-.24,-2.05,.018)])
  band(-1,black,[[-.84,.12,.15],[-.5,.12,.34],[0,.12,.36],[.5,.12,.34],[.84,.12,.15]],.025)
  for (const x of [-.58,-.32,0,.32,.58]) blade(black,x-.012,x+.012,[[-2.33,.09],[-2.31,.3],[-2.08,.24],[-2.07,.09]])
  return root
}

function buildRevuelto(T, studio) {
  // 真实 4947/2033/1160、轴距 2779：前 265/35R20、后 345/30R21。
  const car = coachwork(T, {
    name: 'Lamborghini Revuelto', color: 0xe65512, metalness: .4, floor: .108, radius: .348, axles: [-1.42,1.359],
    rearWheel: { radius: .370, width: .345, ratio: .721 },
    darkRoof: true, mirror: [.46,1.032], posts: [-.5], roof: [3,5], bow: .16,
    wheel: { width: .265, ratio: .733, color: 0x17181c, brake: 0xe8720c, count: 5, split: .122, breadth: .104 },
    body: [[-2.42,.94,.744,.724],[-2.24,.985,.776,.76],[-1.78,1.002,.748,.792],[-1.42,1.007,.694,.812],
      [-.84,.983,.66,.762],[-.2,.966,.634,.736],[.54,.97,.598,.71],[1.359,.976,.532,.68],
      [1.78,.948,.442,.598],[2.1,.908,.366,.48],[2.34,.846,.306,.376],[2.44,.897,.3,.395]],
    cabin: [[-2.2,.656,.754,.528,.828],[-1.74,.706,.784,.552,.956],[-1.28,.732,.73,.584,1.074],
      [-.8,.744,.68,.61,1.098],[-.34,.748,.664,.616,1.118],[.14,.744,.652,.61,1.069],
      [.5,.726,.636,.602,.946],[.86,.7,.62,.624,.716]]
  }, studio)
  const { root, paint, black, carbon, light, red, face, fascia, band, line, blade, panel, side, hood, skin, lamp, silver } = car
  splitter(car,.94,.074,.076)
  if (!studio) blade(carbon,-.88,.88,[[2.45,.084],[2.33,.098],[2.32,.062],[2.45,.06]])
  for (const s of sides) {
    // 前脸黑色倒梯形大嘴、横置百叶与两侧散热鳃。
    fascia(1,black,[[s*.3,.128],[s*.36,.4],[s*.66,.44],[s*.94,.34],[s*.9,.124]],.024)
    fascia(1,carbon,[[s*.4,.14],[s*.44,.36],[s*.64,.4],[s*.88,.3],[s*.85,.132]],.032)
    for (const y of [.18,.225,.27,.315]) fascia(1,carbon,[[s*.46,y],[s*.8,y+.036],[s*.8,y+.018],[s*.46,y-.018]],.038)
    blade(carbon,s*.86,s*.88,[[2.32,.11],[2.31,.34],[2.12,.28],[2.1,.1]])
    if(!studio){
      const arc=[[2.395,.393,.617],[2.294,.515,.796],[2.08,.728,.897],[1.963,.833,.884]]
      skin(black,arc.map(([z,l,r])=>[hood(s*l,z,.021),hood(s*r,z,.024)]))
      const joint=face(1,s*.788,.356,.061)
      line(light,.012,[face(1,s*.422,.303,.058),joint,hood(s*.853,2.174,.057),hood(s*.876,2.02,.055)])
      line(light,.011,[joint,face(1,s*.879,.155,.063)])
      for(const i of [0,1,2]) line(silver,.009,[hood(s*(.61+.047*i),2.271,.049),hood(s*(.62+.047*i),2.241,.053)])
    }
    line(carbon,.008,[[.26,2.26],[.31,1.96],[.37,1.64],[.42,1.32]].map(([x,z]) => hood(s*x,z,.012)))
    if (!studio) {
    panel(black,[side(s,-.3,.74),side(s,-.46,.64),side(s,-.9,.3),side(s,-.72,.2),side(s,-.36,.3),side(s,-.14,.54)])
    panel(carbon,[side(s,-.32,.7,.012),side(s,-.45,.61,.012),side(s,-.82,.3,.012),side(s,-.68,.21,.012),side(s,-.38,.3,.012),side(s,-.18,.52,.012)])
    blade(paint,s*.952,s*.977,[[-.52,.72],[-.68,.62],[-1,.34],[-.9,.32],[-.5,.52]])
    }
    line(black,.014,[side(s,.6,.61),side(s,.78,.62)])
    // 尾部 Y 形尾灯横贯、六边形双排气、外露 V12 机舱百叶。
    line(red,.022,[[.42,.586],[.66,.58],[.8,.548]].map(([x,y]) => face(-1,s*x,y,.038)))
    line(red,.02,[[.8,.548],[.76,.5]].map(([x,y]) => face(-1,s*x,y,.038)))
    panel(black,[[.4,.56],[.44,.616],[.66,.608],[.82,.556],[.79,.492],[.7,.518],[.42,.52]].map(([x,y]) => face(-1,s*x,y,.026)))
    const tip = []
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3
      tip.push(face(-1,s*.182 + .142*Math.cos(a),.559 + .087*Math.sin(a),.05))
    }
    panel(carbon,tip)
    line(silver,.012,tip.concat([tip[0]]))
    panel(black,tip.map(([x,y,z]) => [x*.97 + s*.00546,y*.97 + .01677,z - .014]))
    for(const dx of [-.054,.054]){
      lamp(-1,s*.182+dx,.559,.046,.046,silver,.071)
      lamp(-1,s*.182+dx,.559,.041,.041,black,.074)
    }
    blade(carbon,s*.93,s*.95,[[-2.3,.32],[-2.28,.52],[-2.02,.46],[-2,.28]])
  }
  if(studio){
    // Two cylinder banks visible through the opening between the buttresses.
    const profile=(x,z,h)=>[x,car.belt(z)[4]+h,z]
    const bed=Array.from({length:33},(_,i)=>-2.138+i*.032)
    skin(black,bed.map(z=>[-.51,-.43,0,.43,.51].map(x=>profile(x,z,-.118))),root,'V12 sump')
    for(const s of sides) {
      skin(carbon,bed.map(z=>[[.046,-.121],[.057,-.028],[.142,.007],[.283,-.022],[.337,-.109]]
        .map(([x,y])=>profile(s*x,z,y))),root,'Cylinder bank')
      skin(paint,bed.map(z=>[[.424,-.12],[.432,.002],[.447,.029],[.47,.028],[.495,-.037]].map(([x,y])=>profile(x*s,z,y))))
      for(let i=0;i<6;i++){
        const z=-1.99+i*.136
        line(silver,.022,[[.057,-.061],[.102,.008],[.193,.032],[.264,.009],[.334,-.056],[.356,-.105]].map(([x,h])=>profile(x*s,z,h)))
      }
      line(black,.026,[profile(s*.406,-2.076,.007),profile(s*.375,-1.65,.023),profile(s*.38,-1.195,.025)])
      line(silver,.014,[profile(s*.39,-2.062,.039),profile(0,-1.608,.056),profile(-s*.381,-1.193,.046)])
    }
    skin(black,bed.map(z=>[-.058,0,.058].map(x=>profile(x,z,.019-Math.abs(x)*.33))))
  }
  band(-1,black,[[-.86,.12,.152],[-.5,.12,.32],[0,.12,.34],[.5,.12,.32],[.86,.12,.152]],.025)
  for (const x of [-.6,-.34,0,.34,.6]) blade(black,x-.012,x+.012,[[-2.35,.09],[-2.32,.3],[-2.1,.24],[-2.09,.09]])
  blade(paint,-.78,.78,[[-2.35,.812],[-2.18,.846],[-2.1,.82],[-2.28,.79]])
  return root
}

export default [
  { id: 'gpt-evija', name: '路特斯 Evija', brand: '路特斯', era: '现代', color: '#ffcd12', sound: 'evija-ev', build: buildEvija },
  { id: 'gpt-m4-f82', name: '宝马 M4 F82', brand: '宝马', era: '现代', color: '#2a9fd8', sound: 'm4-f82', build: buildM4 },
  { id: 'gpt-992-gt3', name: '保时捷 911 GT3（992.1）', brand: '保时捷', era: '现代', color: '#c9c8c2', sound: 'gt3-arrow', build: buildGT3 },
  { id: 'gpt-964-rs', name: '保时捷 964 Carrera RS', brand: '保时捷', era: '经典', color: '#bfc5ca', sound: '964-flat6', build: build964 },
  { id: 'gpt-emira', name: '路特斯 Emira V6', brand: '路特斯', era: '现代', color: '#1d2f7e', sound: 'emira-v6', build: buildEmira },
  { id: 'gpt-aventador-svj', name: '兰博基尼 Aventador SVJ', brand: '兰博基尼', era: '现代', color: '#4fc81e', sound: 'svj', build: buildAventadorSVJ },
  { id: 'gpt-revuelto', name: '兰博基尼 Revuelto', brand: '兰博基尼', era: '现代', color: '#e65512', sound: 'revuelto', build: buildRevuelto }
]
