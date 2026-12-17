import {bearing,beside,distance,roofFriends,sitDown,standUp,vacantSeat} from './places.js'
import {canToast,gestureTimer} from './gestures.js'
import {cafeAccess} from '../terrace.js'
import {barPoint,breathingRoom,directions,stepAside} from './wayfinding.js'

const nickname = friend => friend.name || '朋友'
const messages = {
  wave:'嗨，见到你真好！', sit:'坐下啦，一起吹吹风吧',
  stretch:'伸个懒腰，走走吧', sip:'举杯，敬今天的好风景！',
}

const free = {paid:false}
const cafeOnly = (friend,pass) => !!friend&&!!cafeAccess(friend.state.x,friend.state.z,{paid:pass?.paid===true})

function barHint(walk,friends,friend) {
  const point=barPoint(walk,friends)
  if (!point) return '吧台前有点挤 · 可找免费长椅'
  if (!distance(walk,point)) return '到吧台了 · 自选「点一杯咖啡」¥38'
  const toward=directions(walk,point,free)
  if (!toward) return '去免费长椅等一等吧'
  return toward+(friend?' · '+nickname(friend)+'在咖啡区 · 吧台点单':' · 吧台点杯咖啡')+' ¥38'
}

function greeting(walk,friend) {
  const name=nickname(friend)
  const face=bearing(walk,friend.state)
  return face.startsWith('↑') ? '到 '+name+' 身边啦，打个招呼吧' : face+' · 转向'+name+'打个招呼'
}

function friendHint(walk,friend,friends,pass) {
  const name = nickname(friend)
  if (cafeOnly(friend,pass)) return barHint(walk,friends,friend)
  const point = beside(walk,friend,friends,pass)
  if (!point) return name+' 身边有点挤，可找免费长椅'
  const gap = distance(walk,friend.state)
  if (gap<=1.65) return greeting(walk,friend)
  const toward=directions(walk,point,pass)
  return toward ? toward+' · '+name+' 身边的空位' : name+' 身边暂时过不去，找个长椅吧'
}

function seatHint(walk,chair,friends,pass) {
  if (!chair) return pass?.paid===true?'暂时没有空座，先聊会儿吧':barHint(walk,friends)
  const label=chair.cafe?'咖啡座':'免费花坛长椅'
  if (chair.ready) return label+'有空位，一起坐坐吧'
  const toward=directions(walk,chair.point,pass)
  return toward?toward+' · '+label:'暂时过不去，换个方向试试'
}

