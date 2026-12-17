import * as T from 'three'
import { blend, clamp, smooth, tint } from './modeling.js'
import { eyeLevel } from './appearance.js'

const g=(v,w)=>Math.exp(-(v*v)/(w*w))
const tau=2*Math.PI
const sides=[-1,1]

// A single continuous surface from hairline to chin. Both portraits use
// the same topology, with different cheekbones, nasal bridge and jaw arcs.
export function face(m,p,s,b){
  const skin=tint(p.skin), female=s.female, h=s.head, root=b.head
  const rows=[
    [154.64,1.19,1.21,6.79],[154.94,2.36,3.03,5.71],[155.79,3.91,5.08,4.25],
    [157.14,5.43,6.69,3.03],[158.93,6.44,7.99,2.01],[161.1,7.18,9.01,1.28],
    [163.35,7.85,9.67,.843],[165.4,8.26,10.02,.59],[167.2,8.23,10.13,.43],
    [169,8.19,10.21,.39],[171.9,8.33,10.1,.11],[174,8.16,9.64,-.23],
    [176.1,7.23,8.47,-.39],[177.94,5.79,6.89,-.54],[179.32,3.62,4.56,-.45],[180,.62,.8,-.4],
  ]
  for (const row of rows){
    const upper=smooth(155,165,row[0])
    row[1]*=female?.858+upper*(h-.858):1.074-.074*upper+.026*g(row[0]-158.74,1.64)
    if (female) {
      row[0]+=.68*(1-upper)
      row[3]-=.34*(1-upper)
    } else {
      row[0]+=.61*(1-smooth(154,159.32,row[0]))
      row[3]+=.11*(1-upper)
    }
  }
  function profile(y){
    let i=1
    while(i<rows.length-1 && rows[i][0]<y)i++
    const a=rows[i-1],d=rows[i], t=clamp((y-a[0])/(d[0]-a[0]))
    const prev=rows[Math.max(0,i-2)], next=rows[Math.min(rows.length-1,i+1)]
    const spline=k=>{
      const length=d[0]-a[0]
      const u=(d[k]-prev[k])*length/(d[0]-prev[0])
      const v=(next[k]-a[k])*length/(next[0]-a[0])
      return a[k]+(d[k]-a[k])*t*t*(3-2*t)+t*(1-t)*((1-t)*u-t*v)
    }
    return [spline(1),spline(2),spline(3)]
  }
  function relief(x,y){
    const a=Math.abs(x), eyeX=female?3.29:3.43
    const nose=(female?.9:1)*(
      1.12*g(x,1.08)*g(y-165.29,2.89)+1.25*g(x,1.07)*g(y-163.04,.92)+
      .47*g(a-1.08,.69)*g(y-162.58,.61))
    const lids=g(a-eyeX,2.01)*(-.32*g(y-eyeLevel-.22,1.32)+.23*g(y-169,1.23))+
      .253*g(a-eyeX,1.5)*g(y-eyeLevel,.78)
    const cheek=.257*g(a-4.61,2.34)*g(y-164.3,2.56)
    const cupid=.026*Math.sin(2*x)+.24*(x/2.32)**2
    const lips=.32*g(x,2.4)*g(y-159.44,1.18)+.059*g(a-.43,.26)*g(y-160.77,.69)+
      g(x,1.67)*(.17*g(y-159.64-cupid,.29)+.21*g(y-159.02-cupid,.266))
    const chin=.362*g(x,2.34)*g(y-(female?156.53:156.13),1.11)
    return nose+lids+cheek+lips+chin
  }
  const levels=[]
  const chin=rows[0][0]
  for(let i=0;i<=12;i++)levels.push(chin+(158.6-chin)*i/12)
  for(let i=1;i<=68;i++)levels.push(158.6+i*.176)
  levels.push(171,171.72,172.54,173.32,174.2,175.14,176,177,178,179,179.63,180)
  const n=101,base=m.xyz.length/3
  const uv=[], normals=[]
  let row
  m.grid(n,levels.length,(i,u,j)=>{
    const v=u*2-1, a=Math.PI*v*(.31+.69*Math.abs(v))
    const y=levels[i]
    if (j===0)row=profile(y)
    const [w,d,cz]=row, x=w*Math.sin(a), f=Math.cos(a)
    const exponent=2.13+.13*smooth(156,165,y)
    const edge=Math.pow(Math.max(0,1-Math.pow(Math.abs(x)/w,exponent)),1/exponent)
    const z=f>0?cz+(d+relief(x,y))*edge:cz+d*f
    uv.push(.5+(f>0?x:Math.sign(v)*8.84)/20,(y-152)/30)
    normals.push(Math.sin(a),.052*(y-167),f)
    const jaw=.71+.29*smooth(chin,chin+2.58,y)
    const fringe=1-.35*smooth(170.82,174.42,y)-.16*smooth(5.1,8.1,Math.abs(x))*smooth(166,172,y)
    m.v(x,y,z,0xfffcfa,root,(.86+.109*Math.max(0,f))*jaw*fringe)
  },false)
  m.caps(base,n,levels.length)
  // A continuous neck surface extends into the crew neck. Reusing the
  // same rings avoids hard seams where the throat meets the collarbone.
  const neck=s.neck+(female?.094:.33)
  m.loft([
    [143.2,7.01,5.9,0,.12,1,.625],[145.22,6.88,5.74,0,.17,1,.729],
    [146.3,6.59,5.53,0,.24,1,.774],[147.4,6.89,5.36,0,.27,1,.782],
    [148.62,neck+1.31,5.26,0,.36,1,.807],[149.72,neck+.767,5.19,0,.46,1,.829],
    [151,neck+.39,5.12,0,.54,1,.81],[152.3,neck+.083,5.17,0,.66,1,.69],
    [153.65,neck,5.26,0,.71,1,.505],[155,neck+.055,5.43,0,.83,1,.322],
    [156.75,neck+.26,5.71,0,.89,1,.29],[160,neck+.65,6.04,0,.96,1,.54],
  ],skin,y=>blend(b.spine,root,smooth(148,158,y)),42,(q,a,x,z)=>{
    // The neck tendons run from the mastoid down towards the clavicle.
    const band=Math.abs(q.x)-1.28-.39*(q.y-147)
    const front=smooth(.05,.78,z)
    q.z+=front*.28*g(band,.82)*g(q.y-151,4)
    q.light*=1-front*(.097*g(band+.98,.78)*g(q.y-151,4.8)+.12*g(q.x,1.22)*g(q.y-147.54,.81))
    q.light*=1-.26*smooth(.65,1,Math.abs(x))*(1-smooth(148.4,152,q.y))
    if(z<=0 || q.y>151)return
    const t=clamp((151-q.y)/5.78),rise=(q.x/5.69)**2
    q.y+=t*2.36*rise*smooth(0,.49,z)
    q.z+=((10.65-2.02*rise)*s.depth-q.z)*smooth(.08,.48,z)*t**1.76
  })
  for(const side of sides){
    const x=side*h*8.03
    m.oval(x,164.84,.11,1.38,2.47,1.54,tint(skin,.92),root,16,11,-side*.167)
    m.oval(x+side*.44,164.96,1.03,.744,1.44,.59,tint(skin,.78,0xcd6b61,.27),root,14,9,-side*.145)
    m.tube([[x+side*.28,163.44,1.15,.08],[x+side*.92,164.77,1.29,.18],[x+side*.72,166.55,1.01,.23],
      [x,166.83,1.12,.21],[x-side*.28,165.6,1.37,.08]],skin,root,.18,7,[0,0,1],3)
    if (female) {
      m.oval(x+.21*side,162.89,1.31,.286,.311,.24,0xedbe78,root,10,7)
      m.oval(x+.21*side,162.89,1.48,.184,.198,.137,0xfff6e1,root,9,7)
    }
    if (p.glasses){
      const frame=[]
      for(let i=0;i<=36;i++){
        const a=tau*i/36,xx=side*(3.69+.12+3.19*Math.sin(a))
        const y=eyeLevel+.059+1.94*Math.cos(a)
        frame.push([xx,y,11.92-.028*xx*xx])
      }
      m.tube(frame,0x39333b,root,.107,7)
      m.tube([[side*6.98,167.58,10.57],[side*7.68,167.55,9.03],[side*8.43,166.97,1.48],
        [side*8.39,166.42,-1.28]],0x322b33,root,.141,6,[0,1,0],3)
      m.oval(side*7.04,167.52,10.58,.207,.188,.18,0xd5b282,root,8,5)
    }
  }
  if (p.glasses) m.tube([[-.72,167.66,11.89],[0,167.92,12.08],[.72,167.66,11.89]],0x39333b,root,.124,7,[0,0,1],3)

  return geo=>{
    const p=geo.attributes.position, buffer=new Float32Array(p.count*2)
    for(let i=0;i<p.count;i++) {buffer[i*2]=.009;buffer[i*2+1]=.993}
    buffer.set(uv,base*2)
    geo.setAttribute('uv',new T.BufferAttribute(buffer,2))
    const normal=geo.attributes.normal, v=new T.Vector3(),smoothNormal=new T.Vector3()
    for(let i=0;i<uv.length/2;i++){
      const index=base+i
      const y=p.getY(index),x=p.getX(index)
      const mask=smooth(155,159,y)*(1-smooth(170,176,y))
      const amount=mask*(.15+.19*g(x,2.9)*g(y-163.5,3.3))
      v.fromBufferAttribute(normal,index).lerp(smoothNormal.fromArray(normals,i*3).normalize(),amount).normalize()
      normal.setXYZ(index,v.x,v.y,v.z)
    }
  }
}
