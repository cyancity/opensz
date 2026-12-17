import { SPAWN, LOC_MAP, free } from '../locations.js'
import { expoArrival } from '../geo/expoMetro.js'
import { roadZ } from '../avenue/axis.js'

const spot=(name,x,z)=>({name,pos:free(x,z)})
const avenue=(name,x,d=1)=>spot(name,x,roadZ(x,d)+d*2.51)
const station={name:'福田站 · 南侧出站口',pos:SPAWN}
const guide=avenue('益田路口 · 引导台',-81.9)
const west=avenue('投资大厦 · 公交站',-130.9)
const plaza=avenue('市民广场 · 花带',-10)
const east=avenue('市民广场 · 公交站',45.8)
const expo={...LOC_MAP.job_expo,name:'会展中心 · 北门'}
const exitD={name:'会展中心站 · D 口',pos:expoArrival.pos}
const hall=spot('会展中心 · 服务台',11,-35)
const shop=LOC_MAP.shop_store
const park=LOC_MAP.shop_mall
const tower={...LOC_MAP.job_pingan,name:'平安金融中心 · 大堂'}
const south=spot('市民中心 · 南广场',13,-166)
const roof={...LOC_MAP.cafe,name:'印力中心 · 电梯口'}
const market=LOC_MAP.shop_sams

