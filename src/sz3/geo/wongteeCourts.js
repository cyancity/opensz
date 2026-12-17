// Local metres. Two open cuts share their entire outlines with the terrain mesh.
import { ShapeUtils, Vector2 } from 'three'
import { plane } from './mallMesh.js'
import { plazaAxis } from './metricAxis.js'
import { bridgeSpan, courts, COURT_LEVEL as low } from './wongteeSurvey.js'
import { mallGround as grade } from './wongteeLayout.js'

const trim='#9babae', shadow='#283b41', pearl='#e5e2d9'
export const walkBoundary=[[-130,-424],[117,-424],[117,-235],[77,-235],[77,-224.32],
  [-89,-224.32],[-89,-232],[-130,-232]]

// Only textured pavements need a world-space UV repeat. Untiled roof and
// planter batches retain the default 0/1 corners for upload-time removal.
export function floor(batch,ring,y,color,holes=[],repeat=0) {
  const vectors=points=>points.map(([x,z])=>new Vector2(x,z))
  const outside=vectors(ring),voids=holes.map(vectors)
  const triangles=ShapeUtils.triangulateShape(outside,voids)
  const points=[...outside,...voids.flat()]
  for(const [a,b,c] of triangles){
    const p=[a,c,b].map(i=>[points[i].x,y,points[i].y])
    batch.triangle(...p,color)
    if(!repeat)continue
    for(let i=0;i<3;i++) {
      batch.uv[batch.uv.length-6+i*2]=p[i][0]/repeat
      batch.uv[batch.uv.length-5+i*2]=-p[i][2]/repeat
    }
  }
}

function guard(b,axis,height,d=0,posts=2.45){
  const {length:l,a,yaw}=axis,{box,rect}=plane(...a,yaw)
  box(b.frame,l/2,height+.085,d,l,.17,.23,'#556765')
  box(b.frame,l/2,height+1.232,d,l,.089,.115,trim)
  rect(b.veil,l/2,height+.668,d,l,1.055,'#96dcdc')
  const n=Math.max(1,Math.round(l/posts))
  for(let k=0;k<n;k++)box(b.detail,l*(k+.5)/n,height+.67,d,.065,1.14,.068,trim)
}

// OSM steps have a surveyed slope axis, but neither stair section drawings
// nor current escalator locations. Two flights and the landing are estimated.
function stair(b,[a,e]){
  const axis=plazaAxis(a,e), l=axis.length, w=4.62
  const {box,point}=plane(...a,axis.yaw)
  const fall=grade-low,rise=fall/34,run=.335
  const landing=(l-34*run)/3
  const section=(u,v,y,h)=>{
    box(b.frame,(u+v)/2,(low+y)/2-.123,0,v-u,y-low+.274,w,'#b4b0a3')
    for(const d of [-1,1]){
      const s=d*(w/2-.06)
      const panel=(base,cap,tint,batch)=>batch.quad(point(u,y+base,s),point(v,h+base,s),point(v,h+cap,s),point(u,y+cap,s),tint)
      panel(.015,1.025,'#a8c0bb',b.veil)
      panel(1.025,1.11,shadow,b.frame)
      box(b.detail,u,y+.535,s,.065,1.07,.095,trim)
    }
  }
  for(let i=0;i<=2;i++){
    let u=i*(landing+17*run),y=grade-i*fall/2
    section(u,u+landing,y,y)
    if(i===2)break
    u+=landing
    for(let j=0;j<17;j++){
      const h=y-j*rise
      section(u,u+run,h,h-rise)
      box(b.detail,u+run-.026,h+.011,0,.05,.022,w-.26,'#7b7465')
      u+=run
    }
  }
}

function arcade(b,axis,tiles) {
  const {box,rect}=plane(...axis.a,axis.yaw)
  const l=axis.length, n=Math.round(l/7.4),w=l/n
  rect(b.shell,l/2,(grade+low)/2,-.074,l,grade-low+.04,shadow)
  for(let i=0;i<n;i++){
    const u=(i+.5)*w
    rect(b.faces,u,low+2.28,0,w-.16,4.53,'#c9d4da',tiles['shop'+(i%4)])
    box(b.frame,u-w*.5,low+2.48,.25,.42,5.01,.81,pearl)
    box(b.detail,u,low+2.26,.079,.077,4.51,.12,trim)
  }
  box(b.frame,l/2,grade-.48,.82,l,.71,1.93,'#b9a28a')
  box(b.lighting,l/2,grade-.846,1.39,l,.048,.15,'#ffdea8')
}

