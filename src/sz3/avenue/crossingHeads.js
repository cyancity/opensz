import { EDGE, WALK_Y, roadZ, turnAt } from './axis.js'
import { avenuePoles, corePoles } from './trafficSignals.js'
import { crossings, medianZ, HALF, WALK } from '../geo/CoreStreets/layout.js'

// 每条主横道的两端共享一个步行灯相。坐标为场景单位，灯面法线沿局部 +Z。
export const crossingFaces=new Map()
export const crossingPosts=[]
// 覆盖手机横屏降采样：给灯芯留出遮光背板边距，不让深度轮廓切进亮区。
// 外包尺寸也给碰撞层使用，最低边在步道以上 2.03 m。
export const WALK_HEAD={y:.7,width:.226,height:.338,depth:.11,radius:.055,gap:.126,
  faceW:.161,faceH:.278}
export const WALK_POST={radius:.015,base:.024}

function register(pole,walk,edges,support) {
  const ends=edges.map((edge,i)=>{
    const site=support(edge,edges[1-i])
    if(!site) return null
    const {x,z,base}=site
    const other=edges[1-i]
    const yaw=Math.atan2(other.x-x,other.z-z)
    const face={x,z,yaw,edge,base}
    if(base!=null) crossingPosts.push(face)
    return face
  })
  crossingFaces.set(pole,{walk,ends})
}

// 深南大道每条横道一端已有主杆。对岸用小杆，避开盲道和分流道。
// 彩田路北侧可用的路缘窄，香梅路北侧退至盲道后方，避开匝道和步行通道。
for(const p of avenuePoles){
  const walk=p.stop.x+p.dir*(p.stop.half-.57)
  const edges=[p.dir,-p.dir].map(d=>({x:walk,z:roadZ(walk,d)+d*EDGE,d}))
  register(p,walk,edges,({d})=>{
    if(d===p.dir) return p
    const x=walk-d*.37
    const at=r=>roadZ(x,d)+d*(EDGE+r)
    const r=[.17,.12,1.33].find(v=>!turnAt(x,at(v),.07))
    // 新增匝道若占满整处路缘，留待重新选址，不能把杆立在行车线上。
    return r==null?null:{x,z:at(r),base:WALK_Y}
  })
}

// 福华三路灯臂位于机动车停止线，离横道过远。分别投影到斑马线的
// 两端，在 4.84 米宽的过街带旁立杆。中心五路东侧有折角，两端 x 不同。
for(const p of corePoles){
  const distance=c=>Math.abs(c.atOffset(0)/5-p.x)
  const walk=crossings.reduce((a,b)=>distance(a)<distance(b)?a:b)
  const edges=[p.dir,-p.dir].map(d=>{
    const x=walk.atOffset(d*HALF)
    return {x:x/5,z:(medianZ(x)+d*HALF)/5,d}
  })
  register(p,walk,edges,(edge,other)=>{
    const dx=other.x-edge.x
    const side=Math.sign(Math.abs(dx)>.56?dx:edge.x-p.stop.x)
    const x=edge.x+side*.56
    return {x,z:(medianZ(x*5)+edge.d*(HALF+.72))/5,base:WALK/5}
  })
}
