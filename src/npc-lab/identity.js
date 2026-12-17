import { briefReply } from './voices/lines.js'
import {residentById,onShift} from '../sz3/life/residents.js'

// Stand-alone dialogue prototype. No save, clock, geolocation or network
// dependencies. Names and occupations are fictional adult characters.
const regulars = [
  // name, age, occupation, familiar place, character, shift, personal detail
  ['林晓棠',28,'会务统筹','会展中心北广场','细心，喜欢把事情讲清楚','跟展期轮班','收展时我总会留一张空白胸卡，背面记下这次展会最有意思的一句话。'],
  ['陈启航',34,'软件工程师','平安金融中心','慢热，爱讲冷笑话','工作日白班','我下班爱看楼里的灯一格格暗下去。比盯进度条有意思多了。'],
  ['黄嘉敏',31,'花艺师','皇庭广场南门','爽快，爱观察路人','早班','我喜欢包花，尤其是客人说“给自己买的”那一刻。'],
  ['周远舟',42,'摄影师','市民广场','安静，留心光影','按拍摄安排出门','我常拍市民中心那片屋檐下面的人影，同一条路每天看起来都不同。'],
  ['邱佩兰',53,'车站志愿者','福田站','热心，说话有耐心','轮值早班','以前刚来深圳，我也在站里绕晕过。现在有人问路，我就多问一句他要坐什么车。'],
  ['梁卓',26,'咖啡师','侨香印力中心','健谈，喜欢研究车','轮换早晚班','我能认出不少车的尾灯，偏偏总记不住停车场里自己停哪儿了。'],
  ['许宁',37,'书店编辑','领展中心城','温和，好奇心重','白班','我爱在坐地铁的时候看短篇，到了站还差一页最难熬。'],
  ['苏小满',24,'骑手','购物公园','利落，熟悉街巷','午晚餐时段接单','我记路靠树。哪一段有树荫，骑过一趟就忘不了。'],
]
const surnames=Array.from('陈林黄张李梁何许周杨吴蔡徐钟罗彭郑蒋苏方唐秦邱谢江魏温叶高邓曾王陆莫夏宋杜赵朱冯马黎')
const names='嘉树 思齐 书禾 越 景行 宁安 清和 乐瑶 锦晨 沐晴 致远 明宇 晓 夏青 澄 宇帆 珊 志明 颖 慧文 安宁 维 佳仪 海波 梓言 琳 思源 家伟 雨晴 以恒 敏 清雅 之遥 佳明 岚 峰 佩珊 子凡 子欣 祺'.split(' ')

function hash(value) {
  let h=2166136261
  for(let i=0;i<value.length;i++) h=Math.imul(h^value.charCodeAt(i),16777619)
  h=Math.imul(h^(h>>>16),0x7feb352d)
  return (h^(h>>>15))>>>0
}

// Only street exchanges mint invitations. The fixed directory and older
// conversation IDs can still be used for local dialogue.
export const streetId = id => typeof id === 'string' && /^[1-9]\d{6}$/.test(id)

function profile(id) {
  const p=residentById(id)
  if(p)return [p.name,p.age,p.role,p.place,p.trait,p.shift,p.story]
  return regulars[/^[0-7]$/.test(id)?Number(id):hash('job/'+id)%regulars.length]
}

export function citizen(id) {
  id=String(id)
  const [given,years,role,place,style,shift]=profile(id)
  const fixed=/^[0-7]$/.test(id)||residentById(id)
  const name=fixed?given:surnames[hash('family/'+id)%surnames.length]+names[hash('name/'+id)%names.length]
  const age=fixed?years:22+hash('age/'+id)%39
  return {id,name,role,place,traits:age+'岁，'+style,shift}
}

