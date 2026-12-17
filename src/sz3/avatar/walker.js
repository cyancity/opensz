import * as T from 'three'
import { Sculpt, tint } from './modeling.js'
import { commuterItems } from './ambience/items.js'

// LOD 0 is a distant, rounded silhouette. LOD 1 adds a shaped face and
// clothing. LOD 2 reuses the main character's facial artwork and has
// separate joints for wrists, heels and knees. All dimensions are cm.
const skin=0, shirt=1, pants=2, hair=3, shoes=4, fixed=5, portrait=6
// Optional shapes live in the same vertex buffer as the base commuter.
// The shader collapses unused shapes without splitting the render batch.
const bag=7,tail=8,spectacles=9,cap=10,bob=11,insert=12
const ivory=0xeee7d8, ink=0x243043, brass=0xe1b46c
const tau=Math.PI*2, sides=[-1,1]
const white=0xffffff
export const WALKER_SKIN='#f5cdb1'

// Medium distance keeps the grip and the original item slots. Share the
// corners and spend the face's sub-pixel eye/nose facets on these 48 triangles.
function simpleItems(g,width,select){
  const hand=23.63*width
  function box(x,r,y0,y1,z0,z1,front,back,part){
    const i=g.xyz.length/3
    g.grid(4,2,(row,_,col)=>{
      const outside=col<2
      g.v(x+(col===1||col===2?r:-r),row?y1:y0,outside?z1:z0,outside?front:back,part)
    })
    g.caps(i,4,2)
  }
  select(13)
  box(-hand+2.7,3.73,70.5,85.9,5.4,6.48,0x174455,0xbbe6ed,5)
  select(14)
  const x=-hand+4.85
  g.loft([[70.7,3.14,3.14,x,4.2],[84.9,4.44,4.44,x,4.2],[86.1,4.6,4.6,x,4.2]],
    0xd68c45,5,4,q=>{if(q.y>85)q.color=0xfff1d6})
  select(15)
  box(hand+2.5,5.1,46.4,69.4,-6.8,14.9,0xb76043,0xf0cf91,6)
  for(const side of [-1,1]){
    g.grid(2,2,(top,u)=>{
      const end=side*(u*2-1)
      g.v(hand+(top?.61:2.5)+side*.3,top?79:69.4,4+end*(top?.58:7.75),0x714334,6)
    },false)
  }
}

