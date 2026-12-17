import {gestureList} from '../../../sz3/avatar/gestures.js'

const names=Object.fromEntries(gestureList.map(g=>[g.id,g.label]))
export function title(text) {
  let count=0
  return text.replace(/[\p{P}\p{S}]/gu,c=>++count<=3?c:'').trim() || '漫游活动'
}

export function action(b) {
  if (!b) return '步行到站'
  switch (b.template) {
    case 'checkIn': return '按交互打卡'
    case 'gesture': return '动作 · '+names[b.gesture]
    case 'photo': return '手机拍照 · 按下快门'
    case 'companion': return '面向同伴交互，或单人'+names[b.solo]
    case 'wavePair': return b.solo?'互挥暂未开放 · 单人'+names[b.solo]:'互挥暂未开放'
  }
}

export function instruction(binding,touch) {
  const key=touch?'点交互':'按 E'
  const wheel=touch?'动作':'按 Y'
  switch (binding?.template) {
    case 'checkIn': return key+'打卡'
    case 'gesture': return wheel+' · '+names[binding.gesture]
    case 'companion': return key+'同行打卡'
    case 'wavePair': return wheel+' · '+names[binding.solo]
    case 'photo': return '手机拍照 · 快门'
    default: return '步行到站'
  }
}

export function guide(run,f,key) {
  if (f.hidden) return null
  const b=run.binding
  let label=instruction(b,f.touch), glyph='◎'
  if (f.blocked) label=f.blocked
  else if (!Number.isFinite(f.metres)) label='等待街景'
  else if (f.metres>=2.8) {
    glyph=f.arrow.glyph
    label=(f.metres<=8?label:'前往站点')+' · '+Math.round(f.metres)+'米'
  } else if (!f.reachable) label='请移到空旷人行道'
  else if (b?.template==='companion' && key!=='companion') {
    label=(f.present?'面向同伴或':'无同伴 · ')+names[b.solo]
  } else if (b?.template==='checkIn' && (key==='task' || key==='place')) {
    label=key==='task'?'先处理委托':'请离开地点交互区'
  }
  return {label,glyph}
}