export const TRANSIT=[
  {...station,id:'avenue',label:'福田站',note:'深南大道 · 益田路',yaw:-1.05},
  {...plaza,id:'square',label:'市民广场',note:'中轴花带 · 南广场',yaw:-1.42},
  {...avenue('香蜜湖 · 南侧步道',-488),id:'lake',label:'香蜜湖',note:'深南大道 · 香蜜湖段',yaw:1.07},
  {...exitD,id:'expo',label:'会展中心',note:'D 口 · 中心五路东侧',yaw:expoArrival.yaw},
  {...park,id:'park',label:'购物公园',note:'商场 · 平安金融中心',yaw:-1.83},
  {...LOC_MAP.home_apt,id:'home',label:'岗厦',note:'青年公寓',yaw:1.3},
  {...roof,id:'lift',label:'侨香',note:'印力中心 · 天台电梯',yaw:1.65},
]
// 分享链接可以从广场南门起步，站点列表只呈现真实的换乘目的地。
export function stopById(id){
  if(id==='wongtee')return {id,pos:[-1,-44.9],yaw:0,pitch:.20}
  if(id==='nayuki'||id==='mcdonalds'){
    const loc=LOC_MAP[id==='nayuki'?'shop_milktea':'shop_mcdonalds']
    return {id,pos:loc.pos,yaw:loc.front.yaw,pitch:-.105}
  }
  return TRANSIT.find(t=>t.id===id)
}
const step=(place,title,brief,choices,correct,seconds=4)=>({
  name:place.name,pos:place.pos,title,brief,choices,correct,seconds,
})
// 所有报价都是游戏委托。班次按工时结算，承包价按整项订单结算。
// 选择题只模拟业务操作，不要求提交真实姓名、证件或照片。
export const CONTRACTS=[
  {
    id:'welcome',title:'福田站迎宾',category:'入门',client:'福田站出行服务台',level:1,
    gross:84,cost:0,xp:40,energy:8,estimate:'1–2 分钟',basis:'3 小时 × ¥28',note:'核对指引，把换乘卡送到路口。',
    steps:[
      step(station,'核对换乘卡','第一批旅客要从福田站去会展中心。桌上有三叠卡片，你会带哪一叠？',['机场出发须知','会展中心换乘指南','退票流程'],1),
      step(guide,'交接引导台','沿南侧人行道向东，把换乘卡交给戴工牌的同事。',['清点并登记交接','放在路边就走'],0,5),
    ],
  },
  {
    id:'stock',title:'便利店早班',category:'兼职',client:'好邻居便利店',level:1,
    gross:108,cost:0,xp:45,energy:12,estimate:'1–3 分钟',basis:'4 小时 × ¥27',note:'到货验收，按保质期上架并核对库存。',
    steps:[
      step(shop,'冷柜收货','司机送来二十盒鲜奶，其中两盒外包装破损。',['整箱上架','拆开后散卖','隔离破损商品并登记退货'],2,6),
      step(shop,'核对入库单','新到二十盒，退回两盒，实际入库多少？',['20 盒','18 盒','22 盒'],1,5),
      step(shop,'补货陈列','把冷柜里临近到期、尚可销售的那一排放在哪里？',['前排先取','最后一排'],0,6),
    ],
  },
  {
    id:'expo',title:'展会签到与引导',category:'兼职',client:'会展中心会务组',level:1,
    gross:152,cost:0,xp:55,energy:15,estimate:'2–5 分钟',basis:'4 小时 × ¥38',note:'领取证件，核对来宾名单，分流入场。',
    steps:[
      step(exitD,'接收电子名单','主办方已提供签到系统，临时工作人员需要准备什么？',['把名单发到群里','登录分配的临时账号'],1),
      step(expo,'布置入口','预约观众和现场登记的来宾同时抵达。',['分成预约与登记两列','全部堵在一个闸机前'],0,7),
      step(hall,'收班交接','还有三名来宾尚未签到。',['替他们勾选到场','注销账号并提交实际人数'],1,6),
    ],
  },
  {
    id:'survey',title:'深南大道步行调查',category:'外勤',client:'城市观察小组',level:2,
    gross:236,cost:12,xp:70,energy:17,estimate:'3–6 分钟',basis:'调查费 ¥236 · 交通与打印 ¥12',note:'从公交站走到市民广场，做一份无障碍出行记录。',
    steps:[
      step(west,'记录站台','记录这次步行的起点。站牌上的道路是？',['滨河大道','深南大道','福华路'],1),
      step(guide,'检查导向','发现一处路口的导向牌可能被枝叶挡住，怎么记录？',['记下方位和遮挡时段','凭印象直接给满分'],0),
      step(plaza,'核对步行环境','哪一组信息更能帮助推婴儿车的家庭？',['楼盘售价','广告数量','缘石坡道与过街距离'],2),
      step(south,'提交走访表','把观察与推测分开，提交现场记录。',['只提交已核实的数据','把未走路段也填满'],0,6),
    ],
  },
  {
    id:'software',title:'商户小程序验收',category:'技术',client:'福田软件服务商',level:2,
    gross:480,cost:0,xp:85,energy:19,estimate:'2–4 分钟',basis:'4 小时 × ¥120',note:'用测试账号验证一笔订单，带结果到写字楼交付。',
    steps:[
      step(park,'确认需求','商场要求新人券每人只核销一次。先准备哪种测试数据？',['借用顾客账号','两组独立的模拟订单'],1),
      step(park,'复核金额','消费 ¥135，满足满百减二十，付款后应显示多少？',['¥105','¥125','¥115'],2,7),
      step(tower,'交付结果','第二次用券仍然成功，应怎样交付？',['记录复现步骤，修复后复测','标记通过并上线'],0,10),
    ],
  },
  {
    id:'photo',title:'商铺产品拍摄',category:'创业',client:'购物公园品牌店',level:2,business:true,
    gross:1080,cost:240,xp:105,energy:18,estimate:'3–6 分钟',basis:'12 张 × ¥90 · 器材与道具 ¥240',note:'登记工作室、取得授权，按合同交付 12 张商品图。',
    steps:[
      step(park,'签订拍摄单','本次委托只包含店内商品图，店方尚未授权拍摄顾客。',['直接拍顾客试穿','确认商品和用途，避开顾客面部'],1),
      step(park,'布光与样片','客户要突出织物纹理，哪种样片最方便双方验收？',['同一背景下的侧光特写','大面积滤镜覆盖商品'],0,9),
      step(tower,'选片与结算','交付 12 张，每张 ¥90，器材与道具成本 ¥240，这单净收入多少？',['¥1,080','¥940','¥840'],2,8),
    ],
  },
  {
    id:'catalog',title:'会展新品图册',category:'创业',client:'原创家居参展商',level:3,business:true,studio:true,
    gross:5200,cost:1120,xp:175,energy:26,estimate:'4–9 分钟',basis:'整包 ¥5,200 · 印刷、协作 ¥1,120',note:'建好摄影工作室后，承接打样、拍摄与成册订单。',
    steps:[
      step(expo,'确认版权范围','客户提供了第三方素材，尚未附授权。',['先核对授权，缺失的换原创','沿用去年的素材即可'],0),
      step(hall,'核对货号','四组新品，每组六款，每款需要两张图。',['24 张','48 张','12 张'],1,9),
      step(tower,'打样确认','样本颜色偏暖，客户要求统一偏差。',['照旧批印','把对比度调满','校准色卡，复打小样'],2,8),
      step(expo,'交付成册','验收数量与颜色均合格，尾款怎么处理？',['确认签收、开票并记账','只口头约定'],0,10),
    ],
  },
  {
    id:'retainer',title:'连锁门店全季视觉',category:'创业',client:'深圳生活方式品牌',level:5,business:true,studio:true,
    gross:26800,cost:7900,xp:290,energy:36,estimate:'8–18 分钟',basis:'季度包 ¥26,800 · 团队、出片与差旅 ¥7,900',note:'跨三个商圈交付季度素材。可搭地铁赶场，先留足周转金。',
    steps:[
      step(market,'签署季度合同','范围含三场拍摄，客户提出临时加拍。',['直接免单','增补交付清单并双方确认'],1,6),
      step(roof,'确认拍摄场地','屋顶只允许在预约时段拍摄。',['向场地确认档期与授权','直接搬设备上楼'],0,10),
      step(park,'交接商品','八个系列，每个系列需要三组图，共几组？',['11','16','24'],2,12),
      step(east,'核对户外素材','审核外景样片时发现路人的清晰正脸。',['补授权或换无人物镜头','直接公开'],0,10),
      step(tower,'核对成本','本季团队、出片和差旅合计 ¥7,900，合同金额 ¥26,800。',['净收入 ¥19,900','净收入 ¥18,900','净收入 ¥26,800'],1,9),
      step(expo,'最终验收','撤展前交付归档包。',['只发预览图','删掉合同','交付源文件、授权和发票'],2,10),
    ],
  },
]
export const contractById=id=>CONTRACTS.find(item=>item.id===id)
export const taskStep=state=>contractById(state.task?.id)?.steps[state.task?.index]
export const stepDistance=(step,pos)=>Math.hypot(step.pos[0]-pos[0],step.pos[1]-pos[1])
export const TASK_RANGE=1.85