export function walkerGeometry(lod=2,female=false,withItems=true){
  const near=lod===2, mid=lod>0
  const g=new Sculpt(), slots=[],parts=[]
  const push=g.v.bind(g)
  let slot=shirt, uvOffset=0,optional=false
  const faceUV=[]
  g.v=(x,y,z,c,part,k)=>{
    slots.push(optional?bag:slot)
    parts.push(part)
    return push(x,y,z,c,0,k)
  }
  const bodyWidth=female?.9:1
  const n=near?14:mid?9:6
  const loft=(id,profile,color=white,part=0,sides=n,shape=null)=>{
    slot=id
    g.loft(profile,color,part,sides,shape)
  }
  const line=(id,path,r,color=white,part=0,n=5,steps=1,axis=[0,0,1])=>{
    slot=id
    g.tube(path,color,part,r,n,axis,steps)
  }
  const sphere=(id,x,y,z,rx,ry,rz,col=white,part=0,w=7,h=4)=>{
    slot=id
    g.oval(x,y,z,rx,ry,rz,col,part,w,h)
  }
  // Shirt, tapered waist, shoulders and shirt tails.
  const chest=20.7*bodyWidth
  const waist=female?15.72:18.51
  const body=near?[
    [92.94,19.1,13.07,0,0,.79,.72],[95,19.29,13.36,0,0,.81,.84],
    [98,19.63,13.43,0,0,.78,1.02],[102,19.02,12.99,0,0,.83,.92],
    [109,waist+.82,12.3,0,0,.85],[116,waist,12.11],[131,chest,13.8,0,.29,.89],
    [141.4,chest+.24,12.1],[145.7,chest,10.26],[148.3,13.1*bodyWidth,8.73],[150.1,6.13,5.51],
  ]:mid?[[94,18.8,12.03],[99,19.1,13.53],[115,waist,12.3],[135,chest,13.5],[145,chest,10.71],[150,6.24,5.37]]:
    [[94,18.6,12.84],[112,waist,12.31],[141,chest,12.34],[150,7,5.44]]
  loft(shirt,body,white,0,n,(q,a,x,z,i)=>{
    q.light*=1-.11*x*x
    if(q.y>142)q.y-=1.68*x*x
    if(near&&i>=2&&i<=4)q.y+=1.13*Math.sin(3*a+i)
  })
  if (mid) {
    loft(pants,[[85.91,8.66,4.28],[90,15.5,7.59],[95.24,16.71,9.53]],tint(white,.88),0,n)
    loft(skin,[[146,5.81,5.64,0,0,1,.91],[154.79,female?4.52:4.91,5.01,0,.88,1,.47],[160.18,5.39,5.22,0,.41,1,.52]],white,0,near?10:7)
  }
  if(near){
    loft(shirt,[[148.1,7.41,7.73],[150.69,7.12,6.27]],tint(white,.66),0,14)
    slot=insert
    g.grid(2,5,(r,u)=>{
      const [w,y,z]=[[.14,120,13.41],[2.47,131.1,14.31],[4.06,141.3,12.54],
        [5.76,145.2,10.68],[6.31,148.1,8.14]][r]
      g.v(w*(2*u-1),y,z,ivory,0)
    },false)
    line(fixed,[[0,94.4,13.47],[0,98.3,13.54],[0,115.12,12.34],[0,130.91,14.29],[0,141.62,12.33],[0,146.03,10.37]],
      .13,ivory)
    for(const side of sides) {
      line(shirt,[[side*6.46,148.21,6.81,.8],[side*5.54,145.59,10.41,1.64],
        [side*.24,136.26,13.49,.36]],.66,tint(white,.62),0,6)
      line(shirt,[[side*14.97,102,9],[side*9.34,113,10.35]],.43,tint(white,.6))
    }
    optional=true
    line(fixed,[[-11.43,147.29,7.45],[-8.41,137.32,13.11],[.41,123.54,14.01],[12.91,109.23,10.66],
      [18.31,107.34,5.64],[19.14,106.27,-5.39],[14.81,106.07,-13.19]].map(([x,y,z])=>[x,y,z,1.63,.46]),1.62,ink,0,6,2)
    line(fixed,[[-10.26,143.17,10.56],[-11.62,148.1,5.16],[-12.21,148.41,-3.7],[-10.57,143.46,-10.76],
      [-3.71,128.91,-14.42],[2,118.52,-14.17]].map(([x,y,z])=>[x,y,z,1.67,.48]),1.7,ink,0,6,2)
    loft(fixed,[[104.43,9.91,2.19,4.56,-15,.63],[106,12.28,4.17,4.56,-15,.6],
      [118.83,12.28,4.24,4.56,-15,.58],[121.06,10.19,2.17,4.56,-15,.57]],ink,0,12,(q)=>{q.y-=q.x*.19})
    line(fixed,[[-5.43,117.15,-18.82],[4.26,115.46,-19.53],[14.66,113.43,-19.02]],.24,brass)
    sphere(fixed,8.12,111.57,-19.28,2.68,1.43,.39,ivory)
    optional=false
  } else if (mid) {
    optional=true
    loft(fixed,[[104.66,10.81,3.21,4.56,-14.46,.61],[119.57,11.25,3.24,4.56,-14.44,.61]],ink,0,7,(q)=>{q.y-=q.x*.19})
    line(fixed,[[-11.27,146.14,8.46],[-3.84,132.48,14.54],[8.5,116.32,13.42],[16.79,107.93,7.17]],1.21,ink,0,4)
    optional=false
  }
  // Continuous elbow and knee rings. Lower rings use the next joint in
  // the shader, avoiding the blocky silhouette of independent rigid limbs.
  for (const side of sides){
    const arm=side<0?1:2, leg=arm+2, elbow=arm+4, shin=leg+4, ankle=leg+6
    const ax=side*23.63*bodyWidth, x=side*9.59
    const limbN=near?9:mid?7:5
    const armRows=near?[
      [101,4.86,5.25,ax,1.12,1,.71],[104,5.22,5.72,ax,1.06],[106,6.13,6.52,ax,.72],
      [109,5.71,6.19,ax,.61,1,.89],[113,6.09,6.61,ax,.11],[119,6.07,6.87,ax],
      [120,6.15,7.04,ax],
      [132,7,7.57,ax-1.19*side],[141,7.41,7.95,ax-2.17*side],[145,6.15,6.71,ax-3.12*side],
      [147,3.27,3.73,ax-4.93*side],
    ]:mid?[[99,5.1,5.68,ax,.41],[107.2,6.18,6.28,ax,.37],[113,5.8,6.53,ax],[120,6.13,6.86,ax],
      [139,7.64,7.92,ax-1.99*side],[146,4.81,5.37,ax-4.19*side]]:
      [[87,3.41,4.65,ax,1.67],[113,6.18,6.68,ax],[139,7.21,7.51,ax-1.71*side],[146,4.17,4.78,ax-3.99*side]]
    loft(shirt,armRows,white,y=>y<113?elbow:arm,limbN,(q,a,xx)=>{q.x=ax+(q.x-ax)*bodyWidth;q.light*=.91+.09*side*xx})
    if(mid){
      loft(skin,near?[[73,1.41,2.17,ax,4.63],[78,2.14,3.22,ax+.61*side,3.19],[83,2.13,3.56,ax+.51*side,3.03],
        [87,2.38,3.01,ax+.43*side,2.26],[99,3.87,4.41,ax,1.09],[103,4.71,5.06,ax,1.03]]:
        [[73,1.73,2.64,ax,3],[81,2.46,3.61,ax,3],[101,4.41,4.83,ax,1.1]],white,elbow,near?7:5)
    } else {
      loft(skin,[[74,2.19,2.96,ax,3.1],[89,3.04,3.67,ax,1.41]],white,elbow,4)
    }
    if(near){
      line(skin,[[ax,82,4.21],[ax-1.14*side,81,6.21],[ax-2.26*side,78.18,6.13]],.91,white,elbow)
      loft(fixed,[[129.73,7.27*bodyWidth,7.94,ax-side*1.09],[131.14,7.29*bodyWidth,7.99,ax-side*1.18]],ivory,arm,9)
    }
    const legRows=near?[
      [11.56,5.77,6.11,x],[14.46,6.04,6.56,x],[17.86,6.53,6.99,x,0,1,.88],[31.26,7.11,7.83,x,-.69],
      [42.88,7.22,7.68,x,-.48],[47.44,7.38,7.88,x,.27],[52,7.26,7.62,x,.19,1,.92],
      [55.31,7.59,8.26,x,.38],[58.3,7.44,8.18,x,.34,1,.88],[59.7,7.68,8.46,x,.31],[69.13,8.32,9.46,x-.37*side],
      [82.64,9.48,10.61,x-.67*side],[89.58,9.13,10.28,x-.94*side,-.11],[96.6,7.63,8.69,x-1.17*side],
    ]:mid?[[11,5.86,6.52,x],[31,7.22,7.99,x,-.41],[52,7.31,7.57,x],[60,7.68,8.49,x],[71,8.51,9.71,x],[88,9.46,10.88,x-.61*side],[96,8.6,9.57,x-.87*side]]:
      [[10.41,6.08,6.81,x],[52,7.46,7.82,x],[94.32,9.59,10.46,x-.83*side]]
    loft(pants,legRows,white,y=>y<52?shin:leg,limbN,(q,a,xx,zz,i)=>{
      q.light*=.91+.09*side*xx
      if (mid && q.y>80 && xx*side<0){
        const mix=Math.min(1,(q.y-80)/9)
        const [,,d,cx,z=0]=legRows[i]
        q.x+=(cx*(1-Math.abs(xx)**.44)-q.x)*mix
        q.z+=(z+Math.sign(zz)*d*Math.abs(zz)**.55-q.z)*mix
      }
    })
    const shape=near?[[2.26,5.87,14.13,x,5.8,.78],[4.35,5.78,13.92,x,5.78,.71],
      [6.99,5.49,11.24,x,4.44],[10.66,5.29,7.03,x,.32],[13.99,5.13,6.41,x,.26]]:
      [[0,5.97,13.99,x,5.86,.73],[5.51,5.93,13.34,x,5.22,.72],[12.71,5.01,7.21,x,.71]]
    loft(shoes,shape,white,ankle,near?10:mid?6:5)
    if (near) {
      loft(fixed,[[0,6,14.18,x,5.88,.74],[2.87,6.07,14.32,x,5.81,.74]],ivory,ankle,10)
      for(let j=0;j<3;j++)line(fixed,[[x-2.44,7.69+j,14-j*1.84],[x+2.44,7.73+j,14-j*1.84]],.26,ivory,ankle,4)
    }
  }
  if(near){
    // The close LOD shares the portrait's UV layout, sampled on 1/30th
    // the head vertices. The nasal bridge and lips stay visible in profile.
    const rows=[
      [154.9,1.93,4.25,4.3],[156.1,4.16,5.71,3.65],[158.8,6.41,8.04,2.04],
      [160.31,7.02,8.82,1.37],[162.13,7.54,9.21,1.12],[163.11,7.78,9.62,.8],
      [164.54,8.07,9.9,.67],[167.21,8.21,10.09,.42],[169.29,8.17,10.24,.33],
      [172.1,8.28,10.13,.18],[175.29,7.74,8.93,-.18],[178.1,5.46,6.86,-.34],[179.98,1.21,1.47,-.23],
    ]
    slot=portrait
    uvOffset=g.xyz.length/3
    g.grid(29,rows.length,(r,u)=>{
      const [y,w,d,z]=rows[r],v=2*u-1,a=Math.PI*v*(.36+.64*Math.abs(v))
      const x=w*Math.sin(a)*(female?(r<4?.884:.961):1),f=Math.cos(a)
      const bridge=(female?1.53:1.77)*Math.exp(-.64*x*x-.34*(y-163.29)**2)
      g.v(x,y,z+(d+(f>0?bridge:0))*f,white,0)
      faceUV.push(.5+(f>0?x:Math.sign(v)*8.78)/20,(y-152)/30)
    },false)
    g.caps(uvOffset,29,rows.length)
    for(const side of sides)sphere(skin,side*(female?7.76:8.12),164.92,.05,1.36,2.47,1.49)
  } else {
    loft(skin,mid?[[154.76,2.76,4.43,0,4.11],[159,6.79,8.85,0,1.29],[165,8.44,10.27,0,.45],[172.41,8.31,10.18],[177.42,5.73,7.74]]:
      [[148,4.41,5.41,0,1.14],[164,8.21,10.3,0,.37],[176,7.56,8.94]],white,0,mid?10:6)
    if (mid) {
      const reuse=withItems?4:5
      for(const side of sides)sphere(hair,side*3.41,167.04,9.61,1.32,.58,.46,white,0,reuse,withItems?2:3)
      sphere(skin,0,163.21,10.24,1.14,1.62,1.39,white,0,withItems?4:6,3)
    }
  }
  const hairN=near?24:mid?10:6
  slot=hair
  g.grid(hairN,near?8:mid?5:4,(r,u)=>{
    const angle=u*tau, f=Math.cos(angle),q=Math.max(0,r-1)/(near?6:mid?3:2)
    const line=f>.28?5.31+Math.sin(4*angle)*1.31:f<-.24?-9.09:3.6-12.3*(.28-f)
    const t=Math.asin(line/13)
    const phi=t+(1.55-t)*q, radius=Math.cos(phi)
    const pad=r===0?-2.24:0
    g.v(((female?9.21:9.54)*radius+pad)*Math.sin(angle),168+13*Math.sin(phi),-.46+(12.09*radius+pad)*f,white,0,.81+.19*q)
  })
  if (female){
    line(tail,[[0,173,-9,3.22],[0,169,-15.01,3.52],[.67,158,-15.17,3.1],[1.49,147.94,-16.74,1.01]],3.1,white,0,near?8:5,near?3:1)
  }
  if(mid){
    loft(cap,[[172.64,10.16,12.34],[177.21,9.64,11.16],[181.48,3.41,4.11]],white,0,near?10:6)
    slot=cap
    g.grid(7,3,(r,u)=>{
      const a=2*u-1
      g.v(9.62*a,172.21+.5*r-1.71*a*a,r===1?19.36-6.93*a*a:6.75,white,0)
    },false)
  }
  if(near){
    line(spectacles,[[-.92,167.24,11.58],[.92,167.24,11.58]],.194,ink,0,3)
    for(const side of sides){
      const frame=[]
      for(let i=0;i<=11;i++){
        const a=i*tau/11,x=side*(3.56+3.01*Math.sin(a))
        frame.push([x,167.19+1.98*Math.cos(a),11.58-.028*x*x])
      }
      line(spectacles,frame,.163,ink,0,3)
      line(spectacles,[[side*6.53,167.31,10.35],[side*8.57,166.94,1.31]],.186,ink,0,3)
      line(hair,[[-1.25,179.67,4.16,1.41],[3.8*side,177.69,8.52,1.93],[6.78*side,173.27,8.13,1.62],[7.8*side,165.71,4.17,.3]],1.34,white,0,7,3)
      if(female) {
        line(bob,[[side*7.21,172.41,-1.62,2.63,5.41],[side*8.36,163.54,-1.34,3.07,6.31],
          [side*7.56,153.48,-1.86,1.87,4.99]],2.33,white,0,5)
        line(hair,[[-1.41,177.55,6.75,.7],[side*3.16,174.88,9.56,1.23],[side*6.16,171.54,7.65,.9],
          [side*7.08,165.53,5.29,.47],[side*7.61,160.77,5.42,.044]],.84,tint(white,1.17),0,6,2)
      } else {
        line(hair,[[-1.73,177.55,6.75,.7],[side*2.15,174.19,10.26,1.13],[side*3.14,170.78,10.11,.16]],.79,tint(white,1.24),0,6,2)
      }
    }
  }
  if(near&&withItems)commuterItems(g,bodyWidth,id=>{slot=id})
  else if(mid&&withItems)simpleItems(g,bodyWidth,id=>{slot=id})
  const geo=g.geometry()
  geo.scale(.002,.002,.002)
  geo.deleteAttribute('skinIndex');geo.deleteAttribute('skinWeight')
  geo.setAttribute('aPart',new T.Uint8BufferAttribute(parts,1))
  geo.setAttribute('aSlot',new T.Uint8BufferAttribute(slots,1))
  if (near) {
    const uv=new Float32Array(parts.length*2)
    for(let i=0;i<parts.length;i++){uv[i*2]=.009;uv[i*2+1]=.993}
    uv.set(faceUV,uvOffset*2)
    geo.setAttribute('uv',new T.BufferAttribute(uv,2))
  }
  geo.userData.triangles=geo.index.count/3
  geo.name='street-walker/'+(female?'female':'male')+'/'+lod
  return geo
}
