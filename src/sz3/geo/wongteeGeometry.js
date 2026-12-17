import { Batch, plane } from './mallMesh.js'
import { plazaAxis } from './metricAxis.js'
import { hotelTrees, mallPath, mallGround as grade, stoneBedHeight } from './wongteeLayout.js'
import { courts, forecourtLamps, forecourtPalms, southArc, stoneBeds } from './wongteeSurvey.js'
import { buildCourts, floor } from './wongteeCourts.js'
import { roofGarden } from './wongteeRoof.js'
import { PLAZA_BRIDGES } from './centralPlazaLayout.js'

const dark='#29313a',bronze='#997261',steel='#9aacae',chalk='#deddd7',warm='#ffe5ae'
const leaves=['#284b39','#356444','#47784c','#508454','#659550','#709c54']
// 小叶榕分枝和外圈冠片。相邻冠片共享环线，避免原来扇形尖顶之间漏出天空。
function crown(b,x,y,z,r,h,seed,tint,sides=7){
  const layer=(dy,s,offset)=>Array.from({length:sides},(_,i)=>{
    const a=seed+(i+offset)*Math.PI*2/sides
    const d=r*s*(1+Math.cos(seed*3+i*7)*.09)
    return [x+Math.sin(a)*d,y+h*(dy+Math.sin(i*2+seed)*.087),z+Math.cos(a)*d]
  })
  const lo=layer(-.56,.78,0),mid=layer(.06,1,.28),hi=layer(.66,.71,.42)
  for(let i=0;i<sides;i++){
    const j=(i+1)%sides
    b.triangle(lo[j],lo[i],[x,y-h*.9,z],leaves[0])
    b.quad(lo[i],lo[j],mid[j],mid[i],leaves[tint%3])
    b.quad(mid[i],mid[j],hi[j],hi[i],leaves[(tint+1)%4+1])
    b.triangle(hi[i],hi[j],[x,y+h,z],leaves[4+tint%2])
  }
}
export function tree(b,x,y,z,h,seed,roof=false){
  const r=roof?.13:.2,s=h/7
  b.pole(x,y,z,r*1.45,r*.76,h*.78,'#70513a',8)
  b.pole(x,y,z,r*2.24,r*1.16,.47,'#6c513e',8)
  const branchStart=b.p.length
  for(let n=0;n<(roof?5:9);n++){
    const a=seed+n*2.39,t=s*(1.58+.36*Math.sin(seed+n)),dy=y+h*(.64+.14*Math.sin(n*4))
    const bx=x+Math.sin(a)*t,bz=z+Math.cos(a)*t
    const m=plane(x,z,a-Math.PI/2)
    m.bar(b,0,y+h*.35,t,dy,0,r*1.04,'#715944')
    m.bar(b,0,y+h*.35,t,dy,.026,r*.64,'#826749')
    crown(b,bx,dy,bz,1.57*s,1.36*s,a,n,roof?5:7)
  }
  crown(b,x,y+h*.854,z,1.94*s,1.57*s,seed,3)
  // 四季雨棚西北角，仅收短这棵树朝南的枝叶，保留树干和同批次的其他树。
  const [cornerX,cornerZ]=hotelTrees[1]
  if(x===cornerX && z===cornerZ){
    for(let k=branchStart;k<b.p.length;k+=3){
      if(b.p[k+1]>2 && b.p[k+2]>z)b.p[k+2]=z+(b.p[k+2]-z)*.55
    }
  }
}


// Feather palms, split fronds and a shadowed, ringed trunk. All triangles
// share the existing leaf batch. No billboard textures or crossed sprites.
function palm(b,x,y,z,h,seed){
  const a=h/6,top=y+h*.81
  b.pole(x,y,z,.235*a,.146*a,h*.81,'#80644e',8)
  for(let k=0;k<7;k++) {
    const r=(.23-.01*k)*a
    b.pole(x,y+(.21+.43*k)*a,z,r+.012,r,.081*a,'#533e31',7)
  }
  b.pole(x,top-.42*a,z,.24*a,.34*a,.55*a,'#54472b',7)
  for(let i=0;i<24;i++){
    const az=seed+i*2.4,s=Math.sin(az),c=Math.cos(az),rise=(i%3)*.62-.74
    const l=(2.55+.26*Math.sin(az)-.46*rise)*a
    const tint=['#335d36','#376c42','#587f41','#466938','#65914e','#85a44e'][i%6]
    const p=(t,w=0,drop=0)=>[x+s*l*t+c*w,top+a*(3.5*t*(1-t)+rise*t-drop),z+c*l*t-s*w]
    for(let j=0;j<4;j++) {
      const u=j*.25,v=u+.25
      const w=t=>a*(.027+.31*Math.sin(Math.PI*t))
      for(const d of [-1,1]){
        b.quad(p(u),p(v),p(v,d*w(v),.18),p(u,d*w(u),.12),tint)
        if(j<3)b.triangle(p(u+.08),p(v+.11,d*w(v)*1.37,.32),p(v-.035),d>0?tint:leaves[i%4])
      }
    }
  }
}