// The view and commands share the same live sample. Never keep a peer
// record, pass or walk snapshot as a second source of movement data.
export function createMeeting(onGesture,clock=globalThis) {
  let player, seated, target, preferred, seekingSeat = false, seekingBar = false, freeOnly = false
  let feedback = '', until = 0, overlapped = false
  const timer = gestureTimer(id=>onGesture?.(id),clock)
  function reset() {
    timer.clear()
    player = seated = target = preferred = null
    seekingSeat = seekingBar = freeOnly = false
    feedback = ''
    overlapped = false
  }
  function sample({controls,peers,pass,right,cups,member},command,now=Date.now()) {
    const walk = controls?.current?.walk
    const friends = roofFriends(peers)
    if (!walk || !friends.length) {
      reset()
      return null
    }
    if (player !== walk || seated !== walk.seat) {
      reset()
      player = walk
      seated = walk.seat
    }
    const say = text => { feedback = text; until = now+2400 }
    function play(id) {
      seated = walk.seat
      if (timer.play(id)) say(messages[id])
    }
    let friend = friends.find(f=>f.id===target)
    if (!friend) target = null
    if (pass?.paid===true) seekingBar = false
    const action = command?.action
    let cup = cups?.read() ?? {right}
    let staleSeat=false
    if (action === 'apart' && !seated) {
      const bumped=friends.find(f=>distance(walk,f.state)<.8)
      if (bumped && stepAside(walk,friends,pass,member)) {
        feedback=''
        if (!seekingSeat&&!seekingBar&&!friend) {
          friend=bumped
          target=friend.id
        }
      } else if (bumped) say(walk.keys?.size?'先停稳，再错开一步':'空隙太小，等朋友挪一步吧')
    }
    if (action === 'wave' && !seated) play('wave')
    if (action === 'take') {
      if (cup.stored && canToast(free,cups?.take())) {
        cup = cups.read()
        play('sip')
      }
      else say('手上的东西变了，请再看一眼')
    }
    if (action === 'toast') {
      if (cup.busy) say('先腾出手，稍后再举杯')
      else if (cup.stored) say('饮品已收好 · 点「拿出举杯」')
      else if (canToast(pass,cup.right)) play('sip')
      else {
        seekingBar=true
        seekingSeat=freeOnly=false
        feedback=''
        if (seated) say('起身后可找吧台 · 点杯咖啡 ¥38')
      }
    }
    if (action === 'stand' && seated) {
      if (standUp(walk,friends,pass)) play('stretch')
      else say('身边有点挤，等一等再起身吧')
    }
    if (action === 'friend' && !seated) {
      feedback = ''
      seekingSeat = freeOnly = false
      preferred = null
      if (seekingBar) {
        friend=null
      } else if (friend) {
        friend = friends.length===1 ? null : friends[(friends.indexOf(friend)+1)%friends.length]
      } else {
        friend = friends.reduce((a,b)=>distance(a.state,walk)<=distance(b.state,walk) ? a : b)
      }
      target = friend?.id
      seekingBar = false
    }
    if (action === 'seat' && !seated) {
      feedback = ''
      friend = target = preferred = null
      seekingBar = false
      seekingSeat = !seekingSeat
      freeOnly = seekingSeat&&command.free===true
    }
    if ((action === 'sit'||action === 'blocked') && !seated) {
      if (action === 'sit'&&sitDown(walk,friends,pass,command.seat)) {
        friend = target = preferred = null
        seekingSeat = seekingBar = freeOnly = false
        play('sit')
      } else {
        seekingSeat = true
        seekingBar=false
        freeOnly=true
        friend = target = preferred = null
        staleSeat=true
      }
    }

    const chair = seated ? null : vacantSeat(walk,friends,freeOnly?free:pass,preferred)
    if (seekingSeat) preferred = chair?.seat
    const crowded = !seated && friends.some(f=>distance(walk,f.state)<.8)
    if (!action&&crowded&&!overlapped) feedback=''
    overlapped = crowded
    const gap = crowded && breathingRoom(walk,friends,pass,member)
    const freeOption = seekingBar||cafeOnly(friend,pass)
    let hint = friends.length===1 ? nickname(friends[0])+' 也在，打个招呼吧' : '朋友们都在，来打个招呼吧'
    if (seated) hint = '一起坐坐，看看深圳的天际线'
    else if (crowded) hint = gap ? bearing(walk,gap.point)+' · 站在一起了，挪一步' : '站在一起了，等朋友挪一步吧'
    else if (seekingBar) hint = barHint(walk,friends)
    else if (friend) hint = friendHint(walk,friend,friends,pass)
    else if (seekingSeat||chair?.ready) hint = seatHint(walk,chair,friends,pass)
    else if (friends.length===1&&distance(walk,friends[0].state)<=2.5) hint=greeting(walk,friends[0])
    if (staleSeat) say('坐不了 · '+hint)
    return {
      hint:feedback && now<until ? feedback : hint,
      count:friends.length+1,
      friendAction:gap?'apart':'friend',
      friendLabel:gap?'错开一步':seekingBar?'结束指引':friend ? (friends.length>1 ? '换朋友' : '结束指引') : '找朋友',
      seatLabel:seated ? '起身' : chair?.ready ? (freeOption&&!chair.cafe?'免费坐下':'坐下') : seekingSeat ? '结束找座' : freeOption?'免费长椅':'找空座',
      action:seated ? 'stand' : chair?.ready ? 'sit' : 'seat',
      free:freeOption,
      toastAction:cup.stored?'take':'toast',
      toastLabel:cup.stored?'拿出举杯':'举杯',
      seat:chair?.ready ? chair.seat : null,
    }
  }
  return {sample,reset}
}