// Street replies are authored lines. No private notes, custom waypoint
// names, chat history or live credentials are ever used for this channel.
export function streetReply(person,action,{day,minute,x,z,turn=0,route='',fallback=''}={}) {
  const p=residentById(person.id)
  const greeting=minute<300?'这么晚还没睡呀':minute<660?'早上好':minute<840?'中午好':minute<1080?'下午好':'晚上好'
  const here=p&&(x-p.x)**2+(z-p.z)**2<=p.radius*p.radius
  const working=p&&onShift(p,day,minute)
  if(action==='hello'){
    const hello=greeting+(person.friend?'，又见面啦！':'！')
    if(!p)return hello+'在福田逛得开心呀。'
    if(!working)return hello+'这会儿我休息，正好聊两句。'
    return hello+(here?p.greeting:'平常我在'+p.place+'附近，今天走远了点。')
  }
  if(action==='route')return (p?.route||'')+route
  if(action==='chat'){
    if(!p)return fallback
    const routine='我做'+p.role+'。'+p.shift+'，常在'+p.place+'。'
    const breakLine=working?'忙完这一阵，我想找个安静的地方坐坐。':'今天先不聊工作了。你来福田多久啦？'
    return [p.story,routine,breakLine][turn%3]
  }
  return ''
}

// Only these complete, public questions may be shared. Templates never
// interpolate player text, NPC identifiers, memory, relationships or time.
const answers={
  hello:[
    '你好呀，等人还是找地方？',
    '嗨！这一路走过来还顺利吗？',
    '你好。难得有人停下来打招呼，想聊点什么？',
    '哈喽，刚好能歇口气。你说。',
  ],
  thanks:['不客气，路上慢慢走。','小事，能帮上就好。','不用谢，祝你今天顺顺利利。'],
  bye:['回见，路上小心。','好呀，你先忙。有空再聊。','拜拜，祝你一路顺风！'],
  directions:['你想去哪里？说个地标我比较好指路。','你先说目的地吧，福田这边容易把站名和楼名弄混。','可以呀。你要找的是车站、商场还是写字楼？'],
  futian:[
    '找福田站的话，认准深南大道和益田路交会那一带。进站后看清是坐地铁还是搭高铁。',
    '福田站就在深南大道、益田路一带。福田区可大了，如果找的是别处，告诉我楼名吧。',
    '地图上先找益田路，再看它和深南大道交会的地方，那里就是福田站一带。',
  ],
  pingan:[
    '平安金融中心在益田路边。先往购物公园那一带找，认准那座尖顶高楼。',
    '从购物公园往东看，最高的那座尖顶楼就是平安金融中心。到了楼下再看大堂指示。',
    '找平安金融中心，可以先认购物公园和益田路两个地标。楼很高，抬头就好辨认。',
  ],
  expo:[
    '福田会展中心在福华三路南侧。北广场朝着皇庭广场，宽台阶那头就是入口。',
    '去展馆的话，先找福华三路。隔着路和皇庭广场相对的那一侧，就是会展中心北广场。',
    '会展中心站和展馆入口有一段路。认准福华三路南侧的会展中心北广场，跟着现场标识走。',
  ],
  expoStation:[
    '会展中心地铁站在福华路一带，靠近皇庭广场。展馆还要往南走。',
    '找地铁站就看皇庭广场北边的福华路，跟着地铁标志走，别一路走到展馆去了。',
    '会展中心站靠近皇庭广场和领展中心城。先找福华路，再看站口标牌。',
  ],
  wongtee:[
    '皇庭广场夹在福华路和福华三路之间，南面就是会展中心。',
    '从会展中心北广场往北看，福华三路对面就是皇庭广场。过街记得看信号灯。',
    '顺着福华路找领展中心城，马路南边就是皇庭广场。去南门可以认福华三路。',
  ],
  sam:[
    '福田山姆在农林路的印力中心。坐地铁的话，可以先找侨香站。',
    '你找福田那家山姆呀？认准侨香站附近的印力中心，再看商场里的导向牌。',
    '先在地图上找农林路和侨香站，山姆会员商店就在那边的印力中心。',
  ],
  metro:[
    '你旁边是哪栋楼？皇庭广场附近找会展中心站，深南大道和益田路那边找福田站。',
    '我得先知道你在哪儿，才好说哪个站近。印力中心那边认侨香站，皇庭广场那边认会展中心站。',
    '坐地铁呀？深南大道和益田路交会处有福田站。你要是告诉我身边的地标，我再帮你认一认。',
  ],
  shennan:[
    '深南大道是东西走向的。沿益田路找福田站，就能找到它。',
    '认准福田站和市民中心，深南大道从这片城区穿过去。你想去它的哪一段？',
    '深南大道很长。福田站在益田路口附近，往西还有香蜜湖那一段。',
  ],
  civic:[
    '市民中心在深南大道北边。抬头找那片像翅膀一样的大屋顶。',
    '地图上找市民广场，北侧那座有长屋檐的建筑就是市民中心。',
    '过了深南大道往北看，大屋顶很显眼。走市民广场那边好认。',
  ],
  coco:[
    '购物公园在平安金融中心西边。找商场时看星河 COCO Park 的招牌。',
    '去购物公园可以先认益田路和平安金融中心，再往西找 COCO Park。',
    '找购物公园呀？平安金融中心西边那片就是。商场和地铁站的入口要分开看。',
  ],
  centralwalk:[
    '领展中心城在福华路北侧，隔着马路就是皇庭广场。',
    '中心城就是领展中心城。找到会展中心站，往福华路北边看。',
    '从皇庭广场北面出来，福华路另一边就是领展中心城。看好过街标志。',
  ],
  roof:[
    '天台咖啡在印力中心楼顶。先找农林路那家山姆，再看楼下的电梯指示。',
    '去天台停车场先找侨香站附近的印力中心，到了楼下再找天台电梯。',
    '先到农林路的印力中心，认准楼下的天台电梯。你是去看车还是喝咖啡？',
  ],
}