// Slice the coping at each V-level threshold. The approach crosses two
// different facade edges at each of the south and side bridge endpoints.
function coping(b,edge,box) {
  const w=edge.length
  let spans=[[0,w]]
  for(const bridge of PLAZA_BRIDGES) {
    if(bridge.leg===2)continue
    const [x,z]=bridge.split?bridge.b:bridge.a
    const dx=edge.a[0]-x,dz=edge.a[1]-z
    const slope=bridge.u*edge.v-bridge.v*edge.u
    if(Math.abs(slope)<.25)continue
    const center=(bridge.v*dx-bridge.u*dz)/slope
    const radius=(bridge.width*.5+.096)/Math.abs(slope)
    if(center+radius<0||center-radius>w)continue
    const gap=(dx+center*edge.u)*bridge.u+(dz+center*edge.v)*bridge.v
    if(Math.abs(gap)>1.35)continue
    spans=spans.flatMap(([a,e])=>[[a,Math.min(e,center-radius)],[Math.max(a,center+radius),e]])
      .filter(([a,e])=>e-a>.11)
  }
  for(const [a,e] of spans){
    box(b.frame,(a+e)*.5,10.72,.072,e-a,.25,.44,chalk)
    box(b.frame,(a+e)*.5,11.10,-.086,e-a,.52,.21,steel)
  }
}

function shops(b,id,tiles){
  // Reversed perimeter gives an outward local +Z even on the two concave wings.
  const e=plazaAxis(mallPath[(id+1)%mallPath.length],mallPath[id])
  const {box,rect}=plane(...e.a,e.yaw),w=e.length
  const arc=id>=7&&id<16
  const wing=id===4||id===5||id===17||id===18
  const side=id<4||id===19||id===20||id===21||id===22
  const door=(id>=10&&id<=12)||id===26||id===27||id===1||id===21
  const color=['#986e5e','#9b7061','#946856','#a37864']
  const n=Math.max(1,Math.round(w/(wing?3.6:6.6))),bay=w/n
  rect(b.shell,w/2,5.38,-.085,w,10.76,dark)
  box(b.frame,w/2,.433,.017,w,.17,.143,'#505558')
  for(let i=0;i<n;i++){
    const u=bay*(i+.5)
    const brand=side?(id+Math.floor(i/2))%4:(id+i)%4
    const j=door?'entry':id===14?'shop2':(side?'front':'shop')+brand
    if(wing) {
      rect(b.glass,u,5.55,.031,bay-.06,10.41,['#5e8086','#759899','#679397','#779392'][i%4])
      box(b.frame,u-bay/2,5.46,.18,.14,10.32,.45,steel)
      for(let k=1;k<4;k++)box(b.detail,u,2.593*k,.112,bay,.047,.095,steel)
      continue
    }
    rect(b.faces,u,2.62,.012,bay-.013,4.36,'#ffffff',tiles[j])
    const parts=Math.max(1,Math.round(bay/1.64))
    for(let k=0;k<parts;k++){
      const t=bay*i+bay*k/parts
      box(b.detail,t,2.63,.068,.079,4.44,.12,dark)
      if(door&&k%2)for(const d of [-1,1])box(b.detail,t+d*.106,1.56,.14,.036,.98,.054,'#d2b991')
    }
    box(b.detail,u,3.77,.068,bay,.051,.093,bronze)
    if(!arc){
      rect(b.frame,u,7.83,.075,bay-.02,5.86,color[(i+id)%4])
      for(let k=1;k<6;k++)rect(b.detail,u,4.91+.97*k,.102,bay,.045,'#705249')
      if(side&&bay>3.5){
        const bays=Math.min(2,n-i)
        if(i%2===0){
          box(b.frame,u+bay*(bays-1)/2,6.11,.181,bay*bays-.19,2.59,.23,'#e0dacf')
          rect(b.faces,u+bay*(bays-1)/2,6.11,.319,bay*bays-.39,2.37,'#fffdf5',tiles['band'+brand])
        }
      }else if(bay>5.1&&i%3!==1){
        box(b.frame,u,6.2,.178,bay-.08,2.38,.21,dark)
        rect(b.faces,u,6.2,.304,bay-.26,2.23,'#f6ede0',tiles[(i+id)%2?'poster':'district'])
      }
      box(b.frame,u-bay/2,4.07,.156,side?.353:.264,7.65,.31,side?'#deded8':'#85756b')
    }
    if(side&&bay>2){
      box(b.frame,u,4.877,.86,bay-.08,.15,1.93,steel)
      box(b.lighting,u,4.79,1.65,bay-.1,.035,.061,warm)
    }
  }
  if(!arc){
    coping(b,e,box)
    box(b.lighting,w/2,10.602,.316,w,.067,.05,warm)
  } else {
    // Recessed shopfronts under the arc. Mechanical frames stay in shadow.
    box(b.frame,w/2,4.99,.11,w,.34,.51,dark)
    box(b.lighting,w/2,4.838,.369,w,.057,.05,warm)
  }
}

