import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {expoGate} from './expoMetro.js'

// Art contained in the existing hit boxes. These are local game dimensions,
// not a survey of a station or an extra walkable underground level.
export const isExpoExit=m=>m.station===expoGate.name&&m.exit===expoGate.exit&&
  m.x===expoGate.x&&m.z===expoGate.z&&m.boardSide===expoGate.boardSide

const header={kind:'lintel',w:1.162,h:.146}
const board={kind:'pylon',w:1.124,h:.32}
const panel={lintel:header,pylon:board}
export const metroCell=kind=>'expoD:'+kind

// The two aspect ratios differ by more than 2x. Draw into the existing
// 512x128 atlas cells in the final panel's proportions, including its bleed.
// Reuse the original procedural mark, never raster artwork or another texture.
export function drawExitBand(ctx,x,y,width,height,pad,kind,metro,drawLogo,font){
  const front=kind==='lintel'
  const h=112,w=h*panel[kind].w/panel[kind].h
  const ink='#075341',paper='#f5fffa'
  ctx.save()
  ctx.fillStyle='#086646'
  ctx.fillRect(x,y,width,height)
  ctx.translate(x+pad,y+pad)
  ctx.scale((width-2*pad)/w,(height-2*pad)/h)
  const tint=ctx.createLinearGradient(0,0,0,h)
  tint.addColorStop(0,'#0d8258')
  tint.addColorStop(.6,'#066b49')
  tint.addColorStop(1,'#075a47')
  ctx.fillStyle=tint
  ctx.fillRect(0,0,w,h)
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  const text=(value,cx,cy,size,span,weight=700,color=paper)=>{
    ctx.fillStyle=color
    ctx.font=weight+' '+size+'px '+font
    ctx.fillText(value,cx,cy,span)
  }
  const line=(x0,y0,a,b,color)=>{
    ctx.fillStyle=color
    ctx.fillRect(x0,y0,a,b)
  }
  const logo=front?1:.66
  ctx.save()
  ctx.translate(front?68:42,56)
  ctx.scale(logo,logo)
  ctx.beginPath()
  ctx.arc(0,0,48,0,Math.PI*2)
  ctx.clip()
  drawLogo(ctx,-64,-64)
  ctx.restore()
  if(front){
    text('深圳地铁',217,41,35,176)
    text('SHENZHEN METRO',217,80,17,180,600)
  }
  const divide=front?335:83
  const tab=front?178:76
  line(divide,16,2,80,'#91cfc0')
  const middle=(w-tab+divide)*.5,span=w-tab-divide-(front?32:16)
  text(metro.name+'站',middle,41,front?54:38,span)
  text(metro.en,middle,84,front?22:14,span,600)
  const edge=w-tab
  line(edge,0,tab,h,'#ebf5e7')
  line(edge,0,front?7:4,h,'#98d6bf')
  if(front){
    text(metro.exit,edge+51,57,89,82,800,ink)
    text('出口',edge+133,42,31,71,700,ink)
    text('EXIT',edge+133,79,20,71,700,ink)
  }else{
    text(metro.exit,edge+40,41,72,63,800,ink)
    text('出口 EXIT',edge+40,88,13,63,700,ink)
  }
  ctx.restore()
}

export function exitPanels(metro){
  const side=metro.boardSide*.95
  return [
    {...header,x:0,y:.515,z:.425,turn:0},
    ...[-1,1].map(d=>({...board,x:side+d*.028,y:.745,z:.5,turn:d*Math.PI/2})),
  ]
}

// Local +Z faces the pavement. All frame, stone, rubber and brushed-metal
// pieces use the same opaque vertex-colour pass. The luminous strips have
// their own unlit batch, without point lights or per-frame work.
const steel=0x98adb7,highlight=0xd2dadd,rail=0x364655,shadow=0x273945
const ceramic=0x91a9b0,teal=0x237867,trim=0x637783
function paint(g,tint){
  const {position}=g.attributes
  const color=new T.Color(tint),rgb=new Float32Array(position.count*3)
  for(let i=0;i<position.count;i++)color.toArray(rgb,i*3)
  g.setAttribute('color',new T.BufferAttribute(rgb,3))
}

