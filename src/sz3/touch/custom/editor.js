import {bikeKeys,motorMode} from '../bicycle.js'
import {editLayout} from './layout.js'
import {resetPage} from './profile.js'

const walk={
  left:'交互',right:'跳跃',gesture:'动作',view:'视角',run:'锁跑',
  car:'附近1',near2:'附近2',near3:'附近3'
}
const bike=Object.fromEntries(bikeKeys.map(k=>[k.slot,k.label]))
const drive={left:'刹车',right:'油门',park:'手刹',horn:'喇叭',car:'下车',view:'视角'}
export const namesOf=kind=>motorMode(kind)?drive:kind==='bicycle'?bike:walk

export const problem={
  zone:'请避开摇杆和转向区',turns:'单手模式请沿原来一侧上下移动',
  hand:'请给手持物品留出位置',buttons:'两个按钮太近，请再挪开一点',
  bounds:'请避开顶部和屏幕边缘',paddles:'这里要留给换挡拨片',meter:'请避开车速仪表',
  map:'请避开小地图',viewport:'可用区域太小，请旋转或放大窗口',
  fallback:'原布局不适配，请先恢复默认',slot:'请先选择按键',
  minimum:'已达最小尺寸',maximum:'已达最大尺寸',
  storage:'本机保存失败，原布局仍有效'
}

export function describe(kind,slot){
  if(kind==='walk'){
    if(['car','near2','near3'].includes(slot))return '附近键按顺序显示上车、坐下或对话'
    if(slot==='right')return '跳跃与滑铲共用此位置'
    if(slot==='view')return '视角与左歪头共用此位置'
    if(slot==='run')return '锁跑与右歪头共用此位置'
  }
  return '拖动或用方向键移位，± 缩放'
}

export function draftOf(profile){
  return {profile,history:{}}
}

// All edits stay in the dialog. Undo applies to the visible page; rotating
// or switching control schemes must never undo an invisible page instead.
export function changePage(draft,page,next){
  const pages=draft.profile.pages
  const history=draft.history[page]||[]
  if(next===undefined){
    if(!history.length)return draft
    const profile=resetPage(draft.profile,page)
    const prior=history.at(-1)
    if(prior)profile.pages[page]=prior
    return {profile,history:{...draft.history,[page]:history.slice(0,-1)}}
  }
  if(next===null&&!pages[page])return draft
  const profile=next??resetPage(draft.profile,page)
  return {profile,history:{...draft.history,[page]:[...history.slice(-31),pages[page]]}}
}

export function dragChange(draft,view,slot,rect,dx,dy){
  if(!Number.isFinite(dx+dy))return {draft,error:problem.bounds}
  const x=rect.left+rect.width/2+dx
  const y=rect.bottom+rect.height/2-dy
  const result=editLayout(view,draft.profile,slot,{x,y})
  if(!result.ok)return {draft,error:problem[result.reason]||'位置冲突，请换个位置'}
  return {draft:changePage(draft,result.page,result.profile)}
}