function landing(b,c) {
  const {axis,width,guards,pots}=c
  const {box,point}=plane(...axis.a,axis.yaw)
  const deck=(d,t,y)=>{
    const [lo,hi]=bridgeSpan(c,d)
    return point(lo+(hi-lo)*t,y,d)
  }
  const w=width/2
  const corners=(t,y)=>[deck(-w,t,y),deck(w,t,y)]
  const [a,d]=corners(0,grade+.004),[e,f]=corners(1,grade+.004)
  const [A,D]=corners(0,grade-.481),[E,F]=corners(1,grade-.481)
  b.frame.quad(a,d,f,e,'#847f74')
  b.frame.quad(A,E,F,D,'#827f76')
  b.frame.quad(a,e,E,A,'#b7b8b4')
  b.frame.quad(d,D,F,f,'#b7b8b4')
  for(let i=0,n=Math.ceil(axis.length/2.3);i<n;i++){
    const [p,q]=corners((i+.012)/n,grade+.022)
    const [r,s]=corners((i+.988)/n,grade+.022)
    const strip=[p,q,s,r].map(([x,,z])=>[x,z])
    floor(b.ground,strip,grade+.022,i%3?'#f2f0e4':'#e3ded5',[],4)
  }
  for(const sign of [-1,1]){
    const d=sign*1.89
    const [a,e]=bridgeSpan(c,d)
    box(b.frame,(a+e)/2,grade+.026,d,e-a,.013,.148,'#787c76')
    for(let i=1;i<=8;i++){
      const [x,,z]=point(a+(e-a)*i/9,0,d)
      b.frame.pole(x,grade+.025,z,.126,.12,.026,'#4f5354',8)
      b.lighting.pole(x,grade+.051,z,.083,.083,.008,'#ffdfb0',8)
    }
  }
  for(const x of [.27,.71])for(const d of [-1,1]){
    box(b.frame,x*axis.length,(grade+low)/2-.21,d*2.04,.77,grade-low-.36,.68,'#b4b3aa')
  }
  for(const rail of guards)guard(b,rail,grade)
  for(const [x,d] of pots){
    box(b.frame,x,grade+.289,d,.87,.55,.47,shadow)
    box(b.frame,x,grade+.588,d,.921,.096,.515,'#3a4548')
    for(let j=0;j<12;j++){
      const t=x-.338+(j%4)*.225,s=d+(Math.floor(j/4)-1)*.14
      const [px,,pz]=point(t,0,s)
      const h=grade+.658+.061*Math.sin(j*1.83+x)
      b.greens.pole(px,grade+.587,pz,.071,.137,h-grade-.504,j%3?'#345d32':'#689344',5)
      const palette=d>0?['#f8c78b','#ffd670','#fffdca']:['#d26456','#ec665c','#f5c197']
      const col=palette[j%3]
      b.detail.pole(px,h+.06,pz,.043,.079,.065,col,5)
    }
  }
}

export function buildCourts(b,tiles,plant){
  floor(b.ground,walkBoundary,grade,'#eceae4',courts.map(c=>c.wall),4)
  for(const c of courts){
    const {wall,side,halves}=c
    floor(b.ground,wall,low,'#afa89e',[],4)
    for(let i=1;i<wall.length;i++){
      const edge=plazaAxis(wall[i-1],wall[i])
      const {rect,box}=plane(...edge.a,edge.yaw)
      const w=edge.length
      rect(b.shell,w/2,(grade+low)/2,0,w,grade-low+.02,'#8b8377')
      for(let n=1;n<=5;n++)rect(b.frame,w/2,low+.88*n,.027,w,.048,'#756e65')
      for(let x=2.7;x<w;x+=5.45) {
        box(b.frame,x,low+2.78,.094,.36,5.55,.18,'#b8afa3')
        rect(b.lighting,x,low+3.69,.2,.13,.84,'#ffe6b7')
      }
    }
    for(const half of halves)for(const [a,e] of half.rails)guard(b,plazaAxis(a,e),grade)
    landing(b,c)
    for(const s of c.stairs)stair(b,s.p)
    // Lower shop fronts and a single, continuous passage alongside the doors.
    arcade(b,c.facade,tiles)
    const points=c.path
    for(let i=1;i<points.length;i++){
      const p=plazaAxis(points[i-1],points[i])
      plane(...p.a,p.yaw).box(b.frame,p.length/2,low+.006,0,p.length,.022,3.65,'#c5bdac')
    }
    // Extend the 'V' and street-level landings to solid footings below grade.
    for(const [x,z] of (side<0?[[-90.7,-323.44]]:[[76.8,-325.66]])){
      b.frame.box(x,low/2,z,.936,-low+.06,.936,'#a9afaa')
    }
    const groves=side<0?[-271,-283,-295,-304,-346,-359,-373,-387,-396]:
      [-259,-272,-286,-298,-311,-336,-379,-391,-400]
    for(const z of groves){
      const x=side<0?(z===-271?-112.3:-110.7):z<-324?90.6:104
      b.frame.box(x,low+.31,z,5.1,.62,6.9,'#777c74')
      b.frame.box(x,low+.67,z,4.8,.22,6.61,'#47704b')
      plant(b.greens,x,low+.73,z,10.36+1.75*Math.cos(z),x+z,true)
      plant(b.greens,x-side*1.66,low+.73,z+1.77,7.14+.73*Math.sin(z),z,true)
    }
  }
}
