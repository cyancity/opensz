import {Frustum,Matrix4} from 'three'
import {crowdRadius} from './crowd.js'

const sq=(x,z)=>x*x+z*z

// The renderer keeps a .73 u margin around a person's chest. Use a wider
// guard as both the walker and the camera may move on the next tick.
export function createSupply(candidates,paths){
  const frustum=new Frustum(),clip=new Matrix4()
  let px,pz,cx,cy,cz,range,hint,ux=0,uz=0,walking=false,lastFill=-1,lastAhead=-1
  function observe(camera,level,x,z,yaw){
    const dx=x-px,dz=z-pz,step=Math.hypot(dx,dz)
    walking=step>.08&&step<1.8
    if(walking){ux=dx/step;uz=dz/step}
    px=x;pz=z;hint=undefined
    camera.updateMatrixWorld()
    const eye=camera.position
    cx=eye.x;cy=eye.y;cz=eye.z
    if(!walking){
      const a=camera.matrixWorld.elements
      const len=Math.hypot(a[8],a[10])
      if(len>.25&&sq(cx-px,cz-pz)<5**2){ux=-a[8]/len;uz=-a[10]/len}
      else{ux=-Math.sin(yaw);uz=-Math.cos(yaw)}
    }
    range=crowdRadius(level)
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  }
  function hidden(x,y,z){
    const distance=sq(x-cx,z-cz)+(y+.185-cy)**2
    if(!(distance>3.1**2))return false
    if(distance>(range+2.4)**2)return true
    for(let i=0;i<frustum.planes.length;i++){
      const p=frustum.planes[i]
      const n=p.normal
      if(n.x*x+n.y*(y+.182)+n.z*z+p.constant< -1.35)return true
    }
    return false
  }
  function away(n,time){
    return n.placed&&n.friendId==null&&!n.down&&!n.away&&!n.touching&&!n.chat&&!n.answer&&
      !n.routine?.mode&&!(time-n.lastShown<2.5)&&safe(n)
  }
  function safe(n){
    return sq(n.x-px,n.z-pz)>3.05**2&&hidden(n.x,n.y,n.z)
  }
  function nearbyPath(local){
    let sw=-1,best=Infinity
    for(const id of local){
      const c=candidates[id],dx=c.x-px,dz=c.z-pz
      const path=paths[c.sw]
      let lo=0,i=path.cum.length-1
      while(lo+1<i){
        const mid=(lo+i)>>1
        if(path.cum[mid]<c.s)lo=mid
        else i=mid
      }
      const a=path.pts[i-1],b=path.pts[i]
      const cosine=((b[0]-a[0])*ux+(b[1]-a[1])*uz)/(path.cum[i]-path.cum[i-1]||1)
      const ahead=cosine>=0?path.len-c.s:c.s
      const score=Math.abs(dx*uz-dz*ux)+.12*Math.abs(dx*ux+dz*uz)+
        (1-Math.abs(cosine))*2+Math.max(0,1-ahead/40)
      if(score<best){best=score;sw=c.sw}
    }
    return best<2.8?sw:-1
  }
  // Before the first image, distribute part of the existing block pool
  // along the footway ahead. After that frame only hidden arrivals qualify.
  function forward(n){
    return Math.sin(n.yaw)*ux+Math.cos(n.yaw)*uz
  }
  function opening(index,local,all){
    if(index<24||index>=40)return null
    const sw=hint??=nearbyPath(local)
    if(sw<0||paths[sw].approach)return null
    // Offset the gaps for opposing walkers. They close at approximately
    // 1.28 u/s vs 0.72 u/s when the player is walking at 1 u/s.
    const aim=(6+(index-24)*5)*(index%2 ? .72 : 1.28)
    let nearest=null,best=2.5
    for(const id of all){
      const c=candidates[id]
      if(c.sw!==sw)continue
      const dx=c.x-px,dz=c.z-pz
      if(dx*ux+dz*uz<aim*.72)continue
      const error=Math.abs(Math.hypot(dx,dz)-aim)
      if(error<best){best=error;nearest=c}
    }
    return nearest
  }
  function space(walkers,active,x,z,within){
    let best=within*within
    for(let i=0;i<active;i++){
      const n=walkers[i]
      if(n.placed)best=Math.min(best,sq(n.x-x,n.z-z))
    }
    return best
  }
  function donor(walkers,active,time,far){
    let selected=-1,best=0
    for(let i=far?8:0;i<active;i++){
      const n=walkers[i],d2=sq(n.x-px,n.z-pz)
      if(d2<(i<8?8:26)**2||n.residentId!=null||n.metGeneration!=null&&n.metGeneration===n.generation||
        n.reservedUntil>time||!away(n,time))continue
      const score=i<8?d2+40000:d2
      if(score>best){selected=i;best=score}
    }
    return selected
  }
  // At most one optional turnover each second. Alternate a real shortage
  // nearby with sparse arrivals beyond the current culling radius.
  function choose(walkers,active,time,local,all,offer){
    if(!walking||time-lastFill<.9||!local.length)return
    const sw=nearbyPath(local)
    let nearby=0
    for(let i=0;i<active;i++){
      const n=walkers[i]
      if(n.placed&&sq(n.x-px,n.z-pz)<5.1**2)nearby++
    }
    const firstFar=time-lastAhead>=3
    for(let pass=0;pass<2;pass++){
      const far=(pass===0)===firstFar
      if(!far&&nearby>=3)continue
      if(far&&(sw<0||range>=145||paths[sw].approach))continue
      const index=donor(walkers,active,time,far)
      if(index<0)continue
      let target=null,best=-Infinity
      for(const id of far?all:local){
        const c=candidates[id]
        if(far&&c.sw!==sw)continue
        const x=c.x-px,z=c.z-pz
        const ahead=x*ux+z*uz,d=Math.hypot(x,z)
        if(far){
          if(ahead<=0||d<range+4||d>range+22)continue
        }else if(d<1.7||d>5.7||!hidden(c.x,.1,c.z))continue
        const clearance=space(walkers,active,c.x,c.z,far?9:4)
        if(clearance<(far?25:2.25))continue
        const score=far?clearance-d*.45:(c.sw===sw?3:0)+ahead+clearance*.15-Math.abs(d-3.5)*5
        if(score>best){best=score;target=c}
      }
      if(target&&offer(index,target,far)){
        lastFill=time
        if(far)lastAhead=time
        return
      }
    }
  }
  return {observe,safe,away,opening,choose,forward}
}
