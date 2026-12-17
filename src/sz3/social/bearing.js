import {hasCycleTag} from './pose.js'
import {seatedAt} from './meetingSeat.js'

const arrows=['↑','↗','→','↘','↓','↙','←','↖']
const labels=['前方','右前','右侧','右后','身后','左后','左侧','左前']

// The camera looks down its own -Z axis. Use the top edge of the view
// when looking straight down, where the horizontal forward vector vanishes.
// No mutation of either the camera or the shared body yaw.
export function cameraBearing(camera){
  const e=camera?.matrixWorld?.elements
  if(!e)return
  if(Math.hypot(e[8],e[10])>.01)return Math.atan2(-e[8],-e[10])
  if(Math.hypot(e[4],e[6])>.01)return Math.atan2(e[4],e[6])
}

function transport(s){
  if(s.car||s.pose===7)return '车内'
  if(hasCycleTag(s))return '骑车'
  return ''
}

// Keep the small legacy result for callers without a local view. Never
// expose coordinates, peer IDs, or exact heights in the text read model.
export function bearing(here,peer,view){
  const street=here.scene==='street',scale=street?5:1
  const dx=peer.x-here.x,dz=peer.z-here.z
  const horizontal=Math.hypot(dx,dz)*scale,dy=(peer.y-here.y)*scale
  const heading=street&&Number.isFinite(view?.heading)?view.heading:here.yaw
  const turn=heading-Math.atan2(dx,dz)
  const index=(Math.round(turn*4/Math.PI)%8+8)%8
  const near=horizontal<.8
  const result={scene:peer.scene,m:Math.round(horizontal),arrow:near?'':arrows[index]}
  if(!view)return result
  const distance=result.m>=1000?(result.m/1000).toFixed(1)+' 公里':result.m+' 米'
  const direction=near?'':arrows[index]+' '+labels[index]+' · '+distance
  const info={...result,direction,note:'',checkWalk:false}
  const mine=transport(here),theirs=transport(peer)
  if(mine||theirs){
    info.note=theirs?'朋友'+(theirs==='车内'?'在车内':'在骑车'):'下车后再靠近'
  }else if(here.pose===3||peer.pose===3){
    info.note='落地后再看方位'
  }else if(Math.abs(dy)>1.4){
    info.note=dy>0?'朋友在上方 · 找上行通道':'朋友在下方 · 找下行通道'
  }else if(near){
    info.note=here.pose===6?'在身旁 · 先起身':'站得太近 · 错开一步'
  }else if(!street){
    info.note='天台小聚里找朋友'
  }else if(here.pose===6||peer.pose===6){
    info.note=here.pose===6?'起身后再靠近':'朋友坐着 · 在座旁碰面'
    if(here.pose!==6&&here.pose!==8&&peer.scene==='street'&&horizontal>=6){
      const seat=seatedAt(peer.x,peer.z)
      if(seat&&Math.abs(peer.y-seat.floor)<.04)info.checkSeat=true
    }
  }else if(here.pose===8||peer.pose===8){
    info.note='等站稳再靠近'
  }else{
    info.checkWalk=true
  }
  return info
}
