import { streetSignals } from './signalLayout.js'
import { streetFurniture } from '../collision/streetLayout.js'
import { sweepAt } from '../collision/world.js'
import { streetFloorAt } from '../geo/streetFloor.js'
import { Y } from '../geo/surfaceLevels.js'
import { pedestrianGround } from './walkSafety.js'

// 原角杆的小灯继续工作。只在可跨到车行道且有足够净空时补充同相位车行灯。
// 相对路肩高度，场景单位。灯芯距杆心最多 11.5 m，灯箱底距路肩 5.56 m。
export const ARM={reach:2.30,bar:1.342,barH:.05,level:1.22,height:.216,
  width:.606,depth:.115,radius:.063,pitch:.183}

function propose(stop,pole,lamp){
  const {x,z}=pole,{fx,fz}=stop
  const advance=-stop.distance(x,z)
  if(advance<4 || advance>20) return null
  const offset=(z-stop.z)*fx-(x-stop.x)*fz
  const span=Math.abs(offset)
  if(span<.91 || span>ARM.reach+stop.length/2-.18) return null
  const side=-Math.sign(offset), reach=Math.min(ARM.reach,span)
  const hx=x-side*reach*fz,hz=z+side*reach*fx
  if(streetFloorAt(hx,hz)!==Y.major) return null
  return {x,z,hx,hz,side,reach,lamp,stop,yaw:Math.atan2(-fx,-fz)}
}

function clear(arm,trees) {
  const {x,z,hx,hz,side,reach,stop:{fx,fz}}=arm
  const dx=-side*fz,dz=side*fx
  // 已有箱体半宽 .16 u；越过套筒，扫到远端灯箱外缘。树冠高于树干碰撞体，
  // 另行核对树位，不能让钢臂或灯头穿过树冠。
  for(const y of [ARM.level-ARM.height/2, ARM.level, ARM.bar]){
    if(sweepAt(x+dx*.28,z+dz*.28,hx+dx*.31,hz+dz*.31,.095,y)<1) return false
  }
  for(const t of trees) {
    const tx=t.x-x,tz=t.z-z
    if(Math.abs(tx)>4 || Math.abs(tz)>4) continue
    const along=Math.min(reach+.31,Math.max(0,tx*dx+tz*dz))
    if((tx-along*dx)**2+(tz-along*dz)**2<(.65*t.s+.08)**2) return false
  }
  return true
}

// 竖屏追尾时，停稳镜头约在白线后 12 m。检查灯组最远的合法轮迹，
// 在水平视野内给透镜和路边留边。过宽路口的单侧角灯可能完全移出画面。
function narrowView(stop,pole){
  const {x,z,fx,fz,length}=stop
  const ahead=-stop.distance(pole.x,pole.z)
  const offset=(pole.z-z)*fx-(pole.x-x)*fz
  const outer=-Math.sign(offset)*Math.max(0,length/2-.30)
  for(const lateral of [outer,0]){
    for(const d of [.48,2.4]){
      if(Math.abs(offset-lateral)<.33*(ahead+d+1.92)) continue
      const u=x-fx*d-fz*lateral, v=z-fz*d+fx*lateral
      if([-.2,0,.2].every(t=>streetFloorAt(u-fz*t,v+fx*t)===Y.major)) return true
    }
  }
  return false
}

// 沿用现有照明杆，不改变行人区。pedestrianGround 会在道路轮廓外
// 额外避让 0.9 m，因此这里单独核对灯脚整周的实铺面、朝向和箱体投影。
function supported(arm,lamp){
  const {stop:{fx,fz},side,hx,hz,x,z}=arm
  const dx=-fz*side,dz=fx*side
  if(dx*Math.sin(lamp.ry)+dz*Math.cos(lamp.ry)<.95) return false
  for(let i=0;i<8;i++) {
    const y=streetFloorAt(x+.055*Math.cos(i*Math.PI/4),z+.055*Math.sin(i*Math.PI/4))
    if(y!==Y.paving && y!==Y.curb) return false
  }
  for(const k of [-.31,0,.31])for(const t of [-.062,.062]){
    if(streetFloorAt(hx+dx*k+fx*t,hz+dz*k+fz*t)!==Y.major) return false
  }
  return true
}

export function streetArms(){
  const {lamps,trees}=streetFurniture(), used=new Set(), arms=[]
  for(const pole of streetSignals) for(const stop of [pole.stop,pole.secondary]){
    if(!stop || pole.cornerOnly) continue
    let arm=propose(stop,pole,false)
    if(arm && !clear(arm,trees)) arm=null
    // 金田路 × 福华路的对角双面灯，及红荔路 × 皇岗路沿转向线
    // 后退的角杆。原杆过远或被树冠遮挡，核对路肩路灯，不新增落地柱。
    const surveyed=pole.secondary || stop.name==='红荔路 · 皇岗路'
    if(!arm && (surveyed || narrowView(stop,pole))){
      let score=Infinity, support=null
      for(const lamp of lamps){
        if(used.has(lamp) || Math.abs(lamp.x-stop.x)>22 || Math.abs(lamp.z-stop.z)>22) continue
        const candidate=propose(stop,lamp,true)
        if(!candidate) continue
        const cost=-stop.distance(lamp.x,lamp.z)
        if(cost>=score) continue
        if(surveyed ? !pedestrianGround(lamp.x,lamp.z) : !supported(candidate,lamp)) continue
        if(!clear(candidate,trees)) continue
        support=lamp
        arm=candidate
        score=cost
      }
      if(support) used.add(support)
    }
    if(arm) arms.push(arm)
  }
  return arms
}
