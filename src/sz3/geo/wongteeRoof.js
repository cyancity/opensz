import { plane } from './mallMesh.js'
import { plazaAxis } from './metricAxis.js'
import { roofWalks } from './wongteeSurvey.js'
import { floor } from './wongteeCourts.js'
import { mallPath } from './wongteeLayout.js'
import { PLAZA_BRIDGES } from './centralPlazaLayout.js'

const chalk='#deded7',steel='#acb4b2',dark='#28333c'
const deck=10.755

// Arch segments are shared on both sides of a rib to avoid slivers.
function canopy(b){
  const n=28
  const row=i=>{
    const u=i/n*2-1,x=-6.4+u*54.4
    return [
      [x,15.46+.61*(1-u*u),-340.9-1.02*u],
      [x,16.97-.28*u*u,-329.6-1.02*u],
      [x,15.13+.46*(1-u*u),-316.9-8.1*u*u-1.02*u],
    ]
  }
  const lower=(p,v)=>[p[0],p[1]-v,p[2]]
  for(let i=0;i<n;i++){
    const a=row(i),d=row(i+1)
    for(let j=0;j<2;j++){
      b.shell.quad(a[j],a[j+1],d[j+1],d[j],i%2?'#eeefec':'#dde4e7')
      const p=a[j].map((v,k)=>v+(k===1?.045:k===0?.13:0))
      const q=a[j+1].map((v,k)=>v+(k===1?.045:k===0?.13:0))
      b.detail.quad(a[j],a[j+1],q,p,'#ccd4d9')
    }
    for(const j of [0,2]){
      b.frame.quad(a[j],d[j],lower(d[j],.29),lower(a[j],.29),steel)
      b.lighting.quad(lower(a[j],.29),lower(d[j],.29),lower(d[j],.35),lower(a[j],.35),'#ffe9ca')
    }
    if(i%4===0)for(const j of [0,2]){
      const [x,y,z]=a[j]
      b.frame.pole(x,deck,z+(1-j)*1.5,.194,.145,y-deck+.06,steel,8)
    }
  }
  for(const x of [-14,1.6]){
    b.glass.box(x,12.77,-325,11.4,3.97,12.8,'#577888')
    b.frame.box(x,14.96,-325,12,.47,13.3,chalk)
    for(let k=-3;k<=3;k++)b.detail.box(x+1.77*k,12.73,-318.46,.085,3.92,.126,steel)
  }
}

function oval(b){
  const n=40
  const at=(i,r,y)=>{
    const a=2*Math.PI*i/n
    return [-5.96+Math.sin(a)*r*8.42,y,-287.89+Math.cos(a)*r*13.56]
  }
  for(let i=0;i<n;i++){
    b.frame.quad(at(i,1,deck),at(i+1,1,deck),at(i+1,1,11.56),at(i,1,11.56),dark)
    b.frame.quad(at(i,1,11.56),at(i+1,1,11.56),at(i+1,.85,11.96),at(i,.85,11.96),dark)
    b.glass.triangle(at(i,.85,11.96),at(i+1,.85,11.96),at(i,0,12.009),i%8<4?'#668798':'#6a8c9c')
  }
  for(let d=-5;d<=5;d++){
    const u=d/6,l=Math.sqrt(1-u*u)
    b.detail.box(-5.96+u*7.16,12.025,-287.89,.078,.056,23.05*l,steel)
    b.detail.box(-5.96,12.059,-287.89+u*11.52,14.29*l,.064,.071,steel)
  }
}

// Street-facing flanks in W-A1. The fronts follow the two inclined ends
// of way 193921211. Both hipped skylights stay clear of the V-level paths.
function wingRoofs(b){
  const outlines=[
    [[-84.47,-233.56],[-59.63,-240.63],[-84.91,-257.41],[-59.89,-257.31]],
    [[49.56,-241.41],[73.06,-235.75],[49.37,-257.4],[72.78,-257.81]],
  ]
  for(const [a,e,c,d] of outlines){
    const at=(u,v,h)=>{
      const lerp=k=>((1-u)*a[k]+u*e[k])*(1-v)+((1-u)*c[k]+u*d[k])*v
      return [lerp(0),h,lerp(1)]
    }
    const ring=[[0,0],[1,0],[1,1],[0,1]]
    for(let i=0;i<4;i++){
      const p=ring[i],q=ring[(i+1)%4]
      const A=at(...p,deck),B=at(...q,deck),C=at(...q,12.17),D=at(...p,12.17)
      b.glass.quad(A,B,C,D,'#365964')
      b.frame.quad(D,C,at(...q,12.52),at(...p,12.52),steel)
      const n=i%2?9:11
      for(let j=0;j<n;j++){
        const t=j/n,[x,,z]=at(p[0]*(1-t)+q[0]*t,p[1]*(1-t)+q[1]*t,0)
        b.detail.box(x,11.55,z,.137,1.57,.137,steel)
      }
    }
    const rows=[0,.54,.77,1]
    const ridge=v=>v<.54?12.53+1.53*v:13.3562-(v-.54)*2.01
    for(let j=0;j<3;j++){
      const p=rows[j],q=rows[j+1],h=ridge(p),k=ridge(q)
      const point=(t,v,r)=>at(t,v,r+.044)
      b.glass.quad(at(0,p,h),at(1,p,h),at(1,q,k),at(0,q,k),j===0?'#a4b6b9':'#59737e')
      for(let i=0;i<=10;i++){
        const u=i/10
        b.frame.quad(point(u-.004,p,h),point(u+.004,p,h),point(u+.004,q,k),point(u-.004,q,k),i===0||i===10?dark:chalk)
      }
      for(let i=1;i<=4;i++){
        const t=p+(q-p)*i/4
        b.detail.quad(at(0,t-.006,ridge(t)+.026),at(1,t-.006,ridge(t)+.026),
          at(1,t+.006,ridge(t)+.026),at(0,t+.006,ridge(t)+.026),i===4?steel:chalk)
      }
      for(const t of [0,1]){
        b.frame.quad(at(t,p,12.41),at(t,q,12.41),at(t,q,k),at(t,p,h),steel)
      }
    }
  }
}