// Stitch adjacent panels directly and distribute pixels by arc length. A
// single continuous image follows the recess, even on short perimeter edges.
function southFront(b,tiles){
  const edges=southArc.slice(1).map((p,i)=>plazaAxis(southArc[i],p))
  const length=edges.reduce((v,e)=>v+e.length,0)
  const [u0,v0,u1,v1]=tiles.ribbon||[0,0,1,1]
  let t=0
  const project=(i,h,d)=>{
    const [x,z]=southArc[i]
    const e=edges[Math.min(i,edges.length-1)]
    return [x-d*e.v,h,z+d*e.u]
  }
  for(let i=0;i<edges.length;i++){
    const l=edges[i].length,du=(u1-u0)/length
    const panel=(dst,y,h,d,color,uv)=>dst.quad(project(i,y,d),project(i+1,y,d),project(i+1,y+h,d),project(i,y+h,d),color,uv)
    const cap=(dst,y,color,a,z)=>dst.quad(project(i,y,a),project(i+1,y,a),project(i+1,y,z),project(i,y,z),color)
    panel(b.frame,4.9,6.3,1.09,'#383a40')
    panel(b.faces,5.28,5.55,1.132,'#fffaf4',[u0+t*du,v0,u0+(t+l)*du,v1])
    panel(b.lighting,5.174,.044,1.149,'#ffe3b9')
    panel(b.frame,11.095,.17,1.148,steel)
    cap(b.frame,11.254,'#7a8081',-1.49,1.15)
    cap(b.shell,4.906,'#3b3839',-1.23,1.09)
    for(const d of [-.74,.36])cap(b.lighting,4.878,warm,d,d+.044)
    if(i%4===2){
      const [x,,z]=project(i,4.9,-.02)
      b.detail.pole(x,4.79,z,.104,.1,.106,warm,7)
    }
    t+=l
  }
  for(const [i,d] of [[0,-1],[edges.length,1]]){
    b.frame.quad(project(i,4.9,-1.41),project(i,4.9,1.15),project(i,11.255,1.15),project(i,11.255,-1.41),bronze)
    const [x,,z]=project(i,0,.88)
    const corner=plane(x,z,d*.56)
    corner.box(b.frame,0,7.89,0,1.14,6.72,.96,bronze)
    corner.box(b.lighting,0,7.94,.496,.053,6.14,.045,warm)
  }
  const sign=plane(-5.32,-247.99,.018)
  sign.box(b.frame,0,4.051,.14,4.3,1.33,.33,dark)
  sign.rect(b.faces,0,4.067,.351,4.11,1.207,'#ffffff',tiles.guide)
  for(const x of [-36,-31,-26,-21,-16,-11,-6,-1,4,9,14,19,24]){
    const z=-251.1+.0091*(x+6)**2
    tree(b.greens,x,10.8,z,3.3+.41*Math.cos(x),x*.82,true)
  }
}

function sideEntrance(b,anchor,yaw,tiles){
  const {rect,box}=plane(...anchor,yaw)
  box(b.frame,0,8.96,.37,18.45,3.07,.61,'#966757')
  rect(b.faces,0,8.983,.728,11.46,2.78,'#fffcf0',tiles.name)
  box(b.lighting,0,7.421,.684,18.37,.067,.074,warm)
  box(b.frame,0,5.98,.55,10.24,2.41,.14,'#252e37')
  for(const d of [-1,1]){
    box(b.frame,d*4.44,2.67,.23,.53,4.77,.74,dark)
    box(b.lighting,d*4.44,2.51,.637,.072,3.44,.056,warm)
  }
  for(let i=-1;i<2;i++){
    rect(b.faces,i*2.74,2.62,.452,2.716,4.34,'#f8f8fa',tiles.entry)
    box(b.detail,i*2.74,2.64,.502,.098,4.5,.14,dark)
    for(const d of [-1,1])box(b.detail,i*2.74+d*.144,1.61,.639,.041,.931,.133,bronze)
  }
  for(let i=-16;i<=16;i++)box(b.detail,i*.291,5.965,.674,.064,2.21,.14,'#505253')
  box(b.lighting,0,4.901,.749,8.27,.061,.067,warm)
}

