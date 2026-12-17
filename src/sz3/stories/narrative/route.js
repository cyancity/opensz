import {Vector4} from 'three'
import {SPAWN_EXIT} from '../../streetData.js'
import {METRO_LAYOUT} from '../../collision/metroLayout.js'
import {approach,spotFor,distanceText} from '../../postcard/places.js'
import {streetFrame} from '../../postcard/street.js'
import {directionTo} from '../../hud/markers.js'

// Signs.jsx 的双面立牌，取偏北的正面。在中心五路东侧人行道向南看。
const gate=METRO_LAYOUT.find(m=>m.station===SPAWN_EXIT.name&&m.exit===SPAWN_EXIT.exit)
const {x,z,yaw=0}=gate??SPAWN_EXIT
const c=Math.cos(yaw),s=Math.sin(yaw)
const face=SPAWN_EXIT.boardSide*1.003
const sign=t=>[x+face*c+t*s,SPAWN_EXIT.ground+.745,z-face*s+t*c]
const exit={
  zone:[x-.69,z-6,.39,.84,SPAWN_EXIT.ground],
  points:[sign(.5),sign(.01),sign(.99)],
}
export const stops=[
  {site:spotFor('expo'),name:'会展北广场',subject:'北门台阶',aim:'朝南，台阶和门厅上沿都入镜。',
    cue:'北广场中央，站在台阶前的平地上。',memo:'回望北门，背对台阶往北找弧线。',
    line:'刚从展馆出来，人人手里都举着一卷海报。我转了一圈，又看见那截台阶了。',
    question:'站在展馆北边，回头朝哪边能看见展馆？',
    answers:['向北看台阶','向南看台阶','向西看台阶'],correct:1,
    retry:'你在北广场，展馆在广场另一头。试试把“出门”和“回望”反过来。'},
  {site:spotFor('wongtee'),name:'皇庭南门',subject:'弧形门楣',aim:'朝北平视，留出两边的弧线。',
    cue:'福华三路北侧，皇庭广场南门前。过街请走人行横道。',memo:'认准皇庭南门，约定的站口在东北。',
    line:'她说隔着福华三路，有道弧线，像我刚展开的海报。这下我认得了。',
    question:'从北广场往北，看见的是皇庭哪一面？',
    answers:['朝南的门楣','朝东的门楣','朝北的门楣'],correct:0,
    retry:'两座建筑隔街相望。会展北门朝北，对面的门朝哪儿？'},
  {site:exit,name:'站口北侧',subject:'站名立牌',aim:'朝南，拍全立牌上的站名和字母。',
    cue:'走到中心五路东侧的人行道，在会展中心站 D 口以北停下。',memo:'会展中心站 D 口，抬头核对站名。',
    line:'她说“我在会展中心站，D 字底下”。刚刚还以为她在展馆门口等我。',
    question:'你在站牌的北边，朝哪边找她说的字母？',
    answers:['向北 · D','向南 · B','向南 · D'],correct:2,
    retry:'你在北边，抬头向南找。再对一遍她说的字母。'},
]

const fail=(code,label)=>({code,label,ok:false})
export function inspect(site,{camera,floor,x,z,clear,safe}){
  if(!safe||!approach(site,x,z).here||Math.abs(floor-site.zone[4])>.021)
    return fail('ground','请移到取景点的平地')
  if(!camera?.isPerspectiveCamera||(site===exit&&!gate))return fail('camera','可改用文字核验')
  const eye=camera.position,above=eye.y-floor
  if(!(Math.hypot(eye.x-x,eye.z-z)<1.8&&above>.035&&above<1.9))
    return fail('eye','切回步行视角')
  // Read actual horizontal and vertical cones, including zoom. No capture,
  // renderer readback, matrix updates or mutations of the live camera.
  const m=camera.projectionMatrix.elements
  if(!(m[0]>0&&m[0]<5&&m[5]>0&&m[5]<3))return fail('lens','视野太窄，拉宽视角')
  const projected=[]
  for(const point of site.points){
    const p=new Vector4(...point,1).applyMatrix4(camera.matrixWorldInverse)
    if(!(-p.z>camera.near&&-p.z<camera.far))return fail('behind','转身找'+(site===exit?'立牌':'大门'))
    p.applyMatrix4(camera.projectionMatrix)
    const u=p.x/p.w,v=p.y/p.w
    if(!(p.w>0&&Number.isFinite(u)&&Number.isFinite(v)))return fail('camera','稍等镜头就绪')
    if(!projected.length&&(Math.abs(u)>.31||Math.abs(v)>.29)){
      const adjust=Math.abs(u)>Math.abs(v)?(u>0?'向右转':'向左转'):(v>0?'抬高镜头':'压低镜头')
      return fail('aim',adjust)
    }
    if(Math.abs(u)>.95||Math.abs(v)>.92)return fail('crop','边缘缺了一截，退一点')
    projected.push([u,v])
  }
  const [,a,b]=projected
  const span=site.layout==='stairs'?Math.abs(a[1]-b[1]):Math.abs(a[0]-b[0])*m[5]/m[0]
  if(span<(site===exit ? .104 : .13))return fail('small','靠近一点拍清楚')
  if(!site.points.every(clear))return fail('blocked','有遮挡，侧移一点')
  return {ok:true,code:'ready',label:'已对准'}
}

export function locate(i,{pos,heading,camera,reason='',panel=false}){
  const stop=stops[i]
  const base={panel,reason,here:false,ok:false,glyph:'◎'}
  if(reason||!stop)return {...base,label:reason||'整理路书'}
  const {site}=stop,[x,z]=pos
  if(![x,z,heading].every(Number.isFinite))return {...base,label:'稍等街景就绪'}
  const near=approach(site,x,z)
  const dir=directionTo(pos,site.zone,heading)
  if(!near.here)return {...base,glyph:dir.glyph,label:near.bearing+' · '+distanceText(near.distance)}
  // streetFrame only needs a camera for the clear() closure. Text checks
  // still require street-level footing, even when no renderer is available.
  const frame=streetFrame({x,z,camera:camera??{}})
  if(!frame.safe||Math.abs(frame.floor-site.zone[4])>.021)return {...base,label:'请回到人行道平地'}
  return {...base,here:true,...(panel?{label:'已到 · 可核验'}:inspect(site,frame))}
}
