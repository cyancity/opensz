import { MODULES, SLOTS, STYLES, readSlot } from '../../cars/plot/plotData.js'
import { contractById, taskStep, stepDistance, TASK_RANGE } from './contracts.js'
import { wantsTouch } from '../touch/device.js'

export const LEVELS=[0,40,155,360,660,1120,2000,3800]
export const RANKS=['初来深圳','街区新秀','独立接单','工作室主理人','品牌合伙人','城市创客','鹏城达人','城市合伙人']
export const levelOf = xp => LEVELS.filter(n=>xp>=n).length
export const yuan = n=>'¥'+n.toLocaleString('zh-CN')
const cap=n=>Math.min(100,Math.max(0,n))
const validInt=n=>Number.isSafeInteger(n) && n>=0
export const KITS={
  parking:{price:100,level:2,desc:'展出已购车辆'},
  garden:{price:160,level:2,desc:'水景与户外座椅'},
  studio:{price:1250,level:3,desc:'解锁大额商业订单'},
  home:{price:4200,level:3,desc:'免费过夜恢复体力'},
  villa:{price:36000,level:5,desc:'过夜并恢复全部心情'},
}
// 车辆为虚拟二手收藏价，建筑为天台建造包，不对应深圳商品房售价。
export const CARS=[
  ['city-hatch','城市两厢',36800,3],
  ['city-crossover','纯电跨界 SUV',189000,5],
  ['gpt-964-rs','964 Carrera RS',729000,6],
  ['gpt-992-gt3','911 GT3',1588000,7],
  ['gpt-aventador-svj','Aventador SVJ',5280000,8],
  ['gpt-revuelto','Revuelto',5860000,8],
  ['gpt-emira','Emira V6',568000,6],
  ['gpt-evija','Evija',13800000,8],
  ['gpt-m4-f82','M4 F82',268000,5],
  // 保留原始资产与价格，供旧存档识别。摩托车仅在车库展示。
  ['gpt-r1m','YZF-R1M',138000,5,true],
  ['gpt-r6','YZF-R6',57800,4,true],
  ['gpt-s1000rr','S 1000 RR',112000,5,true],
].map(([id,name,price,level,displayOnly=false])=>({id,name,price,level,vehicle:true,displayOnly}))
export function roadCarId(s,id=s.carId){
  return s.owned?.[id]===1&&CARS.some(c=>c.id===id&&!c.displayOnly)?id:null
}
// 开发期开放换车试驾。正式上线前改回 false，仅列出已拥有的上路车型。
// 不改资产、常用车或原有免费召车权限。
const DEV_ALL_CARS=true
export function switchableCars(s){
  return CARS.filter(car=>!car.displayOnly&&(DEV_ALL_CARS||s.owned?.[car.id]===1))
}
export const ASSETS=[...MODULES.map(m=>({...m,...KITS[m.id]})),...CARS]
export const assetById=id=>ASSETS.find(a=>a.id===id)
export const hasModule=(s,type)=>SLOTS.some(({id})=>s.layout[id]?.type===type)
export const hasHome=s=>hasModule(s,'home')||hasModule(s,'villa')

