import {tiltPitch} from '../../perf/look.js'

// Session-local props. A receipt is cosmetic: no hand action spends money
// or heals. The old pose fields still identify the active action for HUD,
// camera and gesture code. The two sides have independent visible props.
export const maxBags=5
const lengths = {receive:780,sip:1740,shake:960,lift:1020,eat:2300,phone:520,photo:480}
const drinks = {naicha:'#db7194',coldbrew:'#dba257',soy:'#e8cb95',yinliao:'#833f29',water:'#79bfdb',cola_m:'#ae4833',lemon:'#e8b452'}
export function product(good) {
  const coffee=good.id==='coffee'
  const lemon=good.id==='lemon'||/柠檬(红?茶|水)/.test(good.name)
  const tea=lemon||Object.hasOwn(drinks,good.id)||good.hand==='tea'
  const meal=good.id==='zhujiao'||good.hand==='meal'||/猪脚饭/.test(good.name)
  const item=coffee?'coffee':tea?'tea':'bag'
  return Object.freeze({item,name:good.name,variant:meal?'meal':lemon?'lemon':item,
    side:tea||coffee?'right':'left',color:coffee?'#956040':drinks[good.id]||good.cloth||good.packColor||
      (meal?'#b84e35':lemon?'#e8b452':'#cc9d63')})
}
export function mainAction(order){
  return order.variant==='meal'?'eat':order.item==='bag'?'lift':'sip'
}
export function createHands(){
  const empty={item:null,name:'',side:'right',color:'#ffffff',variant:null}
  const phone={item:'phone',name:'手机',color:'#284456',side:'right',variant:'phone'}
  const pose={...empty,action:null,start:0,duration:0,hidden:false,left:null,right:null}
  const listeners=new Set()
  let carried=null,display=false,receipt=null,version=0
  let bags=Object.freeze([]),drink=null
  const notify=()=>{version++;for(const f of listeners)f()}
  const slot=(good,pack=null)=>{
    if(!good)return null
    const active=good.side===pose.side
    return {...good,pack,action:active?pose.action:null,start:pose.start,duration:active?pose.duration:0}
  }
  const animate=(action,now)=>{
    Object.assign(pose,{action,start:now,duration:lengths[action]||0})
    pose.left=display?slot(carried?.side==='left'?carried:bags.at(-1),bags):null
    pose.right=pose.item==='phone'?slot(phone):display?slot(drink):null
    notify()
  }
  const restore=(now,show,action='receive')=> {
    display=!!show&&!!carried
    Object.assign(pose,display?carried:empty)
    animate(display?action:null,now)
  }
  const receive=(good,order,now=performance.now())=>{
    carried=product(good)
    const packed=carried.side==='left'&&bags.length===maxBags
    if(carried.side==='left')bags=Object.freeze([...bags.slice(1-maxBags),carried])
    else drink=carried
    receipt={...order,name:good.name,price:good.price,start:now,packed}
    restore(now,true)
  }
  const cycle=(now=performance.now())=>{
    if(!display||pose.hidden||pose.item==='phone'||now<pose.start+pose.duration)return false
    if(bags.length+Number(!!drink)<2)return false
    const choices=bags.slice().reverse()
    if(drink)choices.splice(1,0,drink)
    carried=choices[(choices.indexOf(carried)+1)%choices.length]
    restore(now,true,null)
    return true
  }
  const use=(action,now=performance.now())=>{
    if(pose.hidden)return false
    if(action==='phone'){
      Object.assign(pose,phone)
    }else if(action==='photo'){
      if(pose.item!=='phone')return false
    }else{
      if(!display||pose.item==='phone'||!carried)return false
      if(now<pose.start+pose.duration)return false
      if(!(pose.item==='bag'?action==='lift'||action==='eat'&&carried.variant==='meal':action==='shake'||action==='sip'))return false
    }
    animate(action,now)
    return true
  }
  // The explicit right-hand shortcut still works after a later left-hand
  // purchase. A busy hand or the phone cannot be displaced by a shortcut.
  const shakeDrink=(now=performance.now())=>{
    if(!drink||!display||pose.hidden||pose.item==='phone'||now<pose.start+pose.duration)return false
    carried=drink
    Object.assign(pose,drink)
    return use('shake',now)
  }
  return {pose,receive,use,cycle,shakeDrink,snapshot:()=>version,subscribe:f=>{listeners.add(f);return ()=>listeners.delete(f)},
    get bags(){return bags},get drink(){return drink},
    get carried(){return carried},get display(){return display},get receipt(){return receipt},
    closePhone(now=performance.now()){if(pose.item==='phone')restore(now,display)},
    stow(now=performance.now()){restore(now,false)},take(now=performance.now()){restore(now,true)},
    hide(flag){pose.hidden=!!flag},expire(r){if(receipt===r){receipt=null;notify()}}}
}
export const pocket=createHands()
export const hands=pocket.pose

// Stand slightly side-on to make a hand gesture legible from behind. This
// affects only the rendered body, never travel direction or mouse rotation.
export function focusGesture(focus,dt,now,yaw,view,allowed,pose=hands){
  const active=allowed&&!pose.hidden&&pose.item&&pose.action&&
    (pose.item==='phone'||now<pose.start+pose.duration*.82)
  if(active&&pose.start!==focus.start){
    focus.start=pose.start
    const side=pose.side==='left'?-1:1
    const target=view+side*1.19-yaw
    const turn=Math.atan2(Math.sin(target),Math.cos(target))
    focus.turn=Math.abs(turn)<2.4?turn:0
  }
  const weight=active?(pose.action==='receive'?.63:1):0
  focus.mix+=(weight-focus.mix)*(1-Math.exp(-(active?6.4:allowed?8:17)*dt))
  if(!active&&focus.mix<.001)focus.mix=0
  return focus.mix
}

// Temporary offsets leave the walking camera and the minimap untouched.
export const phoneLens={active:false,selfie:false,pitch:0,yaw:0,zoom:1}
export const photoKeys=new Set()
export function turnLens(lens,yaw,pitch){
  if(!lens.active||!Number.isFinite(yaw)||!Number.isFinite(pitch))return
  lens.yaw=(lens.yaw+yaw)%(2*Math.PI)
  const limit=lens.selfie?.72:1.45
  // 街景使用相对步行视角的偏移，按最终俯仰限位，不能在画面外继续积累。
  const base=lens.selfie?0:lens.basePitch||0
  lens.pitch=tiltPitch(lens.pitch,pitch,-limit-base,limit-base)
}