// The real forecourt has shallow stair nosings. Ground is shared with the
// surrounding level sidewalk; use inset stone strips within shoe tolerance.
function forecourt(b) {
  for(let i=0;i<5;i++){
    const w=50.6-i*3.49,z=-230.71-i*.62
    b.frame.box(-5,grade+.009,z,w,.018,.61,i%2?'#a6a197':'#b5b1a7')
    b.frame.box(-5,grade+.027,z+.263,w,.034,.087,'#646159')
    const joints=2*Math.round(w*.32)
    for(let j=1;j<joints;j++)b.detail.box(-5-w/2+j*w/joints,grade+.022,z,.017,.008,.598,'#858178')
  }
  for(let i=-12;i<=12;i++){
    const x=-5+i*6.07
    b.frame.box(x,grade+.004,-227.15,.049,.006,5.21,'#98948b')
    b.frame.box(x,grade+.003,-239.76,.053,.005,9.53,'#a29e95')
  }
  // Two black, folded stone edges with inset point lights and clustered palms.
  for(const bed of stoneBeds){
    floor(b.frame,bed,grade+stoneBedHeight,'#434847')
    for(let i=0;i<bed.length;i++){
      const edge=plazaAxis(bed[i],bed[(i+1)%bed.length])
      const {box}=plane(...edge.a,edge.yaw)
      const w=edge.length
      box(b.frame,w/2,grade+.31,0,w,.603,.138,'#303535')
      box(b.frame,w/2,grade+.654,0,w+.061,.13,.301,'#575e5d')
      box(b.frame,w/2,grade+.178,0,w+.04,.119,.389,'#454a4d')
      box(b.frame,w/2,grade+.527,0,w+.036,.057,.228,'#727d82')
      for(let q=0,n=Math.round(w/2.2);q<n;q++){
        const x=w*(q+.5)/n
        box(b.lighting,x,grade+.24,0,.224,.09,.235,warm)
      }
    }
    for(const i of [0,2,4,6]){
      const [x,z]=bed[i]
      b.frame.pole(x,grade+.699,z,.097,.08,.159,'#3c4242',6)
      const y=grade+.858
      b.lighting.pole(x,y,z,.083,.166,.129,'#ffefd0',8)
      b.lighting.pole(x,y+.129,z,.166,.104,.124,'#fff6e0',8)
    }
    const d=Math.sign(bed[0][0]+5)
    for(let i=0;i<5;i++){
      const x=-5+d*(21.9+i*2.4)
      crown(b.greens,x,grade+.955,-233.13,1.33,.68,i,d+1,7)
      crown(b.greens,x+.47,grade+1.033,-232.41,.858,.584,i+4,i%3,6)
    }
  }
  for(const [x,z,h] of forecourtPalms){
    const inner=z< -231,y=inner?grade+.724:grade
    if(!inner) {
      b.frame.box(x,y+.118,z,1.91,.243,1.86,'#9f9b92')
      b.frame.box(x,y+.251,z,1.65,.053,1.61,'#527243')
    }
    palm(b.greens,x,y,z,h,x*.51)
  }
  for(const [x,z] of forecourtLamps){
    b.frame.pole(x,grade,z,.138,.076,5.37,'#3d4a4e',8)
    b.frame.pole(x,grade,z,.192,.156,.54,'#4b5354',8)
    b.frame.pole(x,5.685,z,.36,.238,.192,'#485055',8)
    b.lighting.pole(x,5.57,z,.23,.345,.118,warm,8)
  }
  // Flush paving route at the existing mall approach, following the mapped entrance.
  const edge=plazaAxis([-5.7,-229.7],[-6,-248.6])
  const {box}=plane(...edge.a,edge.yaw)
  for(let i=0;i<7;i++)for(let j=-2;j<=2;j++){
    box(b.frame,4.36+(i+.5)*2.035,grade+.013,j*1.126,2.008,.025,1.107,(i+j)%3?'#b1aa9c':'#a6a298')
  }
}

export function wongteeGeometry(tiles={}){
  const batches=Object.fromEntries(['shell','frame','glass','faces','detail','lighting','greens','ground','veil'].map(k=>[k,new Batch()]))
  buildCourts(batches,tiles,tree)
  for(let i=0;i<mallPath.length;i++)shops(batches,i,tiles)
  southFront(batches,tiles)
  for(const c of courts)sideEntrance(batches,c.bridge[1],c.facade.yaw,tiles)
  roofGarden(batches,tree,palm)
  forecourt(batches)
  return Object.fromEntries(Object.entries(batches).map(([key,b])=>[key,b.bake()]))
}