// The first bays over the two south thresholds belong to the gallery.
// Nothing is added beyond the mall plot or below the bridge deck.
function galleryHeads(b){
  for(const link of PLAZA_BRIDGES){
    if(link.leg!==1)continue
    const {at,rails:r}=link,w=r+.14,y=link.deck
    const profile=(u,v,h)=>at(u,y+h,v)
    const length=14.4
    for(let i=0;i<5;i++){
      const u=length*i/4
      const [x,h,z]=profile(u,0,3.63)
      b.frame.box(x,h,z,.11,.115,w*2+.14,steel,link.yaw)
      for(const d of [-1,1]){
        const [a,base,c]=profile(u,d*r,1.19)
        b.frame.box(a,base+1.22,c,.106,2.44,.135,steel,link.yaw)
      }
    }
    for(const d of [-1,1]){
      const edge=(v,h)=>[profile(0,v,h),profile(length,v,h)]
      const band=(batch,v,lo,hi,tint)=>{
        const [a,c]=edge(v,lo),[d,e]=edge(v,hi)
        batch.quad(a,c,e,d,tint)
      }
      band(b.frame,d*w,3.29,3.73,chalk)
      band(b.lighting,d*(w+.015),3.34,3.401,'#ffeac2')
      const [a,c]=edge(d*.037,3.72),[p,q]=edge(d*w,3.667)
      b.veil.quad(a,c,q,p,'#8caab5')
    }
  }
}

export function roofGarden(b,plant,palm){
  floor(b.shell,mallPath,deck,'#bdbaa9')
  // The OSM walking lines go around the skylight, not through the roof gardens.
  for(const [id,path] of roofWalks)for(let i=1;i<path.length;i++){
    const edge=plazaAxis(path[i-1],path[i])
    const w=id===775171601||id===775171604?5.2:3.3
    plane(...edge.a,edge.yaw).box(b.frame,edge.length/2,deck+.011+(id%7)*.002+i*.001,0,edge.length,.023,w,'#e1d9c8')
  }
  for(const side of [-1,1]){
    const x=-6+side*34
    // Terraces above the covered side galleries, with stepped lawn plots.
    for(const [cx,z,w,d] of [[x,-278,23,14],[x+side*3.4,-294,16.2,16.72],[x+side*2,-310.5,27,12]]){
      b.glass.box(cx,12.18,z,w,2.82,d,'#4f7079')
      b.frame.box(cx,13.74,z,w+.63,.37,d+.53,chalk)
      b.greens.box(cx,14,z,w-.39,.28,d-.39,z===-294?'#547638':'#688849')
      for(const sign of [-1,1]){
        b.frame.box(cx+sign*w/2,14.083,z,.32,.28,d+.28,chalk)
        b.frame.box(cx,14.083,z+sign*d/2,w-.3,.28,.33,chalk)
      }
      const count=z===-294?2:3,ventX=cx+side*.076*w
      b.frame.box(ventX,14.33,z-.71,count*2+.5,.49,3.1,'#4a5356')
      for(let i=0;i<count;i++){
        const x=ventX+(i-(count-1)/2)*2.06
        b.frame.box(x,14.76,z-.72,1.87,.55,2.27,steel)
        b.detail.pole(x,15.012,z-.72,.66,.64,.086,dark,8)
      }
      b.frame.box(cx-side*w*.37,14.408,z-d*.19,1.72,.55,d*.43,'#405253')
      for(let i=-2;i<=2;i++)b.detail.box(cx-side*w*.37,14.69,z-d*.19+i*d*.082,1.74,.083,.083,steel)
      for(let i=0;i<5;i++)b.detail.box(cx+(i-2)*w/5,12.19,z+d/2+.056,.13,2.81,.136,steel)
    }
    for(let k=0;k<=5;k++){
      const z=-268-8.5*k
      palm(b.greens,-6+side*(k===0?9:15.07),deck,z,5.1+Math.sin(k)*.54,k+side)
    }
    for(let k=0;k<12;k++){
      const z=-264-k*11.65
      if(Math.abs(z+324)<7.6)continue
      const x=-6+side*68.3
      b.frame.box(x,10.977,z,9.35,.426,10.14,'#638054')
      plant(b.greens,x,11.13,z,6.54+.84*Math.sin(k+side),k+side,true)
      plant(b.greens,x+side*4.53,deck,z-3.44,8.27+1.44*Math.sin(k*7+side),k*2+side,true)
    }
    for(let k=0;k<3;k++){
      const x=-6+side*38
      const z=-350-18.6*k
      b.frame.box(x,11.12,z,22.58,.72,17.7,'#66864a')
      plant(b.greens,x,11.44,z,5.91+k*.47,k+.343,true)
    }
  }
  wingRoofs(b)
  galleryHeads(b)
  oval(b)
  canopy(b)
  // Rear lightwell, behind the white event canopy in the September 2025 aerial.
  b.glass.box(-6,11.31,-376,47,1.09,26,'#577687')
  for(let i=0;i<=18;i++)b.frame.box(-29.5+47*i/18,11.98,-376,.095,.28,26,steel)
  for(let i=0;i<=9;i++)b.frame.box(-6,12.02,-389+26*i/9,47,.21,.071,steel)
  b.frame.box(-6,12.15,-376,2,.32,26,'#d3d1c8')
}
