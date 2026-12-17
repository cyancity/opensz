// 米，前方 +Z。车身截面按后至前排，依次为 Z、底边、顶边、半宽。
// 两条曲面带分别控制主导流板和下导流罩，允许露出发动机、头段和车架。
import dimensions from '../studio/dimensions.json' with { type: 'json' }
import { svgMark } from './vehicleKit.js'
const sides=[-1,1]
const range=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n,i))
const mix=(a,b,t)=>a+(b-a)*t
const turn=Math.PI*2
const shapes={
  r1m:{
    blue:0x173bb7,seat:.855,spokes:10,
    // Low chin, broad air duct and a separate short carbon seat unit.
    nose:[[.219,.715,.795,.13],[.393,.694,.884,.198],[.529,.68,.935,.25],[.608,.667,.945,.259],[.682,.67,.912,.241],[.733,.683,.864,.219],[.794,.684,.804,.179],[.839,.673,.751,.132],[.858,.681,.703,.076],[.865,.688,.691,.001]],
    tank:[[-.242,.753,.8,.09],[-.171,.696,.876,.151],[-.087,.697,.951,.186],[.023,.702,.989,.198],[.103,.724,.985,.191],[.202,.763,.95,.159],[.278,.766,.895,.135],[.331,.781,.854,.104]],
    tail:[[-.914,.994,1.004,.008],[-.866,.96,1.007,.079],[-.725,.891,.999,.122],[-.615,.823,.966,.137],[-.514,.78,.881,.119],[-.335,.723,.792,.108]],
    upper:[[-.055,.603,.621,.185],[.036,.55,.654,.215],[.222,.508,.72,.237],[.339,.526,.766,.236],[.507,.628,.812,.264],[.662,.674,.79,.246],[.785,.682,.74,.18]],
    lower:[[-.37,.174,.23,.095],[-.245,.122,.247,.17],[-.103,.115,.228,.193],[.103,.117,.318,.215],[.224,.124,.49,.237],[.31,.124,.569,.254],[.376,.199,.61,.255],[.41,.425,.635,.236],[.458,.575,.625,.239]],
    can:[-.405,.368,-.759,.559],mark:'R1M'
  },
  r6:{
    blue:0x163fc7,seat:.85,spokes:5,
    nose:[[.24,.683,.738,.109],[.337,.648,.811,.173],[.466,.639,.921,.224],[.557,.649,.968,.242],[.661,.659,.951,.231],[.727,.691,.886,.193],[.789,.703,.812,.134],[.844,.724,.768,.082],[.873,.736,.747,.019],[.878,.739,.741,.001]],
    tank:[[-.205,.719,.819,.113],[-.158,.666,.915,.148],[-.076,.673,.963,.176],[.033,.675,.987,.182],[.104,.696,.979,.167],[.219,.711,.94,.154],[.304,.76,.875,.127],[.36,.795,.831,.093]],
    tail:[[-.94,1.024,1.033,.003],[-.898,.999,1.039,.054],[-.724,.957,1.037,.083],[-.613,.908,1.026,.091],[-.549,.852,.925,.11],[-.467,.756,.84,.112],[-.224,.682,.769,.09]],
    upper:[[-.045,.637,.659,.153],[.056,.573,.684,.211],[.178,.515,.716,.232],[.318,.524,.74,.244],[.472,.631,.785,.242],[.558,.661,.817,.237],[.695,.68,.783,.205],[.804,.733,.759,.123]],
    lower:[[-.299,.183,.219,.11],[-.209,.14,.25,.151],[-.086,.13,.311,.177],[.047,.126,.357,.198],[.094,.125,.424,.215],[.169,.124,.582,.24],[.239,.123,.627,.243],[.335,.126,.636,.235],[.401,.389,.639,.224],[.454,.552,.653,.214],[.526,.625,.655,.219]],
    can:[-.367,.358,-.738,.524],mark:'R6'
  },
  s1000rr:{
    blue:0xf3f4f7,seat:.832,spokes:7,
    nose:[[.192,.693,.824,.13],[.366,.677,.904,.181],[.481,.665,.956,.242],[.575,.656,.99,.275],[.661,.654,.964,.273],[.749,.667,.911,.239],[.833,.685,.85,.201],[.86,.69,.815,.162],[.873,.696,.787,.104],[.881,.708,.766,.059],[.884,.727,.752,.001]],
    tank:[[-.217,.718,.793,.09],[-.147,.673,.896,.15],[-.076,.671,.996,.188],[.03,.692,1.031,.207],[.113,.701,1.026,.212],[.201,.735,.989,.185],[.307,.804,.895,.142],[.362,.816,.843,.084]],
    tail:[[-.925,1.022,1.029,.012],[-.876,.966,1.027,.098],[-.74,.855,1.012,.127],[-.637,.782,.975,.122],[-.537,.729,.886,.108],[-.306,.66,.77,.1]],
    upper:[[-.058,.691,.71,.145],[.104,.646,.785,.218],[.256,.602,.831,.252],[.436,.586,.862,.282],[.545,.63,.891,.273],[.67,.668,.88,.269],[.777,.696,.827,.24],[.87,.718,.739,.12]],
    lower:[[-.379,.185,.207,.093],[-.27,.124,.238,.132],[-.07,.107,.27,.186],[.148,.11,.347,.195],[.264,.123,.42,.215],[.375,.132,.504,.24],[.401,.313,.552,.24],[.499,.507,.604,.26],[.606,.587,.692,.243]],
    can:[-.405,.383,-.76,.562],mark:'S1000RR'
  }
}
function build(T,id,studio) {
  const g=new T.Group(), spec=shapes[id], rr=id==='s1000rr', m=id==='r1m'
  const [length,width,height,wb,rear,ft,rt]=dimensions['gpt-'+id], detail=!!studio
  const fz=(rear+wb)/1000,rz=rear/1000
  const radius=([w,p,d])=>d*.0127+w*p/100000
  // S 1000 RR: nominal tread circles exceed the specified length by 9.8 mm.
  // Split the excess over both tyre radii, preserving rims, centres and widths.
  const correction=Math.max(0,(radius(ft)+radius(rt)+(wb-length)/1000)/2)
  const end=fz+radius(ft)-correction-length/1000+.001
  const finish=(color,metalness=.24,roughness=.38,opts={})=>new T.MeshPhysicalMaterial({color,metalness,roughness,side:T.DoubleSide,...opts})
  const paint=finish(spec.blue,.32,.21,{clearcoat:1,clearcoatRoughness:.1}), trim=finish(0x1b1c20,.27,.48), black=finish(0x080b11,.12,.53)
  const silver=finish(0xd7dade,.84,.32),steel=finish(0x696d79,.8,.31), gold=finish(0xe5ab32,.77,.27)
  const titanium=finish(0xb6aa98,.81,.32), rubber=finish(0x1d1d22,0,.93), rim=finish(rr?0x242731:0x2146c2,.66,.22)
  paint.name='Clearcoat'; rubber.name='Tyre'
  const beam=finish(0xe8f7ff,.1,.1,{emissive:0xb8ddff,emissiveIntensity:2.8})
  const red=finish(0x92090d,.2,.17,{emissive:0xee1112,emissiveIntensity:1.3})
  beam.name='headlamp'
  red.name='taillamp'
  const wind=finish(0xadcfe3,0,.065,{transparent:true,opacity:.21,depthWrite:false,clearcoat:.46})
  wind.name='Glass'
  const add=(geo,mat,x=0,y=0,z=0,name='')=>{
    const mesh=new T.Mesh(geo,mat);mesh.position.set(x,y,z);mesh.name=name;g.add(mesh);return mesh
  }
  function skin(mat,rows,name=''){
    const geo=new T.BufferGeometry(),n=rows[0].length,faces=[],uv=[]
    rows.forEach((row,i)=>row.forEach((p,j)=>{
      const k=i*n+j
      if(i&&j)faces.push(k-n-1,k-1,k,k-n-1,k,k-n)
      uv.push(j/(n-1),i/(rows.length-1))
    }))
    geo.setIndex(faces)
    geo.setAttribute('position',new T.Float32BufferAttribute(rows.flat(2),3))
    if(mat===rubber)geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.computeVertexNormals()
    return add(geo,mat,0,0,0,name)
  }
  const bar=(a,b,r,mat,n=detail?16:7,r2=r)=>{
    const u=new T.Vector3(...a),v=new T.Vector3(...b)
    const mesh=add(new T.CylinderGeometry(r2,r,u.distanceTo(v),detail?n:Math.min(n,5),1,!detail&&r<.04),mat)
    mesh.position.lerpVectors(u,v,.5)
    mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.sub(u).normalize())
    return mesh
  }
  const tube=(pts,r,mat,steps=detail?24:6)=>add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p))),detail?steps:Math.min(steps,4),r,detail?12:4),mat)
  function shell(mat,rows,name) {
    const power=n=>Math.sign(n)*Math.abs(n)**.77
    const loop=rows.map(([z,b,t,w])=>range(detail?40:6,k=>[w*power(Math.cos(k*turn)),mix(b,t,.5+.5*power(Math.sin(k*turn))),z]))
    const cap=row=>row.map(()=>[0,(row[0][1]+row[(row.length-1)/2][1])*.5,row[0][2]])
    skin(mat,[cap(loop[0]),...loop,cap(loop.at(-1))],name)
  }
  function badge(name,svg,w,h,p,ry,rz=0){
    if (!detail)return
    const mat=svgMark(T,svg,640,Math.round(640*h/w));mat.name=name
    add(new T.PlaneGeometry(w,h),mat,...p,name).rotation.set(0,ry,rz,'YXZ')
  }
  function wheel(z,[width,aspect],front){
    const w=width/1000, rimR=.2159, r=rimR+w*aspect/100-correction
    const polar=(x,h,a)=>[x,r+h*Math.cos(a),z+h*Math.sin(a)]
    const lathe=(mat,profile,name)=>skin(mat,profile.map(([x,h])=>range(detail?96:14,t=>polar(x,h,t*turn))),name)
    lathe(rubber,range(detail?26:5,t=>[w*.5*Math.sin((t-.5)*Math.PI),rimR+(r-rimR)*Math.sin(t*Math.PI)**.77]),'Tyre')
    lathe(rim,[[-.5*w,rimR],[-.38*w,rimR+.007],[-.327*w,rimR-.014],[.327*w,rimR-.014],[.38*w,rimR+.007],[.5*w,rimR]])
    const n=spec.spokes
    for(let i=0;i<n;i++){
      const a=i/n*turn
      skin(rim,[[.025,.38,0],[.066,.15,.037],[.142,.072,.131],[.212,.063,.245]].map(([h,b,s])=>
        [[-1,-1],[-1,1],[1,1],[1,-1],[-1,-1]].map(([x,k])=>polar(x*w*.164,h,a+s+k*b*(rr?1.4:1)))))
    }
    bar([-.095,r,z],[.095,r,z],.035,steel)
    for (const s of front?sides:[-1]){
      const d=s*(front?.074:.1), rotor=front?.16:.11
      lathe(silver,[[d,rotor],[d,rotor*.69],[d-s*.006,rotor*.69],[d-s*.006,rotor],[d,rotor]])
      for(let j=0;j<8;j++) bar(polar(d,.024,j*turn/8),polar(d,rotor*.75,j*turn/8+.12),.01,steel)
      if(detail) for(let j=0;j<38;j++) for(let k=0;k<2;k++){
        const pt=polar(d+s*.0005,rotor*(.79+.119*k),j*turn/38+.052*k)
        add(new T.CircleGeometry(.0033,8),black,...pt).rotation.y=s*Math.PI/2
      }
      bar([d,.3,z-rotor+.013],[d,.411,z-rotor+.069],.029,rr?rim:gold,8,.021)
    }
    return r
  }
  const front=wheel(fz,ft,true), back=wheel(rz,rt,false)
  shell(black,[[-.67,.762,.821,.076],[-.435,.659,.831,.126],[-.246,.559,.831,.146],[.064,.526,.808,.157],[.278,.614,.856,.102]],'Air box')
  shell(trim,[[.19,.684,.844,.091],[.314,.707,.893,.089],[.434,.665,.928,.074],[.548,.688,.91,.094]],'Headstock')
  for(const s of sides){
    tube([[s*.139,.467,-.148],[s*.16,.669,-.28],[s*.119,.819,-.52]],.025,steel)
    tube([[s*.187,.473,-.107],[s*.172,.508,-.252],[s*.171,.367,-.227],[s*.178,.42,-.167]],.013,silver)
    if(detail) {
      tube(range(86,t=>[s*.06+.044*Math.cos(47*t),.483+.256*t,-.26-.13*t+.044*Math.sin(47*t)]),.006,rr?rim:gold,96)
      for(let j=0;j<7;j++)bar([s*.145,.481+j*.019,.133],[s*.133,.481+j*.019,.273],.008,steel)
    }
  }
  shell(paint,spec.nose,'Ram air fairing')
  shell(m?silver:paint,spec.tank,'Tank')
  shell(paint,spec.tail,'Subframe cowl')
  shell(black,[[-.636,.857,.904,.088],[-.514,spec.seat-.054,spec.seat+.037,.137],[-.332,spec.seat-.065,spec.seat,.164],[-.198,.738,spec.seat-.008,.131],[-.135,.753,spec.seat+.02,.108]],'Saddle')
  if(!m) shell(trim,[[-.919,rr?1.018:1.032,rr?1.031:1.04,.022],[-.789,.981,rr?1.042:1.048,.092],[-.662,.947,rr?1.002:1.04,.102],[-.577,.88,.961,.073]],'Pillion pad')
  shell(trim,[[-.238,.379,.584,.12],[-.122,.265,.663,.164],[.061,.257,.712,.189],[.242,.33,.759,.16],[.306,.468,.681,.093]],'Inline four')
  bar([0,.956,.038],[0,rr?1.034:m?.993:.99,.038],.043,steel,32)
  const livery=[finish(0x32a8fa),finish(0x133488),finish(0xde1233)]
  for(const s of sides){
    const air=rr?[[.069,.622,.681,.179],[.211,.574,.651,.231],[.347,.537,.64,.254],[.472,.544,.691,.248]]:m?
      [[.059,.579,.625,.217],[.247,.489,.57,.229],[.332,.52,.64,.238],[.408,.599,.639,.228]]:
      [[.104,.553,.625,.235],[.228,.515,.592,.243],[.347,.56,.621,.244],[.535,.637,.665,.238]]
    skin(black,air.map(([z,a,b,w])=>[[s*w,a,z],[s*(w-.031),a+.012,z-.011],[s*(w-.028),b-.008,z],[s*w,b,z]]),'Fairing outlet')
    if(rr){
      skin(paint,[[.099,.68,.161],[.226,.595,.234],[.368,.536,.251],[.506,.566,.246]].map(([z,y,w])=>
        [[s*(w-.045),y-.016,z],[s*w,y,z],[s*(w+.009),y+.035,z]]),'RR diagonal strake')
      skin(trim,[[.236,.653],[.321,.63],[.406,.59]].map(([z,y])=>[[s*.248,y,z],[s*.253,y-.031,z+.033]]))
    }
    for(const rows of [spec.upper,spec.lower]){
      const at=([z,b,t,w],u,off=0)=>[s*(w+.014*Math.sin(Math.PI*u)+off),mix(b,t,u),z]
      skin(paint,rows.map(row=>[at(row,0,-.052),...range(detail?12:2,u=>at(row,u)),at(row,1,-.063)]),'Side fairing')
      if(rr) livery.forEach((mat,i)=>skin(mat,rows.map((row,j)=>{
        const v=(rows===spec.upper?.55:.24)+.21*j/rows.length+i*.101
        return [at(row,v,.003),at(row,v+.101,.003)]
      })))
      else if(rows===spec.upper)skin(m?silver:trim,rows.map(row=>[at(row,.36,.004),at(row,.535,.004)]))
    }
    // Fork slider, steering head, opposed pads and a radial fender.
    const x=s*.093
    bar([x,front,fz],[x,.648,fz-.145],.018,steel)
    bar([x,.592,fz-.122],[x,1.02,fz-.302],.026,rr?black:gold)
    bar([x,1,.425],[s*.332,.946,.306],.014,black)
    bar([s*.227,.991,.412],[s*.33,.985,.356],.006,steel)
    const reach=width/2000-.053
    bar([s*.146,.854,.623],[s*reach,1.096,.664],.011,trim)
    add(new T.SphereGeometry(1,detail?16:7,detail?8:4),trim,s*reach,1.096,.664).scale.set(.053,.026,.047)
    bar([s*(reach-.032),1.098,.709],[s*(reach+.028),1.097,.704],.004,beam)
    // Cast frame, dual-sided braced swing arm and rearset.
    const sx=s*.123
    skin(m?silver:steel,[[rz,back,.069],[rz+.153,.398,.131],[-.398,.459,.136],[-.201,.462,.088],[-.143,.458,.041]]
      .map(([z,y,h])=>[[0,-.48],[.031,-.44],[.041,-.32],[.041,.34],[.033,.47],[0,.5],[0,-.48]]
        .map(([a,b])=>[sx+s*a,y+b*h,z])),'Box swingarm')
    tube([[sx,back,rz],[sx,.474,rz+.186],[sx,.528,-.328],[sx,.475,-.168]],.022,m?silver:steel)
    // Box-section cast twin spars taper into the steering head.
    const sections=[[-.193,.447,.113,.165],[-.159,.556,.169,.169],[.007,.692,.158,.166],[.22,.808,.119,.152],[.401,.863,.107,.076]]
    skin(rr?trim:m?silver:steel,sections.map(([z,y,h,x])=>
      [[-.018,-.48],[.009,-.5],[.026,-.36],[.028,.38],[.012,.5],[-.022,.49],[-.018,-.48]]
        .map(([u,v])=>[s*(x+u),y+v*h,z-v*h*.47])),'Twin spar')
    skin(rr?black:trim,sections.map(([z,y,h,x])=>
      [[.028,-.22],[.031,-.135],[.031,.07],[.028,.16]].map(([u,v])=>[s*(x+u),y+v*h,z-v*h*.47])),'Frame web')
    bar([s*.155,.467,-.145],[s*.206,.467,-.145],.027,steel,22)
    bar([s*.206,.467,-.145],[s*.208,.467,-.145],.014,black,12)
    const web=rr?[[.094,.715],[.204,.741],[.381,.761],[.477,.721],[.413,.643],[.208,.641],[.094,.715]]:
      [[.256,.717],[.384,.747],[.524,.759],[.456,.591],[.369,.529],[.232,.633],[.256,.717]]
    skin(black,web.map(([z,y])=>[[s*.188,y,z],[s*.217,y,z+.012],[s*.233,y-.009,z+.017]]))
    if(rr)skin(trim,range(9,t=>[.02,.12].map(v=>[s*(.221+.026*t),.361+.28*t-v*.29,.246+.129*t+v])))
    else skin(paint,range(12,t=>[[s*(.198+.022*t),.41+.233*t,.205+.119*t],[s*(.222+.022*t),.404+.235*t,.39+.084*t]]))
    if(m)skin(trim,[[.087,1.025,.14],[.221,.959,.151],[.322,.9,.123],[.422,.865,.08]].map(([z,y,x])=>[[s*x,y-.1,z],[s*x*.91,y-.024,z],[0,y,z]]))
    skin(rr?black:steel,[[-.226,.651,.041],[-.368,.719,.058],[-.565,.821,.049],[-.762,.939,.029]].map(([z,y,d])=>
      [[.084,y-d],[.129,y-d],[.125,y],[.081,y],[.084,y-d]].map(([x,h])=>[s*x,h,z])),'Seat rail')
    bar([s*.112,.397,-.181],[s*.233,.393,-.171],.012,silver)
    bar([s*.15,.473,.025],[s*.213,.473,.025],.118,rr?titanium:trim,24,.104)
    bar([s*.201,.473,.025],[s*.22,.473,.025],.063,steel,24)
    for(let i=0;i<(detail?10:3);i++){
      const y=.473+.088*Math.cos(i*.6283), z=.025+.088*Math.sin(i*.6283)
      bar([s*.208,y,z],[s*.219,y,z],.005,silver,6)
    }
    // Symmetric projector recesses and family-specific running lights.
    const eye=rr?[[.038,.737,.89],[.088,.748,.883],[.14,.766,.87],[.187,.804,.85],[.221,.834,.795]]:
      m?[[.059,.706,.862],[.105,.713,.855],[.157,.73,.824],[.193,.757,.8],[.211,.782,.766]]:
      [[.045,.741,.88],[.088,.75,.866],[.138,.768,.817],[.165,.803,.797],[.196,.856,.744]]
    const rim=eye.map(([x,y,z],i)=>{
      const h=(rr?.038:m?.024:.029)*[.27,.93,1,.86,.14][i]
      return [[s*(x-.014),y-h,z-.055],[s*x,y-h,z],[s*x,y+.008,z+.008],[s*x,y+h,z],[s*x,y+h,z-.063]]
    })
    skin(black,rim,'Projector recess')
    tube(eye.map(([x,y,z])=>[x*s,y+.011,z+.011]),rr?.008:.005,beam)
    if(rr||m){
      const y=rr?.744:.68,z=rr?.879:.82,x=s*(rr?.115:.136)
      bar([x,y,z-.064],[x,y,z+.005],rr?.022:.026,trim,24)
      bar([x,y,z+.004],[x,y,z+.008],.015,beam,24)
    }
    if(rr) {
      skin(trim,[[.183,.746,.656],[.251,.766,.728],[.318,.799,.688],[.329,.842,.616]].map(([x,y,z])=>[[s*x,y,z],[s*x,y-.006,z-.128],[s*x,y-.016,z]]))
    }
    const p=rr?.304:m?.286:.262
    badge(spec.mark,'<text x="320" y="120" font-family="Arial" font-size="130" text-anchor="middle" font-weight="900" font-style="italic" fill="'+(rr?'#181b24':'white')+'">'+spec.mark+'</text>',.206,.052,[s*p,rr?.662:m?.711:.682,.398],s*Math.PI/2,-s*.239)
    badge('Factory','<text x="320" y="94" font-size="93" font-family="Arial" font-weight="bold" text-anchor="middle" fill="white">'+(rr?'M Motorsport':'YAMAHA')+'</text>',.249,.047,[s*(rr?.225:.236),.189,.017],s*Math.PI/2)
  }
  skin(m?trim:paint,range(detail?30:9,t=>range(detail?14:4,k=>{
    const a=t*1.97-1.052, r=.337-.022*(2*k-1)**2
    return [.166*(k-.5),front+r*Math.cos(a),fz+r*Math.sin(a)]
  })))
  const screen=range(detail?25:7,t=>range(detail?32:6,k=>{
    const x=2*k-1
    return [(.128+.061*t)*x,mix(rr?.81:m?.769:.793,height/1000,Math.sin(t*Math.PI/2))-.13*x*x,(rr?.815:m?.785:.794)-(rr?.34:m?.353:.417)*t+.027*Math.sin(t*Math.PI)-.121*x*x]
  }))
  skin(wind,screen,'Bubble windscreen')
  for(const s of sides) {
    const rail=screen.map(row=>s===1?row.at(-1):row[0])
    skin(rr?black:paint,rail.map(([x,y,z],i)=>[[x,y,z],[x+s*.021,y-.038,z],[x+s*.023,Math.min(y-.056,.855),z+.116*i/(screen.length-1)]]))
    tube(rail,.005,black)
  }
  const mouth=rr?[[0,.735,.81,.897],[.049,.739,.808,.891],[.071,.789,.803,.872]]:
    m?[[0,.691,.78,.874],[.046,.699,.772,.864],[.089,.759,.774,.82]]:
    [[0,.726,.831,.889],[.032,.741,.811,.882],[.068,.792,.803,.846]]
  for(const s of sides)skin(black,mouth.map(([x,y,h,z])=>[[s*x,y,z-.051],[s*x,y,z],[s*x,h,z-.02],[s*x,h,z-.061]]),'Ram intake')
  if(!rr) {
    const y=m?.988:1.013,z=m?-.901:-.921
    bar([-.058,y,z],[.058,y,z],.014,red)
  }
  if(rr)for(const s of sides)tube([[0,.992,-.9],[s*.066,.984,-.878],[s*.097,.955,-.814]],.009,red)
  skin(trim,[[-.783,.93,.073],[-.858,.844,.049],[end+.096,.786,.046],[end+.047,.719,.105],[end+.01,.675,.114],[end,.578,.115]]
    .map(([z,y,w])=>[[-w,.008],[-w,-.008],[0,-.013],[w,-.008],[w,.008],[0,.012],[-w,.008]].map(([x,d])=>[x,y,z+d+.016])),'Rear mudguard')
  const amber=finish(0xe67811,.23,.17,{emissive:0xf76705,emissiveIntensity:.92})
  bar([-.031,.694,end+.009],[.031,.694,end+.009],.008,beam,12)
  for(const s of sides){
    bar([0,.738,end+.065],[s*.131,.736,end+.061],.007,trim)
    bar([s*.1,.734,end+.061],[s*.163,.738,end+.057],.018,trim,12,.01)
    bar([s*.103,.734,end+.052],[s*.159,.738,end+.047],.013,amber,14,.008)
    bar([s*.084,.666,end+.006],[s*.084,.666,end-.001],.004,silver,6)
  }
  const plate=add(new T.PlaneGeometry(.219,.101),black,0,.631,end+.002)
  plate.rotation.y=Math.PI
  bar([0,.731,end+.051],[0,.632,end+.018],.018,black)
  badge('粤B','<rect width="640" height="290" fill="#f7c333"/><text x="320" y="193" font-family="Microsoft YaHei" font-size="115" font-weight="bold" text-anchor="middle">粤B '+(rr?'100RR':m?'01R1M':'06R66')+'</text>',.213,.097,[0,.631,end],Math.PI)
  bar([.102,back,rz],[.113,back,rz],.093,steel,32)
  for(const s of sides)bar([.113,back+s*.091,rz],[.113,.421+s*.039,-.118],.008,trim)
  if(detail)for(let i=0;i<42;i++)for(const s of sides){
    const t=i/42
    bar([.113,mix(back+s*.091,.421+s*.039,t),mix(rz,-.118,t)],[.124,mix(back+s*.091,.421+s*.039,t),mix(rz,-.118,t)],.005,steel,8)
  }
  tube([[.133,.394,-.211],[.27,.012,-.321],[.31,.012,-.329]],.009,black)
  // Akrapovič 4-2-1. Heat tint changes with distance down each primary.
  const gradient=[gold,finish(0x836076,.73),finish(0x434d9c,.7),finish(0x45669b,.71),titanium]
  const steps=detail?20:2
  const bands=Array.from({length:steps},(_,k)=>{
    const f=4*k/(steps-1), j=Math.min(3,Math.floor(f))
    const mat=gradient[j].clone()
    mat.color.lerp(gradient[j+1].color,f-j)
    mat.name='Heat tint '+k
    return mat
  })
  for(let i=0;i<4;i++){
    const x=-.111+.074*i
    const path=new T.CatmullRomCurve3([[x,.677,.25],[x,.594,.348],[1.16*x,.36,.38],[x,.192,.326],[Math.sign(x)*.058,.159,.115]].map(p=>new T.Vector3(...p)))
    for(let k=0;k<steps;k++){
      const mat=bands[k]
      const prim=tube(range(4,t=>path.getPoint((k+t)/steps).toArray()),.018,mat,detail?4:2)
      prim.name='Primary '+(i+1)
    }
  }
  for(const s of sides)tube([[s*.058,.159,.115],[s*.04,.157,.01],[-.039,.166,-.095]],.025,titanium)
  const [z1,y1,z2,y2]=spec.can
  const pt=t=>[-.198,mix(y1,y2,t),mix(z1,z2,t)]
  tube([[-.039,.166,-.095],[-.151,.198,-.24],pt(0)],.032,titanium)
  bar(pt(0),pt(.135),.031,titanium,6,.055)
  bar(pt(.135),pt(.867),.055,titanium,6)
  bar(pt(.867),pt(.987),.056,trim,6,.044)
  for(const t of [.146,.717,.863])bar(pt(t),pt(t+.024),.056,steel,6)
  bar(pt(.986),pt(1),.034,black,24)
  bar([-.107,.789,-.521],pt(.666),.011,steel)
  badge('Akrapovic','<rect width="640" height="168" rx="16" fill="#232328"/><path fill="#e7181e" d="M30 139L64 83L40 24H97L109 63L173 20L141 82L163 138H105L93 103Z"/><text x="175" y="106" font-family="Arial" font-size="67" font-weight="900" font-style="italic" fill="white">AKRAPOVIČ</text>',.173,.045,[-.254,pt(.42)[1],pt(.42)[2]],-Math.PI/2,-Math.atan2(y2-y1,z1-z2))
  // A radiator matrix spans the frame behind the fork legs.
  skin(trim,[[.345,.376,.118],[.419,.619,.155],[.433,.714,.137]].map(([z,y,w])=>[[-w,y,z],[0,y,z+.011],[w,y,z]]),'Radiator core')
  if(detail)for(let i=0;i<17;i++){
    const y=.388+i*.018,z=.352+(y-.388)*.28
    bar([-.135,y,z],[.135,y,z],.003,steel,6)
  }
  g.userData.axles=[rz,fz]
  return g
}
export default [
  ['r1m','雅马哈 YZF-R1M','雅马哈','#1833b8'],
  ['r6','雅马哈 YZF-R6','雅马哈','#1b3fc8'],
  ['s1000rr','宝马 S1000RR M','宝马','#f0f2f5']
].map(([id,name,brand,color])=>({id:'gpt-'+id,name,brand,color,era:'现代',sound:id+'-akra',build:(T,studio)=>build(T,id,studio)}))
