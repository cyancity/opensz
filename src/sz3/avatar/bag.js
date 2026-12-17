import * as T from 'three'
import { tint } from './modeling.js'

const canvas=0x313943, webbing=0x202833, leather=0x563e31, sand=0xe3c597
const brass=0xdcaa62, black=0x151923
export function sling(m,s,b){
  let joint=b.spine
  const c=s.chest, d=s.depth
  const strap=(path,axis)=>{
    m.tube(path,webbing,joint,1.94,10,axis,2)
    for (const side of [-1,1]){
      const seam=[]
      for (let i=0;i<path.length;i++) {
        const prev=path[Math.max(i-1,0)], next=path[Math.min(i+1,path.length-1)]
        const angle=Math.atan2(next[1]-prev[1],next[0]-prev[0])
        const [x,y,z]=path[i]
        seam.push([x+side*1.47*Math.sin(angle),y-side*1.47*Math.cos(angle),z+Math.sign(z)*.31])
      }
      m.tube(seam,0x827566,joint,.073,5,axis,2)
    }
  }
  strap([[-13.86*c,147.77,5.49*d],[-12.38*c,143.52,10.85*d],[-9.42*c,136.78,13.72*d],
    [-5.07*c,129.47,14.78*d],[.32,122.41,14.16*d],[6.01,115.79,13.48*d],
    [12.97*s.hip,109.83,11.62*d],[16.91*s.hip,107.14,8.34*d],[19.71*s.hip,105.91,4.32*d]
  ].map(([x,y,z])=>[x,y,z,1.99,.526]),[0,0,1])
  strap([[-13.97*c,147.96,-5.46*d],[-13.26*c,146.43,-9.14*d],[-12.46*c,143.11,-11.61*d],[-9.33*c,136.57,-13.96*d],
    [-4.71*c,130.17,-14.48*d],[-.68,123.41,-14.29*d],[4.13,117.61,-13.88*d]
  ].map(([x,y,z])=>[x,y,z,1.99,.527]),[0,0,-1])
  m.tube([[-12.57*c,144.31,-10.95*d],[-13.26*c,146.43,-9.14*d],[-14.16*c,147.56,-3.76*d],[-14.06*c,147.88,-.43],
    [-14.15*c,147.64,3.11*d],[-13.05*c,146.52,7.56*d],[-12.38*c,143.52,10.66*d]].map(([x,y,z])=>[x,y,z,2.03,.54]),
    webbing,joint,1.96,8,[0,1,0],3)
  m.tube([[19.08*s.hip,106.3,6.62*d],[20.51*s.hip,105.74,.52],[19.85*s.hip,105.53,-6.24*d],
    [16.16*s.hip,105.85,-11.04*d],[13.24,106.23,-14.47*d]].map(([x,y,z])=>[x,y,z,2.01,.47]),
    webbing,joint,1.87,8,[1,0,0],2)
  // Shoulder adjuster. The dark centre is intentionally open.
  m.transform=new T.Matrix4().makeRotationZ(.54).setPosition(-8.72*c,135.56,14.14*d)
  for(const k of [-1,1]){
    m.tube([[-2.19,1.38*k,.08],[2.19,1.38*k,.08]],brass,joint,.214,6)
    m.tube([[2.17*k,-1.41,.08],[2.17*k,1.41,.08]],brass,joint,.217,6)
  }
  m.tube([[-2.09,0,.27],[2.09,0,.27]],0x996f44,joint,.19,6)
  joint=b.bag
  m.transform=new T.Matrix4().makeRotationZ(-.217).setPosition(3.09,113.57,-15.84*d)
  const caseRows=(w,h,z,depth,tone)=>{
    const rows=[[-1,.79,.4],[-.945,.91,.78],[-.8,.982,.94],[-.57,1,1],[.57,1,1],[.8,.982,.97],[.946,.9,.77],[1,.79,.4]]
    m.loft(rows.map(([y,k,d])=>[y*h,k*w,d*depth,0,z,.46,.91+.09*y]),tone,joint,28)
  }
  caseRows(12.74,8.62,0,4.56,canvas)
  caseRows(11.14,5.82,-4.45,1.98,leather)
  caseRows(11.03,5.65,-4.77,2.12,0x45505c)
  const seam=[]
  for(let i=0;i<=40;i++){
    const t=i*Math.PI/20, sq=a=>Math.sign(a)*Math.pow(Math.abs(a),.37)
    seam.push([10.61*sq(Math.sin(t)),5.21*sq(Math.cos(t)),-5.97])
  }
  m.tube(seam,webbing,joint,.152,6)
  m.tube([[-10.27,2.16,-6.27],[-7,2.26,-6.96],[0,2.28,-7.06],[8,2.25,-6.79],[10.12,2.11,-6.31]],black,joint,.29,6)
  m.tube([[-10.27,2.16,-6.6],[-7,2.26,-7.21],[0,2.28,-7.33],[8,2.25,-7.06],[10.12,2.11,-6.54]],0xa8a6a1,joint,.09,5)
  m.tube([[7.48,2.39,-7.23],[7.47,1.39,-7.54],[6.53,-.23,-7.49]],brass,joint,.306,6)
  m.tube([[6.62,.08,-7.57],[6.06,-1.41,-7.38]],0xed9852,joint,.41,6)
  // Woven patch and double peak motif facing the follow camera.
  m.loft([[-3.1,3.45,.17,-4.83,-6.94,.3],[.45,3.45,.17,-4.83,-6.94,.3]],sand,joint,16)
  m.tube([[-7.26,-2.22,-7.14],[-5.91,-.26,-7.14],[-4.68,-1.86,-7.14],
    [-3.86,-.81,-7.14],[-2.66,-2.21,-7.14]],tint(leather,.9),joint,.217,6)
  m.tube([[-11.62,6.95,.31],[-9.54,8.31,.41],[0,8.62,.56],[9.47,8.25,.36],[11.79,6.87,.31]],black,joint,.23,6)
  m.transform=null
}
