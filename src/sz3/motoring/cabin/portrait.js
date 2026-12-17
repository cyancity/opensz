const tau=2*Math.PI
const warm=0xe5a07a, lip=0x944e45, ink=0x302430, white=0xfff4df

// Position small facial features on the actual faceted cheek contour.
// The eye line is the local origin, with +Z towards the nose.
function features(g,driver,skin){
  const rows=[
    [-.113,.022,.022,.054,.7],[-.105,.04,.045,.042,.84],
    [-.08,driver?.064:.057,.072,.022,.95],[-.035,.082,.091,.012,1],
    [-.009,.086,.099,.006,1],[.015,.086,.101,.005,.95],
    [.058,.087,.098,.001,.89],[.09,.07,.08,0,.78],[.111,.036,.054,0,.77],
  ]
  g.loft(skin,rows,20)
  function surface(x,y){
    let j=1
    while(j<rows.length-1&&rows[j][0]<y)j++
    const a=rows[j-1],b=rows[j],t=(y-a[0])/(b[0]-a[0])
    const lerp=i=>a[i]+(b[i]-a[i])*t
    const u=Math.abs(x)/lerp(1), k=Math.floor(Math.asin(u)*20/tau)
    const start=k*tau/20, end=(k+1)*tau/20
    const s=(u-Math.sin(start))/(Math.sin(end)-Math.sin(start))
    return lerp(3)+lerp(2)*(Math.cos(start)*(1-s)+Math.cos(end)*s)
  }

  for(const side of [-1,1]){
    const center=.035*side
    // Almond eyes, upper lash, brow and a tiny reflected highlight.
    g.patch(7,4,(i,j)=>{
      const t=i/3-1,x=center+t*.018
      const y=.0015*t*side+[-.0055,.001,.006,.009][j]*(1-.89*t*t)
      const color=j===3?ink:j!==0&&Math.abs(i-3)<2?0x453131:0xffe8d8
      return [x,y,surface(x,y)+.0017,color]
    })
    const line=(dy,r,color)=>g.tube(color,[-1,-.46,.15,.63,1].map((u,i)=>{
      const x=center+side*u*.022,y=dy+.0045*(1-u*u)+.0007*u
      return [x,y,surface(x,y)+.0028,r*[.58,1,1,.8,.25][i]]
    }),4)
    line(.002,.0028,ink)
    line(.017,driver?.0044:.0033,ink)
    g.oval(ink,center,.001,surface(center,.001)+.002,.0067,.0063,.0027,6)
    g.oval(white,center-.002,.0037,surface(center-.002,.0037)+.005,.0019,.0018,.001,4)
    g.oval(warm,side*.085,-.023,-.003,.015,.027,.019,7)
    g.oval(0xc57257,side*.096,-.023,-.001,.0048,.016,.009,6)
    if(!driver)g.oval(0xf9d48c,side*.095,-.048,.002,.006,.007,.006,6)
  }
  g.loft(warm,[[-.046,.011,.008,.101,.72],[-.039,.015,.016,.103,1],
    [-.032,.011,.014,.106,1.12],[.003,.008,.006,.103,1]],7)
  g.tube(lip,[-1,-.58,0,.58,1].map(t=>{
    const x=t*.022,y=-.067+(driver?.0038:.0068)*t*t
    return [x,y,surface(x,y)+.002,.0032-.002*Math.abs(t)]
  }),5)
}

function cut(g,driver){
  const dark=driver?0x25303d:0x492e2b
  const sheen=driver?0x43505e:0x884d36
  const short=driver
  // A curved hairline above the brow folds into sideburns and the nape.
  // The passenger has a warm, swept bob with a small brass hair clip.
  const profile=[
    [0,.89,.93,.56],[.08,.994,.99,.82],[.32,1,1,1],[.55,.961,.934,1.04],
    [.77,.8,.776,1.11],[.92,.5,.51,1],[1,.075,.08,.87],
  ]
  g.patch(20,profile.length,(i,j)=>{
    const a=i*tau/20, c=Math.cos(a), s=Math.sin(a)
    const top=short?.135:.13
    const line=short?-.073+.126*Math.max(0,Math.min(1,(c+.12)*1.4)):
      -.13+.19*Math.max(0,Math.min(1,(c+.023)*1.65))
    const [t,w,d,k]=profile[j]
    const y=line+(top-line)*t+.006*s
    const along=c<0&&!short?.134:.12
    const wisp=.002*Math.cos(a*8)
    return [s*(w*.101+wisp)+(short?.013:-.009)*t*t,y,
      c*(d*along+wisp)-.007+.024*t*t,dark,k+.075*Math.sin(a*5)]
  },true,true)

  if(short){
    // Overlapping tapered locks follow the swept part instead of a hat rim.
    for(let i=0;i<3;i++){
      const shift=i*.022
      g.tube(i===1?sheen:dark,[[-.084,.052+shift*.38,.04,.004],
        [-.055,.093+shift*.39,.062-shift,.019],[.003,.092+shift*.63,.086-shift,.023],
        [.048,.072+shift*.9,.077-shift,.017],[.079,.038+shift,.045,.004]],7)
    }
    for(const side of [-1,1]){
      g.tube(dark,[[side*.078,-.015,.04,.005],[side*.083,.023,.042,.012],
        [side*.066,.066,.05,.019]],6)
    }
  }else{
    for(const side of [-1,1]){
      g.tube(dark,[[side*.072,-.122,-.061,.013],[side*.084,-.095,-.061,.033,.74],
        [side*.087,-.039,-.052,.033,.92],[side*.09,.024,-.026,.023]],7)
      g.tube(side<0?sheen:dark,[[-.019,.114,.031,.013],[side*.038,.096,.067,.024],
        [side*.076,.061,.064,.022],[side*.092,.021,.039,.012],[side*.091,-.023,.026,.004]],7)
    }
    g.tube(0xf8c473,[[-.106,.036,.031,.0045],[-.104,.046,.047,.005],[-.097,.054,.055,.004]],6)
  }
}

export function portrait(g,who,skin){
  g.space(who.face)
  features(g,who.driver,skin)
  cut(g,who.driver)
  g.space(null)
}