export const MIN=60_000, HOUR=60*MIN
export const IDLE_MS=4*HOUR
const IDLE_UNIT=5*MIN
export function idleIncome(s,now){
  if(!s.idle)return 0
  const elapsed=Math.max(0,Math.min(IDLE_MS,now-s.idle.start))
  return Math.max(0,Math.floor(elapsed/IDLE_UNIT)-s.idle.collected)
}
// 接受后不失效。首次随新手任务派发，后续有冷却，不和快进、睡觉的游戏时钟混用。
export const OFFERS=[
  {name:'新来深餐补',duration:30*MIN,count:1,pay:60,label:'30 分钟'},
  {name:'一天社区协作',duration:24*HOUR,count:3,pay:380,label:'24 小时'},
  {name:'双日创意市集',duration:48*HOUR,count:5,pay:960,label:'48 小时'},
]
export const offerOf=s=>OFFERS[s.offerIndex%OFFERS.length]
export function initialLife(){
  return {xp:0,closed:0,task:null,idle:null,offer:null,offerIndex:0,nextOffer:0,
    licensed:false,ridePass:true,owned:{},layout:{},carId:null,ledger:[],earned:0,spent:0}
}
export function parseLayout(input){
  if(!input || typeof input!=='object'||Array.isArray(input))throw Error('需要四格天台布局')
  if(Object.keys(input).some(id=>!SLOTS.some(s=>s.id===id)))throw Error('布局含未知地块')
  const layout={}
  for(const {id} of SLOTS){
    if(input[id]==null)continue
    const v=input[id], slot=readSlot(v)
    if(!slot || slot.rotation!==v.rotation || slot.style!==v.style ||
        Object.keys(v).some(k=>!['type','rotation','style'].includes(k)))throw Error(id+' 区的模块、朝向或风格无效')
    layout[id]=slot
  }
  return layout
}
export function parseMod(text){
  if(typeof text!=='string'||text.length>8192)throw Error('布局文件过大')
  const mod=JSON.parse(text)
  if(mod?.format!=='sz3-roof'||mod.version!==1)throw Error('请选择天台 MOD v1 文件')
  return parseLayout(mod.layout)
}
export function encodeMod(layout){
  return JSON.stringify({format:'sz3-roof',version:1,layout:parseLayout(layout)},null,2)
}
export function layoutIssue(s,layout){
  if(levelOf(s.xp)<2)return '达到 Lv.2 解锁天台'
  const used={}
  for(const v of Object.values(layout)){
    if(!v)continue
    const a=assetById(v.type)
    if(!a||a.vehicle)return '未知的建筑'
    if((s.owned[v.type]||0)<1 || levelOf(s.xp)<a.level)return '请先解锁并拥有'+a.name
    const key=v.type==='villa'?'home':v.type
    used[key]=(used[key]||0)+1
    if(used[key]>1)return key==='home'?'每座天台限一栋住宅':'每个模块只能放一次'
  }
  return ''
}
export function restoreLife(save){
  const s=initialLife()
  for(const k of ['xp','closed','earned','spent','offerIndex','nextOffer'])if(validInt(save[k]))s[k]=save[k]
  s.licensed=save.licensed===true
  s.ridePass=save.ridePass!==false
  for(const asset of ASSETS)if(save.owned?.[asset.id]===1 && levelOf(s.xp)>=asset.level)s.owned[asset.id]=1
  s.carId=roadCarId(s,save.carId)
  try {
    const layout=parseLayout(save.layout)
    if(!layoutIssue(s,layout))s.layout=layout
  }catch{ /* 只忽略损坏的布局 */ }
  const t=save.task
  if(validInt(t?.index)&&contractById(t.id)?.steps[t.index]){
    s.task={id:t.id,index:t.index,started:validInt(t.started)?t.started:0,until:0}
  }
  const idle=save.idle
  if(validInt(idle?.start)&&validInt(idle.collected)&&idle.collected<48)s.idle={start:idle.start,collected:idle.collected}
  const offer=save.offer
  if(validInt(offer?.start)&&validInt(offer.base)&&offer.base<=s.closed)s.offer={start:offer.start,base:offer.base}
  if(Array.isArray(save.ledger))s.ledger=save.ledger.filter(l=>typeof l?.label==='string'&&Number.isSafeInteger(l.amount)&&validInt(l.day)).slice(0,40)
  return s
}

export function moneyChange(s,amount,label){
  if(!Number.isSafeInteger(amount)||amount+s.money<0)throw Error('余额不足')
  return {money:s.money+amount,earned:s.earned+Math.max(0,amount),spent:s.spent+Math.max(0,-amount),
    ledger:[{label,amount,day:s.day},...s.ledger].slice(0,40)}
}
export function reward(s,amount,xp,label){
  const next=s.xp+xp
  return {...moneyChange(s,amount,label),xp:next,closed:s.closed+1}
}
const fail=message=>({ok:false,message})
const ok=(patch,message)=>({ok:true,patch,message})
export function contractIssue(s,c){
  if(!c)return '委托不存在'
  if(s.task||s.job||s.delivery)return '请先完成手头的工作'
  if(levelOf(s.xp)<c.level)return '需要 Lv.'+c.level
  if(c.business&&!s.licensed)return '请先完成经营登记'
  if(c.studio&&!hasModule(s,'studio'))return '请先建好摄影工作室'
  if(s.money<c.cost)return '周转金不足'
  if(s.stamina<c.energy)return '先吃饭或休息恢复体力'
  return ''
}

