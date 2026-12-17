// A cup is just three local choices. These strings never become shop items.
export const choices = {
  ice: [['none','去冰'],['few','少冰'],['full','多冰']],
  sugar: [['none','无糖'],['half','半糖'],['usual','正常甜']],
  sleeve: [['bare','不套'],['bus','小巴士'],['flower','簕杜鹃']],
}
export const labels = {ice:'冰量', sugar:'甜度', sleeve:'杯套'}
export const fields = Object.keys(labels)
export const guests = [
  {
    name:'阿蕙', job:'会展灯光师', color:'#ee885a',
    line:'会展的灯刚拆完，女儿在家等我讲今天的灯光秀呢。留两颗冰，糖减一半，套张纸好拿。',
    plain:'少冰、半糖。两款纸杯套我都喜欢，你替我挑吧。',
    order:{ice:'few', sugar:'half', sleeve:'either'},
    fixes:{
      ice:'两颗就够了，回家那段路慢慢喝。换成少冰吧。',
      sugar:'糖放一半就够，留点柠檬香。',
      sleeve:'还得拎工具箱呢，帮我加个纸杯套，好拿一点。',
    },
    answer:{
      bus:'这辆小巴士像我俩周末常坐的那班。今晚的故事有开头了。',
      flower:'是簕杜鹃！今天第一束追光，刚好也是这个颜色。',
    },
  },
  {
    name:'小周', job:'插画师', color:'#76c5bc',
    line:'刚从岗厦北出来，第一本绘本终于交稿了。冰和糖都省了吧，我想隔着杯子画两片柠檬。',
    plain:'去冰、无糖、不套杯套。画好了送你一张。',
    order:{ice:'none', sugar:'none', sleeve:'bare'},
    fixes:{
      ice:'冰会挡住那两片柠檬，帮我去冰吧。',
      sugar:'我想尝尝柠檬原来的酸味，这杯不加糖。',
      sleeve:'纸圈刚好挡在中间，取下来就能看清了。',
    },
    answer:{bare:'你看，柠檬籽像不像两只小船？下一本就从深圳湾画起。'},
  },
  {
    name:'梁叔', job:'巴士调度员', color:'#e6b74f',
    line:'深南大道的末班车报平安啦。冰放多些，甜味照旧。来深圳上班整十年，给我带朵花吧。',
    plain:'多冰、正常甜。杯套要印着簕杜鹃的那张。',
    order:{ice:'full', sugar:'usual', sleeve:'flower'},
    fixes:{
      ice:'想听冰块碰在一起叮叮当当，多放些冰吧。',
      sugar:'从第一天喝到今天，还是正常甜最合我口味。',
      sleeve:'今天想带朵花回去。花纹的那款，是簕杜鹃吧？',
    },
    answer:{flower:'头一天上班，站台边就开着这个花。十年了，还是亮得很。'},
  },
]
export const blank = () => ({ice:'', sugar:'', sleeve:''})
export const first = () => ({served:[], mix:blank(), reply:false, fix:''})
export const guestIndex = d => d.served.length - Number(d.reply)
export const full = cup => fields.every(k => !!cup[k])
export const valid = (key, value) => fields.includes(key) && choices[key].some(([id]) => value === id)
export const caption = cup => fields.map(k => choices[k].find(([id]) => id === cup[k])?.[1] || '待选' + labels[k]).join(' · ')

export function mismatch(index, cup) {
  const want = guests[index].order
  return fields.find(k => want[k] === 'either' ? cup[k] === 'bare' : cup[k] !== want[k]) || ''
}

// Wrong cups stay on the counter. Serving a cup is the only action that can
// append one to the tray. Reading a reply never serves the next customer.
export function change(d, action, value) {
  if (action === 'next') return d.reply && d.served.length < guests.length
    ? {...d, reply:false} : null
  if (d.reply) return null
  if (action === 'serve') {
    if (!full(d.mix)) return null
    const fix = mismatch(d.served.length, d.mix)
    if (fix) return fix === d.fix ? null : {...d, fix}
    return {served:[...d.served,d.mix], mix:blank(), reply:true, fix:''}
  }
  if (!valid(action, value) || d.mix[action] === value) return null
  return {...d, mix:{...d.mix,[action]:value}, fix:''}
}
