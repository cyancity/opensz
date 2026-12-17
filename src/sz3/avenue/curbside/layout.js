import { AXES, EDGE, SHELTERS, WALK_Y, laneAt, roadZ, slopeAt } from '../axis.js'
import { clearOfBay, platformHalf } from '../boulevardDetails.js'

// 深南南侧，1u = 5m。r 从路缘向外量，所有截面与 Avenue 的折线共用 x。
const KERB=.72
export const KERB_Y=WALK_Y+.0012
const edge=x=>roadZ(x,1)+EDGE

// parkingNear 的可选 blocked 补充。非城区无黄色公交框，也须留出候车亭前沿。
// 只补南侧停车带，不把整条人行道或主车道判成障碍。
export function kerbStopBlocked(x,z) {
  const r=z-edge(x)
  return r>=.4 && r<=1.06 && (!clearOfBay(x,1,.18) ||
    SHELTERS.some(([sx])=>Math.abs(x-sx-2)<platformHalf+.18))
}

// 静态标线不在渲染时跑寻路。wait、length 为 leaveBay 在空闲场景选出的
// 直行距离和并线长度。仅取曲线前半，箭头在路缘前收住；单测对照原折线。
function build(id,name,x,wait,length) {
  const z=edge(x)+KERB, yaw=Math.atan2(1,slopeAt(x,1))
  const side=z-laneAt(x,1,2).z
  const bend=x+wait
  const at=r=>bend+length*Math.sqrt((KERB-r)/(2*side))
  const tip=at(.22), a=x-.72, b=at(.12)+.23
  const guide=[]
  for(let i=0;i<=32;i++){
    const u=x+(tip-x)*i/32
    const r=laneAt(u,1,2).z-edge(u)+side*(1-2*(Math.max(0,u-bend)/length)**2)
    guide.push({x:u,r,z:edge(u)+r})
  }

  // 车身段宽 2.8m。内缘在绿篱缺口才转弯，外缘收窄至接驳口，
  // 不把整排人行砖涂成一条延伸至下个路口的车道。
  const start=at(.59), end=at(.12)-.12
  const outerStart=Math.max(x+.6,bend)
  const cuts=new Set([a,x+.6,outerStart,start,end,b])
  for(const [u] of AXES[1])if(u>a && u<b)cuts.add(u)
  for(let i=1;i<16;i++){
    cuts.add(start+(end-start)*i/16)
    cuts.add(outerStart+(b-outerStart)*i/16)
  }
  const ramp=(u,p,q)=>Math.min(1,Math.max(0,(u-p)/(q-p)))
  const sections=[...cuts].sort((p,q)=>p-q).map(u=>{
    const t=ramp(u,start,end)
    const inner=.44-.32*t*t
    const outer=1-.88*ramp(u,outerStart,b)**2
    return {x:u,inner,outer,z0:edge(u)+inner,z1:edge(u)+outer}
  })
  return {id,name,x,z,yaw,a,b,sections,guide}
}

// 按 x 升序合批。香蜜湖默认首选在站亭前，保留下一候选 +2.8u。
export const KERB_BAYS=[
  build('lake','香蜜湖',-485.2,1.1,3.4),
  build('investment','投资大厦',-128.1,3.9,3.4),
  build('avenue','福田站',-90,1.8,3.4),
  build('square','市民广场',-8.45,0,2.65),
]

// 查实际铺装（含接驳口），不是停车许可或碰撞掩码。
export function kerbBayAt(x,z) {
  for(const bay of KERB_BAYS){
    if(x<bay.a || x>bay.b)continue
    const rows=bay.sections
    for(let i=1;i<rows.length;i++){
      const p=rows[i-1],q=rows[i]
      if(x>q.x)continue
      const t=(x-p.x)/(q.x-p.x)
      if(z>=p.z0+(q.z0-p.z0)*t && z<=p.z1+(q.z1-p.z1)*t)return bay
      break
    }
  }
  return null
}
