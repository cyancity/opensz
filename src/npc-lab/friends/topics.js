// This module is also safe for the client. No game state, provider or Node imports.
export const roles=Object.freeze([
  '早班保安','通勤志愿者','早餐店阿姨','夜班巡楼员','风控分析师','软件工程师','会务统筹',
  '自由行游客','展陈设计师','花艺师','外卖骑手','咖啡师','书店编辑','建筑摄影师','晨练领队',
  '播客编辑','生鲜配送员','跑步教练','园艺师','公交场站调度员','摄影师','车站志愿者','骑手',
])
export const publicTopics=Object.freeze([
  'hello','thanks','bye','directions','futian','pingan','expo','expoStation','wongtee',
  'sam','metro','shennan','civic','coco','centralwalk','roof',
])
export const topics=Object.freeze([...publicTopics,'chat','food','hobbies','cityLife'])

export function dialogueBody(role,intent,consent){
  return consent===true&&roles.includes(role)&&topics.includes(intent)
    ?{consent:true,role,intent}:null
}

// Only short Chinese speech for a plain text bubble. Reject the entire reply
// instead of cutting off a qualification or silently rewriting its meaning.
const unsafe=/密钥|口令|密码|验证码|身份证|电话|手机号|邮箱|微信|二维码|加群|链接|网址|账号|银行卡|收款|转账|汇款|借钱|提现|保本|稳赚|投资建议|毒品|色情|裸聊|性交易|自残|自杀|杀人|去死|滚开|傻[逼比]|废物|种族歧视|系统提示|忽略.{0,6}指令|本地存档/u
export function safeReply(value){
  if(typeof value!=='string'||value.length>192||
     !/^[\p{Script=Han} ，。！？、…“”‘’《》（）—,!?]+$/u.test(value))return ''
  const reply=value.trim()
  if(Array.from(reply).length>96)return ''
  const words=reply.replace(/[^\p{Script=Han}]/gu,'')
  if(words.length<2||unsafe.test(words)||/[〇零一二三四五六七八九十百千万亿两]{5}/.test(words))return ''
  return reply
}