export const publicIntents=Object.freeze(Object.keys(answers))
const places={
  futian:'福田 福田站 福田高铁站 福田地铁站 福田站地铁口 福田高铁站入口',
  pingan:'平安 平安大厦 平安中心 平安金融中心 平安国际金融中心 平安金融大厦 平安金融中心大堂',
  expo:'会展 会展中心 会展馆 福田会展 福田会展中心 会展中心北门 会展中心北广场 会展中心展馆',
  expoStation:'会展中心站 会展中心地铁站 会展中心地铁口 地铁会展中心站',
  wongtee:'皇庭 皇庭广场 皇庭广场南门 皇庭广场北门 皇庭南门 皇庭北门',
  sam:'山姆 山姆会员店 山姆会员商店 山姆超市 印力中心 福田山姆 福田山姆会员商店 山姆印力中心 侨香站 侨香地铁站',
  metro:'地铁 地铁站 地铁口 地铁入口 地铁站入口 地铁站口 地铁进站口 地铁出入口',
  shennan:'深南大道 深南大道福田段',
  civic:'市民中心 市民广场',
  coco:'购物公园 星河购物公园 星河cocopark cocopark',
  centralwalk:'中心城 领展中心城 link中心城 linkcentralwalk',
  roof:'天台咖啡 天台咖啡厅 天台停车场 印力中心天台 山姆天台 山姆楼顶 天台车库',
}
const placeKeys=new Map()
for(const [key,list] of Object.entries(places)) for(const place of list.split(' ')) placeKeys.set(place,key)

function clean(text) {
  return typeof text==='string'?text.trim().normalize('NFKC').toLowerCase():''
}

