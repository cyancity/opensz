import { LOC_MAP } from '../../locations.js'
import { docks } from '../../cycling/docks.js'

// Street coordinates (5 m/u), never transmitted. Pin the approach, not the
// roof mesh, a shop interior or a bicycle collider.
const [bikeA, bikeB] = docks.filter(p => p.id.startsWith('bike-futian-'))
const rack = [(bikeA.x + bikeB.x) / 2, (bikeA.z + bikeB.z) / 2 - .3]

function card(id, title, where, pos, hint, same) {
  return Object.freeze({ id, title, where, pos: Object.freeze([...pos]), hint, same })
}

export const cards = Object.freeze([
  card(1, '天台吹风', '印力中心 · 一楼电梯口', LOC_MAP.cafe.pos,
    '让晚风吹一会儿', '两个人都想吹风。去栏杆边，看哪一栋楼先亮灯。'),
  card(2, '福田骑行', '福田枢纽东侧 · 单车点', rack,
    '慢慢骑，不赶路', '都想骑一段。遇到第一个路口，就停下来等一等对方。'),
  card(3, '皇庭喝茶', '皇庭广场 · 南门花店', LOC_MAP.shop_wongtee.pos,
    '花香和一口荔枝', '都想到花店去了。隔着一束簕杜鹃，聊聊今天的小事。'),
  card(4, '会展散步', '会展中心 · 北广场', LOC_MAP.job_expo.pos,
    '走到灯下再回头', '都想走走。沿着长长的屋檐，把白天没说完的话说完。'),
])

const pairs = {
  12: '有人想追风，有人想等风。今晚有两种风景。',
  13: '花店的香气和天台的风，都值得停一会儿。',
  14: '一个想看城市的屋顶，一个想走过它的屋檐。',
  23: '把车停好，在花店门口，听对方说说沿途看见了什么。',
  24: '骑一段，走一段。遇见了，就慢到同一个步速。',
  34: '隔着福华三路，一边是花店的香气，一边是广场的灯。',
}
export const cardFor = id => cards.find(c => c.id === id)

export function suggestion(choice) {
  if (choice?.mode !== 'reveal' || typeof choice.host !== 'boolean') return null
  const mine = cardFor(choice.mine), theirs = cardFor(choice.theirs)
  if (!mine || !theirs) return null
  if (mine === theirs) return { match: true, line: mine.same, stops: [mine] }
  // Both clients see the same route, even though “mine” is different.
  const key = [mine.id, theirs.id].sort().join('')
  return { match: false, line: pairs[key], stops: choice.host ? [mine, theirs] : [theirs, mine] }
}

export function markChoice(choice, id, markPlace, now = Date.now()) {
  if (!Number.isFinite(choice?.until) || choice.until <= now) return false
  const dest = suggestion(choice)?.stops.find(c => c.id === id)
  return !!dest && !!markPlace([...dest.pos], dest.where)
}