// At the arrival camera each tread is only a few pixels deep. Separate
// raised strips would present a row of subpixel vertical faces to the ink
// pass. Join each tread to the next with a shallow bevel. The leading edge
// is a colour change on this surface, with no second layer or gaps.
function stairFlight(){
  const steps=6,rows=steps*4
  const g=new T.PlaneGeometry(1,1,1,rows)
  const pos=g.attributes.position,rgb=new Float32Array(pos.count*3)
  const shade=new T.Color(0x294254)
  const course=[[0,0x91a2a4],[.21,0x748993],[.61,0x546975],[.80,0x405361]]
  for(let i=0;i<=rows;i++){
    const step=Math.floor(i/4),[offset,color]=course[i%4]
    const t=(step+offset)/steps
    const tint=new T.Color(color).lerp(shade,t*.78)
    for(let j=0;j<2;j++){
      const k=(rows-i)*2+j
      pos.setXYZ(k,(j-.5)*(.976-.042*t),.031-step*.004,.279-.596*t)
      tint.toArray(rgb,k*3)
    }
  }
  g.setAttribute('color',new T.BufferAttribute(rgb,3))
  g.computeVertexNormals()
  return g
}

export function buildExitDetail(metro){
  const parts=[],windows=[],lamps=[]
  const mount=new T.Matrix4().makeRotationY(metro.yaw).setPosition(metro.x,metro.ground,metro.z)
  function solid(g,tint,x,y,z,set=parts){
    g.translate(x,y,z)
    if(tint!==null)paint(g,tint)
    set.push(g)
  }
  function box(tint,x,y,z,w,h,d,pitch=0,spin=0,set=parts){
    const g=new T.BoxGeometry(w,h,d)
    if(pitch)g.rotateX(pitch)
    if(spin)g.rotateY(spin)
    solid(g,tint,x,y,z,set)
  }
  const lamp=(x,y,z,w,h,d,col=0xffedcf)=>box(col,x,y,z,w,h,d,0,0,lamps)
  const both=[-1,1]

  // Six grounded stanchions, paired perimeter beams and separate side
  // glazing. Keeping the front open avoids a blue veil over the landing.
  for(const side of both){
    const x=side*.566
    for(const z of [-.363,0,.363]){
      box(trim,x,.273,z,.062,.546,.06)
      box(steel,x,.248,z+.003,.05,.496,.059)
      box(highlight,x-side*.016,.238,z+.033,.009,.378,.003)
      box(rail,x,.028,z,.068,.056,.068)
      box(steel,x,.061,z+.001,.065,.01,.070)
    }
    for(const z of [-.184,.184]){
      box(null,x,.318,z,.009,.446,.304,0,0,windows)
      box(steel,x,.087,z,.028,.045,.306)
      box(trim,x,.232,z,.023,.013,.306)
      box(steel,x,.508,z,.038,.048,.306)
    }
    box(trim,x,.555,0,.068,.075,.79)
    box(steel,x+side*.031,.551,0,.007,.017,.787)
    box(rail,x,.037,0,.055,.068,.717)
  }
  // Eaves stay within the former 1.26 x .86 cap. Sign cabinet sits
  // directly on the two front columns rather than hanging on the glass.
  box(rail,0,.603,0,1.246,.034,.844)
  box(steel,0,.607,0,1.256,.013,.854)
  box(steel,0,.555,-.029,1.10,.064,.692)
  box(rail,0,.504,.357,1.196,.164,.128)
  box(steel,0,.428,.363,1.198,.014,.124)
  box(highlight,0,.589,.413,1.208,.007,.02)
  lamp(0,.420,.389,1.021,.005,.021)
  for(const x of [-.346,0,.346]){
    box(trim,x,.518,-.02,.085,.012,.598)
    lamp(x,.511,-.02,.061,.005,.57)
  }

  // Recessed, tiled landing with a lit reveal. Broken-up blue-grey values
  // suggest depth without a black cut-out or a second view of the street.
  box(trim,0,.29,-.387,1.084,.58,.022)
  box(0x476374,0,.177,-.369,.716,.354,.016)
  box(0x364e60,0,.129,-.355,.652,.258,.014)
  box(0x334653,0,.075,-.344,.566,.15,.012)
  box(shadow,0,.044,-.332,.504,.088,.012)
  box(0x73929c,0,.443,-.36,1.046,.173,.035)
  box(rail,0,.355,-.325,.736,.022,.077)
  lamp(0,.341,-.305,.654,.008,.016,0xffebc6)
  for(const x of [-.268,.268])lamp(x,.246,-.342,.075,.009,.021,0xbde3e7)
  for(const side of both){
    const x=.448*side
    box(ceramic,x,.191,-.355,.176,.38,.041)
    box(teal,x,.295,-.332,.17,.038,.009)
    box(steel,x,.093,-.332,.17,.011,.009)
    box(trim,side*.349,.17,-.334,.025,.34,.052)
    lamp(side*.333,.21,-.309,.007,.21,.012,0xffe5c0)
    // A restrained stainless lower skirt runs up to the front portal.
    box(rail,.51*side,.099,-.007,.041,.198,.658)
    box(ceramic,.49*side,.114,-.007,.012,.135,.639)
    box(highlight,.502*side,.202,-.007,.055,.009,.661)
  }

  // This is a scenic relief over an intact, solid pavement. Compress the
  // downward run into the slab, with successively narrower, darker treads.
  box(0x88949a,0,.016,.339,1.066,.032,.121)
  box(0xb4bdb9,0,.0335,.347,1.053,.003,.095)
  box(0xd2a653,0,.036,.306,.934,.003,.016)
  parts.push(stairFlight())
  // Three rails recede towards the back. Front returns and small glass
  // guards support the handrails, with a metal cap and rubber top edge.
  const slope=-Math.atan2(.136,.584),run=Math.hypot(.136,.584)
  for(const x of [-.433,0,.433]){
    const w=x===0?.055:.047
    box(steel,x,.116,.259,w-.006,.187,.046)
    box(trim,x,.06,-.313,w-.006,.107,.043)
    box(0x698e98,x,.113,-.035,w*.65,.087,.531,slope)
    box(steel,x,.144,-.029,w,.031,run,slope)
    box(highlight,x,.159,-.032,w+.002,.009,run,slope)
    box(0x243441,x,.174,-.035,w+.006,.021,run+.015,slope)
    box(rail,x,.208,.265,w+.011,.073,.035)
    box(rail,x,.113,-.328,w+.011,.040,.03)
    lamp(x,.122,.284,w*.48,.016,.006,0x7cf0cb)
  }

  // Preserve both photographic planes, the original sign case centre
  // and the round 0.03 u pole. The pole now ends UNDER the case.
  const mx=metro.boardSide*.95
  const shaft=(r,y,h,col)=>solid(new T.CylinderGeometry(r,r,h,12),col,mx,y,.5)
  shaft(.023,.273,.528,steel)
  shaft(.03,.039,.078,rail)
  shaft(.029,.083,.01,highlight)
  shaft(.03,.539,.032,trim)
  box(rail,mx,.745,.5,.047,.38,1.16)
  for(const side of both){
    box(steel,mx,.745+side*.176,.5,.05,.008,1.159)
    box(steel,mx,.745,.5+side*.571,.05,.329,.016)
  }
  function finish(list){
    const geometry=mergeGeometries(list,false)
    for(const g of list)g.dispose()
    geometry.applyMatrix4(mount)
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    return geometry
  }
  return {shell:finish(parts),glass:finish(windows),lights:finish(lamps)}
}
