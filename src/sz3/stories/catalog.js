import {createShelf} from './shelf.js'
import {trackShelf} from './bridge.js'
import {Walk,WalkHint,walk} from '../../mods/activities/ui/Walk.jsx'
import {CardStage,CardStageHint,cardStage} from './cardstage/CardStage.jsx'
import {TeaClose,TeaCloseHint,teaClose} from './teaclose/TeaClose.jsx'
import {Narrative,NarrativeHint,narrative} from './narrative/Narrative.jsx'
import {Flower,FlowerHint,flower} from './flower/Flower.jsx'
import {SoundWalk,SoundWalkHint,soundWalk} from './soundwalk/SoundWalk.jsx'

export const catalog=createShelf([
  {id:'soundwalk',store:soundWalk,Page:SoundWalk,Hint:SoundWalkHint,
    name:'下一班车来之前',place:'福田站',minutes:'2–5',detail:'把鸟鸣、轮胎声和一段停顿，剪成你的深圳片头。'},
  {id:'cardstage',store:cardStage,Page:CardStage,Hint:CardStageHint,
    name:'散场后还演一场',place:'会展中心',minutes:'4–8',detail:'两片纸板，一盏灯。为最后离场的人演一出影戏。'},
  {id:'flower',store:flower,Page:Flower,Hint:FlowerHint,
    name:'给换乘的人留一只手',place:'皇庭广场',minutes:'3–6',detail:'折好纸套，别让花束挡住手里的换乘路线。'},
  {id:'narrative',store:narrative,Page:Narrative,Hint:NarrativeHint,
    name:'会展散场最后一班车',place:'会展北广场',minutes:'5–9',detail:'散场的人都举着海报。拍下三处路标，帮一对姐妹找到彼此。'},
  {id:'teaclose',store:teaClose,Page:TeaClose,Hint:TeaCloseHint,
    name:'茶档收摊前',place:'福田 · 柠檬茶档',minutes:'2–4',detail:'听三位下班客人说两句，配好收摊前的三杯柠檬茶。'},
  {id:'walk',store:walk,Page:Walk,Hint:WalkHint,
    name:'创意路线',place:'创意工坊',minutes:'2–8',detail:'散步、打卡、合影。试试其他玩家设计的路线。'},
])
const off=trackShelf(catalog)
if(import.meta.hot)import.meta.hot.dispose(()=>{off();catalog.dispose()})
