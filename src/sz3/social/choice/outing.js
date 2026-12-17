import {cardFor} from './cards.js'
import {hasCycleTag, gestureNames} from '../pose.js'
import {hideRoofPeers} from '../../../cars/memento/permit.js'

// Position and gestures are already visible to this private conversation.
// This observer sends nothing and never drives navigation, saves or rewards.
// Sampling only while a local pair is kept avoids any new frame-loop work.
const WAIT = 1200, REPLY = 9000
const street = p => p?.scene === 'street' && !p.car && !hasCycleTag(p) &&
  (p.pose === 0 || p.pose === 5 || p.pose === 6)
const arrived = (p, [x,z]) => street(p) &&
  Math.abs(p.y - .075) <= .32 && Math.hypot(p.x - x, p.z - z) <= 2.8
const together = (a,b) => Math.abs(a.y-b.y) <= .28 && Math.hypot(a.x-b.x,a.z-b.z) <= 1.6
const hello = p => ['wave','heart','like','clap'].includes(gestureNames[p.gesture])

// Only the public observation deck publishes 'roof'. The exhibition, private
// layout and imported packs switch presence to 'away'. Roof units are metres,
// not street units. A camera lease or overlapping spawn is not a meetup.
function onDeck(p){
  return p?.scene==='roof' && p.car===0 && (p.pose===0||p.pose===6) &&
    p.gesture>=0 && p.gesture<18 && Math.abs(p.y)<=.24 &&
    Math.abs(p.x)<=21.45 && Math.abs(p.z)<=15.48
}
function atStop(card,me,friend){
  const deck=card.id===1&&!hideRoofPeers()
  const self=arrived(me,card.pos)||deck&&onDeck(me)
  const peer=arrived(friend,card.pos)||deck&&onDeck(friend)
  if(!self||!peer)return self?'self':peer?'peer':''
  if(me.scene!==friend.scene)return 'split'
  if(me.scene==='street')return together(me,friend)?'both':'apart'
  if(Math.abs(me.y-friend.y)>.24)return 'apart'
  const distance=Math.hypot(me.x-friend.x,me.z-friend.z)
  if(distance<.8)return 'overlap'
  return distance<=4.5?'both':'roofApart'
}

// Each participant can keep the pair independently. Never infer that
// someone else saved it, has agreed to a task, or granted photo permission.
export function createOuting() {
  let pair = null, moments = [], view = null
  function reset(stops) {
    pair = stops
    view = null
    moments = stops ? stops.map(() => ({area:'',at:null, first:0, replyBy:0, met:false, greeted:false})) : []
  }

  function sample(me, friend, time) {
    if (!pair) return null
    let changed = !view, line = ''
    const items = pair.map((id,i) => {
      const card = cardFor(id), m = moments[i]
      const status=atStop(card,me,friend)
      const close=status==='both'
      const area=close?me.scene:''
      const prior = view?.items[i]
      if (!close||m.area!==area) {
        m.area=area
        m.at = null
        m.first = 0
        m.replyBy = 0
      }
      if(close) {
        if (m.at === null) m.at = time
        if (!m.met && time - m.at >= WAIT) {
          m.met = true
          line = area==='roof'?'天台吹风 · 碰面了，一起吹吹晚风吧':card.title + ' · 碰面了，试试互相挥手'
        }
        // A return greeting needn't line up to the same animation frame.
        if (!m.greeted) {
          if (m.first && time > m.replyBy) m.first = 0
          const who = (hello(me) ? 1 : 0) | (hello(friend) ? 2 : 0)
          if (!m.first && who) m.replyBy = time + REPLY
          m.first |= who
          if (m.met && m.first === 3) {
            m.greeted = true
            line = card.title + ' · 接住了彼此的招呼'
          }
        }
      }
      const wave = close && !m.greeted ? m.first : 0
      if (!prior || prior.status !== status || prior.met !== m.met ||
          prior.greeted !== m.greeted || prior.wave !== wave) {
        changed = true
        if (!m.met && status !== prior?.status && !m.told) {
          if (status === 'self') line = card.title + ' · 你先到了，等等朋友吧'
          if (status === 'peer') line = card.title + ' · 朋友到了'
          if (status === 'self' || status === 'peer') m.told = true
        }
        if (wave === 2 && !m.asked) {
          line = area==='roof'?'朋友在招手 · 可在天台小聚点「打招呼」':'朋友在打招呼 · 打开动作，回个挥手'
          m.asked = true
        }
      }
      return Object.freeze({status, met:m.met, greeted:m.greeted, wave})
    })
    if (!changed) return null
    const count = items.filter(item => item.met).length
    if (count === 2 && view?.count !== 2) line = '两站都碰面了 · 同行里看看今晚的票根'
    view = Object.freeze({items:Object.freeze(items), count})
    return {view,line}
  }
  return {reset,sample}
}