// 所有交易根据当前存档重算条件。UI、MOD 和任务文件都不能直接指定金额。
export function transact(s,a,now,pos){
  const level=levelOf(s.xp)
  switch(a.type){
    case 'accept':{
      const c=contractById(a.id)
      const reason=contractIssue(s,c)
      if(reason)return fail(reason)
      const pay=c.cost?moneyChange(s,-c.cost,c.title+' · 开工成本'):{}
      const first=c.steps[0]
      const hint=c.id==='welcome' && pos && stepDistance(first,pos)<TASK_RANGE
        ? '已到现场，'+(wantsTouch()?'点「交互」':'按 E ')+'继续核卡'
        : '前往'+first.name
      return ok({...pay,task:{id:c.id,index:0,started:now,until:0},panel:null},'已接单 · '+hint)
    }
    case 'answer':{
      const step=taskStep(s)
      if(!step || s.task.until || a.index!==s.task.index || a.id!==s.task.id)return fail('本环节已处理')
      if(stepDistance(step,pos)>TASK_RANGE)return fail('先到现场再处理')
      if(a.choice!==step.correct)return fail('再核对一下现场要求，可以重新选择')
      // 现场场景已经演完整段工作，不再原地等待。
      return ok({task:{...s.task,until:now+(a.scene?1:step.seconds*1000)},panel:null},step.title+(a.scene?' · 完成':' · 处理中'))
    }
    case 'finishStep':{
      const step=taskStep(s)
      if(!step||!s.task.until||now<s.task.until)return fail('尚未完成')
      if(stepDistance(step,pos)>TASK_RANGE)return ok({task:{...s.task,until:0}},'已离开现场，请返回后重试')
      const c=contractById(s.task.id),index=s.task.index+1
      if(index<c.steps.length)return ok({task:{...s.task,index,until:0}},'下一步 · '+c.steps[index].title)
      return ok({...reward(s,c.gross,c.xp,c.title+' · 验收回款'),task:null,stamina:cap(s.stamina-c.energy),
        mood:cap(s.mood+6),receipt:{id:c.id,at:now}},c.title+' · 净赚 '+yuan(c.gross-c.cost)+' · +'+c.xp+' XP')
    }
    case 'cancel':
      if(!s.task || s.task.until)return fail('当前无法取消')
      return ok({task:null},'已取消委托，已支付的成本不退回')
    case 'register':
      if(level<2 || s.licensed || !a.original || !a.authorized || !a.invoiced)return fail('请完成全部经营约定')
      return ok({licensed:true},'游戏内经营登记完成 · 可承接商业拍摄')
    case 'idle':
      if(s.idle)return fail('正在托管')
      return ok({idle:{start:now,collected:0}},'已开始自助寄存柜托管，离线也能累积')
    case 'collectIdle':{
      const amount=idleIncome(s,now)
      if(!amount)return fail('每满 5 分钟结算 ¥1')
      const collected=s.idle.collected+amount
      return ok({...moneyChange(s,amount,'寄存柜分成'),idle:collected>=48?null:{...s.idle,collected}},'寄存柜分成 +'+yuan(amount))
    }
    case 'joinOffer':
      if(s.offer||now<s.nextOffer)return fail('暂无新派单')
      return ok({offer:{start:now,base:s.closed}},'已报名 · 完成工作并等待项目结束后领取')
    case 'claimOffer':{
      const offer=offerOf(s)
      if(!s.offer||now<s.offer.start+offer.duration||s.closed-s.offer.base<offer.count)return fail('项目条件尚未达成')
      return ok({...moneyChange(s,offer.pay,offer.name),offer:null,offerIndex:s.offerIndex+1,nextOffer:now+6*HOUR},offer.name+' +'+yuan(offer.pay))
    }
    case 'purchase':{
      const asset=assetById(a.id)
      if(asset?.displayOnly)return fail('摩托车仅供车库展示，不开放购买')
      if(!asset||level<asset.level)return fail('未达到购买等级')
      if(s.owned[a.id])return fail('已经拥有该资产')
      if(s.money<asset.price)return fail('余额不足')
      const patch={...moneyChange(s,-asset.price,asset.name),owned:{...s.owned,[a.id]:1}}
      if(asset.vehicle)patch.carId=a.id
      if(a.slot && !asset.vehicle){
        if(!SLOTS.some(t=>t.id===a.slot))return fail('无效地块')
        const layout={...s.layout,[a.slot]:{type:asset.id,rotation:0,style:STYLES[0].id}}
        const reason=layoutIssue({...s,...patch},layout)
        if(reason)return fail(reason)
        patch.layout=layout
      }
      return ok(patch,'已购入'+asset.name)
    }
    case 'park':
      if(!s.owned[a.id]||!assetById(a.id)?.vehicle)return fail('尚未拥有这辆车')
      if(!roadCarId(s,a.id))return fail('摩托车仅供车库展示，不能设为常用车')
      return ok({carId:a.id},'已设为常用车')
    case 'build':{
      let layout
      try{layout=parseLayout(a.layout)}catch(e){return fail(e.message)}
      const reason=layoutIssue(s,layout)
      if(reason)return fail(reason)
      return ok({layout},'天台布局已保存')
    }
    case 'rest':
      if(!hasHome(s)||s.job||s.delivery||s.task?.until)return fail('暂时无法在天台休息')
      return ok({minute:480,day:s.day+1,stamina:100,hp:100,satiety:cap(s.satiety-15),
        mood:hasModule(s,'villa')?100:cap(s.mood+25)},'已在家休息至次日 08:00')
    default:return fail('无效操作')
  }
}
