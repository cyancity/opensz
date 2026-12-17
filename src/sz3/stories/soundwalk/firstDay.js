import {scopedKey} from '../../life/profiles.js'
import {createNotebook} from './notebook.js'

// A second reading of the player's own edit, not another quest or save slot.
// The roof gets a read-only snapshot. It never opens the audio player.
export const cardKey=scopedKey('opensz-futian-audio-card-v1')
export const firstDay='来深圳的第一天'

export function readEnding(storage){
  const {kept,temporary}=createNotebook({key:cardKey,storage}).getState()
  if(!kept||temporary)return null
  return kept.ending==='rest'
    ? '想好怎么回这条消息了。「深圳啊，车一开走，就听见树上的鸟叫。」'
    : '想好怎么回这条消息了。「先是两声鸟叫，然后整条深南大道都醒了。」'
}

export function chapterText(kept,state,temporary){
  if(state.day!==1||state.job||state.delivery||state.task||state.route||state.ride)return null
  if(!kept)return '刚出福田站，家里问我，深圳听起来是什么样？'
  if(temporary)return '趁还在这儿，再听一遍刚才留下的深圳。'
  return state.near==='cafe'
    ? '到印力中心了。乘车辆电梯去观景天台，在花坛边坐一会儿，想想怎么回答。'
    : '打开「天台 MOD → 观景天台」，找张花坛旁的免费长椅，想想怎么回答。'
}