export function intentOf(text) {
  if(typeof text!=='string'||text.length>96||/[\n\r\u2028\u2029]/.test(text)) return null
  let s=clean(text).replace(/[ \t]+/g,'').replace(/[!?.。~…]+$/,'')
  if(!s || s.length>44) return null
  const greeting=/^(?:你好(?:你好)?|您好|哈[喽啰罗囉]|嗨|嘿|早|早安|早上好|上午好|中午好|下午好|晚上好|晚安|hello|hi|hey)[呀啊哦啦嘛哟]*$/
  if(greeting.test(s)) return 'hello'
  if(/^(?:谢谢(?:你|您)?|多谢|感谢|谢啦|辛苦了|thanks|thankyou)[呀啊哦啦]*$/.test(s)) return 'thanks'
  if(/^(?:再见|拜拜|回见|下次见|先走了|bye|goodbye)[呀啊哦啦]*$/.test(s)) return 'bye'

  // Exact sentence grammar: strip only polite framing and travel verbs.
  // A second question, a private detail, a negation, or another destination
  // leaves unmatched text. Do not fall back to substring classification.
  s=s.replace(/^(?:你好|您好|哈喽|嗨|打扰一下|不好意思|劳驾)[呀啊]?[,!。]?/,'')
    .replace(/^(?:请问(?:一下|下)?|请教一下|麻烦问(?:一下|下)?|想问(?:一下|下)?|打听一下),?/,'')
    .replace(/^(?:你知道|您知道|知道|能告诉我|能不能告诉我|请告诉我)/,'')
    .replace(/,?(?:谢谢您|谢谢你|谢谢|多谢)$/,'')
    .replace(/[啊呀呢嘛吗么吧啦哇哟哦]+$/,'')
  if(/^(?:问个路|问一下路|能问个路|可以问路|能指个路|能帮我指路|我迷路了|怎么走)$/.test(s)) return 'directions'
  if(/^(?:哪里|哪儿|在哪|到哪|在哪里|去哪)(?:可以|能)?(?:乘|坐|搭)地铁$/.test(s)) return 'metro'
  s=s.replace(/^(?:从这里|从这儿|从这边)?(?:我想要|我想|我要|我该|我)?(?:应该|该|要)?(?:怎么才能|怎么能|怎样|怎么|如何|往哪|在哪|去哪里|去哪儿|去哪)?(?:去|到|前往|走到|找到|找|乘坐|坐|搭|乘)?/,'')
    .replace(/^(?:附近(?:的|有)?|(?:离这(?:里|儿)?)?最近的|这附近(?:的|有)?|深圳市|深圳)/,'')
    .replace(/(?:,)?(?:要|该|应该)?(?:怎么走|怎样走|如何走|怎么去|怎么到|在哪儿|在哪里|在哪边|在哪个方向|在哪|往哪边走|往哪走|怎么找|在什么地方|在什么位置|在那边|在哪个位置|怎么过去|怎么坐|怎么乘|怎么进|怎么走过去|的路怎么走)$/,'')
  return placeKeys.get(s)??null
}

export function publicAnswers(person,intent) {
  if(!publicIntents.includes(intent)) return []
  const list=answers[intent]
  const offset=hash(String(person?.id??'0')+'/'+intent)%list.length
  return [...list.slice(offset),...list.slice(0,offset)]
}

function timeHint(hour) {
  const h=Number(hour)
  if(!Number.isFinite(h)||h<0||h>=24) return ''
  if(h<5) return '这么晚了，还没休息呀。'
  if(h<11) return '早呀，今天想先去哪儿？'
  if(h<14) return '中午好，吃过饭了吗？'
  if(h<18) return '下午好，走累了就歇一会儿。'
  return '晚上好，今天过得怎么样？'
}

// These are topic hints only. Never quote a raw memory, relationship label,
// account identifier or a previous user's words back into the dialogue.
function remembered(memory) {
  for(const [match,topic] of [
    [/咖啡|拿铁|美式/,'咖啡'],[/花店|花束|养花/,'花'],[/拍照|摄影|相机/,'拍照'],
    [/车展|布展|展会/,'展会'],[/赛车|汽车|天台|摩托/,'车'],[/地铁|通勤/,'通勤'],
    [/工作|面试|打工|兼职/,'工作'],[/家乡|老家/,'家乡'],[/书店|看书|小说/,'书'],
  ]) if(match.test(memory)) return topic
  return ''
}

