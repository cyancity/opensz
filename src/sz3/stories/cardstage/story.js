import {validPart,changeBoard,paper,backRow,stairsCount} from './folds.js'

export const chapters=Object.freeze(['collect','fold','inspect','closed','paper','light','player','finish'])
export const titles={
  cover:'散场后还演一场',collect:'两块纸板，一座城',fold:'搭起北门的长檐',inspect:'从后排看',
  closed:'把小城装进口袋',paper:'你的展馆纸景',light:'给影子开一盏灯',player:'最后一位观众',
  finish:'收光的次序',kept:'散场后还演一场',
}
export const lines={
  collect:'撤下来的这两块，拿远一点看，像不像咱们头顶？',
  fold:'长边搭成屋檐，短边向上。另一张，折成台阶。',
  inspect:'留出一格，后排也看得见。',
  closed:'轻轻合拢，再把它撑开一次。',
  paper:'拿好你的小城。只差一盏灯了。',
  light:'还有一个人没走。你来点这盏灯？',
  player:'让这位观众走上台阶，还是送到门外？',
  finish:'最后一束光，想留给哪一处？',
}
export const captions={up:'明天见，灯先为你开着。',down:'这下齐了，咱们也收工吧。'}
export const directions={up:'放人入场',down:'送最后一位'}
export const orders={stairs:'台阶先暗',roof:'檐口先暗'}
const neutral=Object.freeze({level:0,low:0,high:0,direction:'',step:0,dim:''})
const blank=()=>({roof:{slot:0,turn:3,fold:0,clip:false},stairs:{slot:1,turn:0,fold:0,clip:false}})
const part=({fold,slot,turn,clip})=>Object.freeze({fold,slot,turn,clip})
const range=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b

// Save only reproducible public paper settings. A state that could not
// have been reached by operating the controls never counts as a result.
export function page(raw,kind='draft'){
  if(!raw||typeof raw!=='object')return null
  const {stage,attempt,origin,roof,stairs,level,low,high,direction,step,dim}=raw
  const n=chapters.indexOf(stage)
  if(n<0||!range(attempt,1,Number.MAX_SAFE_INTEGER)||!['own','sample'].includes(origin))return null
  if(!validPart(roof)||!validPart(stairs)||roof.slot===stairs.slot)return null
  if(!range(level,0,4)||!range(low,0,2)||![0,3,4].includes(high)||
    !['','up','down'].includes(direction)||!range(step,0,stairsCount)||!['','stairs','roof'].includes(dim))return null
  if(n===0&&(roof.clip||stairs.clip||roof.fold||stairs.fold||
      roof.slot!==0||stairs.slot!==1||roof.turn!==3||stairs.turn!==0))return null
  if(n>=2&&(!roof.clip||!stairs.clip)||n>=3&&!backRow(raw).ok)return null
  if(n<5&&(origin!=='own'||level||low)||origin==='sample'&&roof.slot!==0)return null
  if(n<6&&(direction||high)||n>=6&&(!low||!high||level!==high))return null
  if(!direction&&step||n<7&&dim||n===7&&step!==stairsCount)return null
  if(kind==='kept'&&(!dim||stage!=='finish')||kind==='sceneCard'&&stage!=='paper')return null
  return Object.freeze({stage,attempt,origin,roof:part(roof),stairs:part(stairs),level,low,high,direction,step,dim})
}
export function first(attempt,source='collect',own=null){
  if(source==='own'&&!own)return null
  const base=source==='own'?own:source==='sample'?paper():blank()
  return page({...base,...neutral,attempt,stage:source==='collect'?'collect':'light',
    origin:source==='sample'?'sample':'own'})
}

export function change(d,value){
  if(d.stage==='fold')return changeBoard(d,value?.id,value?.field,value?.value)
  if(d.stage==='light'&&range(value,0,4)&&value!==d.level)return {...d,level:value}
  if(d.stage==='player'){
    if(!d.step&&['up','down'].includes(value)&&value!==d.direction)return {...d,direction:value}
    if(d.direction&&range(value,0,stairsCount)&&Math.abs(value-d.step)===1)return {...d,step:value}
  }
  if(d.stage==='finish'&&['stairs','roof'].includes(value)&&d.dim!==value)return {...d,dim:value}
  return null
}
export function forward(d){
  if(d.stage==='light'){
    if(!d.low)return d.level===1||d.level===2?{...d,low:d.level}:null
    return d.level>=3?{...d,stage:'player',high:d.level}:null
  }
  return {...d,stage:chapters[chapters.indexOf(d.stage)+1]}
}
export function reverse(d){
  if(d.stage==='light')return d.low?{...d,low:0}:null
  if(d.stage==='player')return {...d,stage:'light',high:0,step:0,direction:''}
  if(d.stage==='finish')return {...d,stage:'player',dim:''}
  if(d.stage==='paper'||d.stage==='inspect'||d.stage==='closed')return {...d,stage:'fold'}
  return null
}
export const titleOf=d=>directions[d.direction]+' · '+orders[d.dim]
export const example=page({...paper(),attempt:1,origin:'sample',stage:'finish',level:4,low:1,high:4,
  direction:'up',step:6,dim:'roof'},'kept')

export function progress(d){
  switch(d.stage){
    case 'collect':return '展务箱还没打开 · 先领两张纸板'
    case 'fold':return '已夹好 '+(+d.roof.clip + +d.stairs.clip)+' / 2 块 · 到台阶前搭景'
    case 'inspect':return '两张板都已夹好 · 看看后排的缺口'
    case 'closed':return '纸板已合起 · 亲手再打开一次'
    case 'paper':return '纸景已做好 · 可以去东侧试灯'
    case 'light':return d.low?'台阶已亮 · 还差檐口的光':'纸景就绪 · 去东侧开灯'
    case 'player':return d.direction?'已走 '+d.step+' / 6 格 · '+(d.step===6?'去收光':'继续推纸人'):'灯位已定 · 选纸人的走向'
    case 'finish':return d.dim?'第一束灯已熄 · 轻拉帘子':'纸人走完了 · 选最后一束光'
    default:return ''
  }
}
