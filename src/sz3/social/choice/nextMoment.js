// A line in the existing itinerary. No position, messages, invitations or
// pending actions are carried from one scene (or one pair) to the next.
const visits = {
  1: {id:'lift',line:'到了印力中心一楼电梯口，试试同时比个心？'},
  2: {id:'soundwalk',name:'下一班车来之前',line:'车声和鸟鸣，你们会选哪一声收尾？',solo:'留一段自己喜欢的站前声音。'},
  3: {id:'flower',name:'给换乘的人留一只手',line:'试试一人拿花，一人看换乘路线。',solo:'一个人也能试包，记得留一只手看路线。'},
  4: {id:'cardstage',name:'散场后还演一场',line:'会展北门还有一场影戏。谁来演，谁来鼓掌？',solo:'自己也能演，选上楼还是下楼。'},
  across: {id:'narrative',name:'会展散场最后一班车',line:'从会展北门望过去，谁先认出皇庭南门的弧线？',solo:'自己也能认路，拍下沿途的三个路标。'},
  roof: {id:'deck',line:'一起看远处的窗，猜猜对方挑了哪一扇？'},
}
for(const item of Object.values(visits))Object.freeze(item)

export function nextMoment({m,state,isCurrent,scene,peerScene,foreground,busy,active}={}){
  if(!foreground||busy||!state||!['together','phone'].includes(state.panel)||
    scene!==peerScene||!['roof','street'].includes(scene))return null
  if(state.ride||state.portrait||state.task||state.job||state.delivery||state.route||active)return null
  if(m?.stage!=='live'||m.chat!=='live'||!m.partner||m.id===m.partner||m.choice||
    m.talkGate||m.error||m.pair||m.portrait||m.duet)return null
  const v=m.voice
  if(v?.active||v?.pending||v?.receiving||v?.unread)return null
  if(!m.people?.some(p=>p.id===m.partner&&p.online&&!p.hidden))return null
  const {stops,outing}=m
  if(!Array.isArray(stops)||stops.length!==2||stops[0]===stops[1]||
    !stops.every(id=>Number.isInteger(id)&&id>=1&&id<=4)||!isCurrent?.(stops)||
    !Array.isArray(outing?.items)||outing.items.length!==2)return null
  // Host card order does not tell us when the two people met.
  const ids=stops.filter((_,i)=>outing.items[i]?.met===true)
  if(!ids.length||ids.length!==outing.count)return null
  if(scene==='roof')return ids.includes(1)&&state.panel==='together'?visits.roof:null
  if(ids.includes(3)&&ids.includes(4))return visits.across
  const here=stops.find((id,i)=>id!==1&&ids.includes(id)&&outing.items[i].status==='both')
  const street=here??[3,4,2].find(id=>ids.includes(id))
  return street?visits[street]:state.panel==='together'?visits[1]:null
}
