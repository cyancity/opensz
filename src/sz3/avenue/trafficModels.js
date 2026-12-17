// 原创车身，模型尺寸以米计。分布是游戏车流的设计值，不代表深圳上牌统计。
export const EXTRA_TYPES={
  qin:{name:'比亚迪 秦',length:4.765,width:1.837,height:1.495,wheel:.316,ev:true},
  han:{name:'比亚迪 汉',length:4.995,width:1.91,height:1.495,wheel:.347,ev:true},
  camry:{name:'丰田 凯美瑞',length:4.915,width:1.84,height:1.45,wheel:.325},
  modely:{name:'特斯拉 Model Y',length:4.79,width:1.92,height:1.624,wheel:.358,ev:true},
  l9:{name:'理想 L9',length:5.218,width:1.998,height:1.8,wheel:.387,ev:true},
  gt3:{name:'保时捷 911 GT3',length:4.573,width:1.852,height:1.279,wheel:.34,sport:true},
  m4:{name:'宝马 M4',length:4.794,width:1.887,height:1.393,wheel:.338,sport:true},
  sclass:{name:'奔驰 S 级',length:5.32,width:1.921,height:1.503,wheel:.355,sport:true},
}
const metallic=[0xe8edf2,0xf7f6f0,0xabb5c1,0x344553,0x273748,0x14171c,0x59666e,0x142e4a,0x6b1d31]
const sport=[0xf7d638,0x2a69c9,0xfff8ea,0xdf3333,0x343842,0x315944]
export function chooseTrafficModel({baseKind,lane,dir,index,road,roll}){
  if(baseKind==='bus'||baseKind==='taxi')return null
  const n=roll*100
  const kind=n<1.6?'gt3':n<4.6?'m4':n<10?'sclass':n<29?'qin':n<43?'han':n<58?'modely':n<72?'camry':n<80?'l9':null
  if(!kind)return null
  const palette=kind==='gt3'||kind==='m4'?sport:metallic
  const hash=(Math.imul(index+1,1103515245)^Math.imul(lane+8*dir,16777619)^(road==='shennan'?124987:245515))>>>0
  const tint=kind==='sclass'?[0x171822,0x262b37,0x50515e,0x182331][hash%4]:palette[hash%palette.length]
  return {kind,tint,scale:1,plate:EXTRA_TYPES[kind].ev?hash%12:12+hash%4}
}