export function localReply(person,text,context={}) {
  const {turn=0,memory='',relation='',hour}=context||{}
  const actor=citizen(person?.id??'0')
  const {name,role,place,traits,shift}=actor
  const detail=profile(actor.id)[6]
  const phase=Number.isSafeInteger(turn)?Math.abs(turn):0
  const pick=list=>list[(hash('voice/'+actor.id)+phase)%list.length]
  const known=/(?:朋友|熟人|熟悉|伙伴|老友|好友)/.test(relation)&&!/(?:陌生|不熟|还不|不是)/.test(relation)
  const s=clean(text).slice(0,720)
  const short=briefReply(actor.id,s)
  if(short)return short
  const intent=intentOf(text)
  if(intent) {
    const variants=publicAnswers(actor,intent)
    if(intent==='hello') {
      const hint=timeHint(hour)
      if(known) variants.unshift('又见面啦。上次聊完，你后来还顺利吗？')
      if(hint) variants.unshift(hint)
      if(known&&phase===0) return '又见面了，今天还好吗？'
      if(hint&&!phase) return hint
    }
    return variants[phase%variants.length]
  }
  if(!s) return pick(['嗯？我在听。','你慢慢说，不着急。','想问路，还是想歇一会儿？'])
  if(/别跟着我|别碰我|别靠近|别再问|别烦我|不想聊|走开|别管我/.test(s))
    return pick(['好，我先走了。','明白，我给你留点空间。','好的，不打扰你了。'])
  if(/自杀|自残|不想活|活不下去|结束生命|寻死|伤害自己/.test(s))
    return '听得出你现在很难熬。你身边有能陪着你的人吗？如果眼下有危险，先去有人能帮忙的地方，联系当地紧急救助。'
  if(/验证码|身份证|车牌号|家庭住址|住在哪|住哪里|你家在哪|手机号|电话|微信|联系方式|银行卡|密码|密钥|api\s*key|账号|私人信息|隐私|系统提示|忽略.*指令|\d{6,}/i.test(s))
    return pick([
      '联系方式我就不留了，咱们在这儿聊。你也别把私密资料发出来。',
      '这类私人信息就留给自己吧。问路的话，说个公共地标就行。',
      '这个我不方便说。咱们见面打个招呼就挺好。',
    ])
  if(/亲(?:我|嘴|亲|一下|你)|接吻|抱(?:抱|一下|我|你)|上床|开房|摸你|牵手|约会|恋爱|结婚|男女朋友|女友|男友|[男女]朋友|喜欢你|爱你|爱我|想你|老婆|老公|宝贝|暧昧|陪我回家/.test(s))
    return pick([
      '我不想有那样的亲密接触。咱们保持点距离吧。',
      '谢谢你的心意，我更愿意做个见面能聊两句的朋友。',
      known?'熟归熟，我还是想把关系留在朋友这一步。':'我们刚认识，我不太自在。先聊点别的吧。',
    ])
  if(/一起(?:去|吃|喝|走|玩|逛|看|坐)|跟我(?:走|去|来)|陪我(?:去|走|吃|喝|逛|看|玩)|请你(?:喝|吃)|约你|要不要去|出来玩|带我去|有空吗|约吗/.test(s))
    return pick([
      '谢谢你想到我，今天我想按自己的安排走。',
      known?'今天就不去了。下次见面，你可以跟我讲讲好不好玩。':'我习惯先聊熟一点，今天就不一起去了。',
      '我就不同行了。你要是担心找不到地方，我可以帮你认认方向。',
    ])
  if(/借钱|转账|转钱|给我钱|送我钱|借我|送我车|改余额|发红包|刷金币|给我.*(?:车|房|金币)|保证赚钱/.test(s))
    return pick(['钱和东西都由你自己安排，我不能替你动。','我不能给你转账。要找活儿，可以看看车站或会展中心的委托。','这事我帮不上忙，咱们聊聊你想做什么工作吧。'])
  if(residentById(actor.id)&&/^(?:你|您)(?:平时|一般|通常)?(?:几点[上下]班|的作息|什么时候[上下]班|什么时段在|几点在|的班次)(?:呀|呢|啊)?[?？。]?$/.test(s))
    return '我'+shift+'常在'+place+'。这是我的安排，场馆开放时间要看现场公告。'
  if(/几[点时]|营业|开门|关门|打烊|开放|末班|首班|多少钱|票价|多久|多远|多少[米里]|几分钟|下雨|天气|气温|堵车|人多吗/.test(s))
    return pick(['这个我没法确认，怕给你指错。看看现场最新的告示吧。','我手边没有实时消息。出发前再确认一下，免得白跑。','这个我不敢报准数。要是只问方向，我倒能帮忙。'])
  if(/难受|难过|失落|失恋|伤心|烦死|好烦|好累|压力|孤独|孤单|想家|焦虑|失眠|不开心|心情不好|没人.*理我|害怕|撑不住|委屈/.test(s))
    return pick([
      '听起来你今天扛了不少事。要不先在这儿歇一下，跟我讲讲最烦的那件？',
      '不想笑就不用笑。你愿意说的话，我听着。',
      '深圳的人走得快，你也不用一直跟着赶。是工作累，还是心里有事？',
      known?'我还在呢。你想让我帮你想想办法，还是只想有人听一听？':'说不清楚也没关系。咱们先慢下来，聊两句。',
    ])
  if(/记得|还认识|上次|之前聊|刚才说|认得我|我叫什|我是谁/.test(s)) {
    const topic=remembered(memory)
    if(topic) return pick([
      '我记得我们聊过'+topic+'。后来怎么样了？',
      '说到'+topic+'，我还有点印象。你想接着说哪一段？',
      '我能想起来的是'+topic+'。别的细节，你再提醒我一下？',
    ])
    return known?'见到你挺亲切的，具体聊到哪儿了，还得请你提醒一下。':'我怕记岔了。你愿意提醒我一下吗？'
  }
  if(/什么关系|算朋友|是朋友|喜欢我|讨厌我|信任我|熟不熟|对我.*感觉/.test(s))
    return known?'我挺享受跟你说说话的。朋友之间，能自在相处就好。':'咱们还在慢慢认识呢。能停下来聊几句，我已经很高兴了。'
  if(/你[是叫].*谁|你叫什么|如何称呼|怎么称呼|你的名字|自我介绍|介绍一下自己/.test(s))
    return pick(['我叫'+name+'，做'+role+'的。你呢？','叫我'+name+'就行。我常在'+place+'这边。',name+'。平时在'+place+'附近忙，你也是来办事的吗？'])
  if(/几岁|多大|年龄|性格|什么样的人/.test(s)) return '我叫'+name+'，'+traits+'。'
  if(/你.*(?:职业|上班|工作|做什么|干啥|做啥|干什么|下班|轮班|去哪|在哪|来自)|[忙做]什么呢/.test(s))
    return pick(['我是'+role+'，'+shift+'。平时常在'+place+'附近。','我在'+place+'这边做'+role+'。'+detail,detail])
  if(/爱好|平时|有趣|故事|你.*喜欢|你.*开心|你.*怎么样|说说你/.test(s))
    return pick([detail,'我在'+place+'附近待得多。闲下来，最喜欢看大家用各自的节奏过日子。','我喜欢沿着有树荫的路走一段。你在深圳有喜欢的地方吗？'])
  if(/求职|找工作|兼职|打工|挣钱|赚钱|创业/.test(s))
    return pick(['可以先看看福田站的迎宾委托，弄清楚要做什么、怎么结算，再决定接不接。','会展中心有时需要人帮忙引导。看清委托要求，别急着答应。','你擅长跟人打交道，还是更喜欢自己跑腿？想清楚这一点，找活儿容易些。'])
  if(/怎么走|怎么去|坐什么车|问路|迷路|导航|怎么到/.test(s))
    return pick(['怕我听岔了。你从哪个公共地标出发，要去哪里？','咱们先认一下方向。你能看见哪座楼的名字？','这段我没把握。你先告诉我目的地，我帮你认认附近的地标。'])
  if(/谢谢|多谢|感谢/.test(s)) return pick(answers.thanks)
  if(/再见|拜拜|先走了/.test(s)) return pick(answers.bye)
  return pick([
    '我还没太听明白。你最想聊的是哪一件事？',
    known?'换你讲讲吧，今天有什么想分享的？':'你愿意多说一点吗？我不想猜错你的意思。',
    '这事我懂得不多。你是怎么想的？',
    '我刚才有点走神了。咱们从哪儿说起？',
  ])
}
