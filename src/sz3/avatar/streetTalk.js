import {Vector4} from 'three'

const compass=['北','东北','东','东南','南','西南','西','西北']
export function directions(from,stop){
  const dx=stop.pos[0]-from[0],dz=stop.pos[1]-from[1],metres=Math.round(Math.hypot(dx,dz)*5)
  if(metres<=5)return '这儿就是'+stop.label+'附近。打开地图可以看周围的街道。'
  const sector=(Math.round(Math.atan2(dx,-dz)*4/Math.PI)+8)%8
  const dist=metres>=1000?(metres/1000).toFixed(1)+' 公里':metres+' 米'
  return '最近的换乘地标是'+stop.label+'，在你'+compass[sector]+'边，直线约 '+dist+'。要不要在地图上标出来？'
}

const lines=[
  '刚下班我就爱沿着深南大道散步。走累了，站台那边有长椅。',
  '要拍合影？打开手机选拍照，再点动作，试试比心吧。',
  '我刚买了杯茶，边走边喝。收起来也能再拿出来。',
  '我喜欢去会展中心看布展。想找点活儿，可以看看城市委托。',
  '城里高楼多，偶尔也想上天台吹吹风。你去过观景台吗？',
  '今天想少看点手机，沿街逛逛。你在附近发现了什么有趣的地方？',
]
export function streetLine(person,index){
  const seed=String(person.look??person.id)
  let hash=0
  for(let i=0;i<seed.length;i++)hash=(hash*31+seed.charCodeAt(i))>>>0
  return lines[(hash+index)%lines.length]
}
export const isTap=(p,e)=>!!p&&p.id===e.pointerId&&e.timeStamp-p.time<=420&&
  (p.x-e.clientX)**2+(p.y-e.clientY)**2<=25

// Screen-space test against the visible head-to-foot segment. Test the
// foreground person first and never accept a body occluded by street solids.
export function pointedPerson(people,pos,camera,rect,x,y,visible){
  if(!camera||!rect?.width||!rect.height)return null
  const point=new Vector4()
  let best=null,nearest=Infinity
  for(const n of people){
    if(n.status==='recovering'||Math.hypot(n.x-pos[0],n.z-pos[1])>1.6)continue
    point.set(n.x,n.y,n.z,1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix)
    if(point.w<=0||point.w>nearest)continue
    const bottom=rect.top+(1-point.y/point.w)*rect.height*.5
    const cx=rect.left+(1+point.x/point.w)*rect.width*.5
    point.set(n.x,n.y+n.height,n.z,1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix)
    if(point.w<=0)continue
    const top=rect.top+(1-point.y/point.w)*rect.height*.5
    const radius=Math.max(7,Math.abs(bottom-top)*.18)
    if(y<Math.min(top,bottom)-3||y>Math.max(top,bottom)+3||Math.abs(x-cx)>radius)continue
    if(!visible(n))continue
    best=n;nearest=point.w
  }
  return best
}
