import {drive} from '../../drive/store.js'
import {getState,set,syncLaw,sz} from '../store.js'
import {motion,resetMotion} from '../contact.js'
import {autopilot,teleport} from '../script/autopilot.js'
import {isRestricted} from '../order/law.js'
import {CARS} from '../life/economy.js'
import {repairSeconds,serviceVehicle,REPAIR_MS} from '../carCondition.js'
import {trialBays} from '../avenue/parkingBays.js'
import {METERS_PER_U as M} from '../geo/scale.js'
import {accessible,rescueParking} from './rescueParking.js'
import {preparePayment,withWalletLock} from './rescuePayment.js'

const tickets=new WeakMap()
const fail=message=>({ok:false,message})
const changed='车况或位置已变化，请重新查看报价'
const noSpace='没有安全空位，请稍后重试或等候免费检修'
const distance=v=>Math.hypot(v.x-sz.pos[0]*M,v.z-sz.pos[1]*M)
const damaged=v=>v.kind==='car'&&Number.isInteger(v.condition)&&v.condition>=0&&v.condition<100

function unavailable(state){
  if(drive.mode!=='walk'||drive.vehicle)return '请先停稳并下车，再到车旁申请救援'
  if(state.panel!=='phone'||state.ride||state.job||state.delivery||state.task?.until||
    state.route||drive.photoActive||autopilot.active||autopilot.teleportTo||sz.requestCar)
    return '请先结束当前行程或工作'
  if(isRestricted(state)||!(state.hp>0)||motion.air||motion.stun||motion.respawn||motion.queued)
    return '请等到可以安全行动时再试'
  return ''
}

function inspect(){
  const state=getState(),reason=unavailable(state)
  if(reason)return fail(reason)
  const car=drive.vehicles.filter(v=>damaged(v)&&distance(v)<=8)
    .sort((a,b)=>distance(a)-distance(b))[0]
  if(!car)return fail('请靠近受损车辆（8 米内），完好的车无需维修')
  if(!car.id||drive.vehicles.some(v=>v!==car&&v.id===car.id)||
    car.driving||car.paused||!(Math.hypot(car.speed,car.vx,car.vz,car.yawRate)<.02))
    return fail('车辆尚未停稳或无法识别')
  const now=performance.now()
  if(!Number.isFinite(car.repairAt)||car.repairAt<=now||car.repairAt>now+REPAIR_MS)
    return fail('正在更新免费检修状态，请稍候')
  if(!accessible(sz.pos,car))return fail('请移到车旁无遮挡的安全位置')
  // 只展示内置车型。扩展车辆可能使用玩家自定义的文件名和标识。
  const bay=trialBays.find(b=>b.id===car.id)
  const model=CARS.find(c=>c.id===(bay?.modelId??car.id))
  const number=bay?.id??model?.id??'extra'
  const {condition,repairAt,id,x,z,yaw}=car
  const repair=10+Math.ceil((100-condition)/2)
  return {ok:true,car,number,id,condition,repairAt,x,z,yaw,px:sz.pos[0],pz:sz.pos[1],
    view:{ok:true,name:model?.name??'街区汽车',condition,meters:Math.round(distance(car)),
      seconds:repairSeconds(car,now),balance:state.money,repair,tow:repair+20,shop:repair+40}}
}

export function rescueStatus(){
  const result=inspect()
  return result.view??result
}

function destination(order,shop){
  return rescueParking(shop,sz.pos,Number.isFinite(sz.viewYaw)?sz.viewYaw:-1.05,order.car,drive.vehicles)
}

export function quoteRescue(kind){
  if(kind!=='shop'&&kind!=='tow')return fail('请选择救援服务')
  const order=inspect()
  if(!order.ok)return order
  const shop=kind==='shop',price=order.view[kind]
  if(order.view.balance<price)return fail('余额不足，可等候免费检修')
  if(!destination(order,shop))return fail(noSpace)
  const ticket=Object.freeze({...order.view,kind,price})
  tickets.set(ticket,order)
  return ticket
}

function settle(order,ticket){
  syncLaw()
  const live=inspect()
  if(!live.ok)return live
  if(['car','id','condition','repairAt','x','z','yaw','px','pz'].some(k=>live[k]!==order[k])||
    live.view[ticket.kind]!==ticket.price)return fail(changed)
  const shop=ticket.kind==='shop'
  const dest=destination(live,shop)
  if(!dest)return fail(noSpace)
  const state=getState()
  if(state.money<ticket.price)return fail('余额不足，可等候免费检修')
  if(state.money!==ticket.balance)return fail('钱包已变动，请重新确认')
  const payment=preparePayment(state,live.number,live.repairAt,ticket.price,
    shop?'福田站修理厂 · 接送及维修':'道路救援 · 拖车及维修')
  if(!payment.patch)return fail(payment.message)

  // 复用正常检修完成时的车况重置，只有成功付款走这条路径。
  const {x,z,yaw,foot,look}=dest
  serviceVehicle(live.car,live.repairAt,false)
  Object.assign(live.car,{x,z,y:0,yaw,_px:x,_pz:z,_pyaw:yaw,velYaw:yaw,_planting:false,_curb:0,
    vx:0,vz:0,speed:0,steer:0,yawRate:0,brake:0,throttle:0,handbrake:false,
    controls:null,incident:null,collided:false,hitStopUntil:0})
  sz.calledVehicle=live.car
  sz.travelYaw=look
  if(shop){
    resetMotion()
    sz.pos=foot
    sz.viewYaw=look
    sz.yaw=look+Math.PI
    drive.player.pos.x=foot[0]*M
    drive.player.pos.z=foot[1]*M
    teleport(...foot)
  }
  set({...payment.patch,...(shop?{near:null,camMode:'third'}:{})})
  return {ok:true,price:ticket.price,balance:payment.patch.money,saveError:getState().saveError,
    message:shop?'已到福田站修理厂，车已修好':'已拖至附近安全车位，车已修好'}
}

// 报价凭证只能消费一次。关闭手机或退出页面时，排队中的确认也失效。
export async function confirmRescue(ticket,signal){
  const order=tickets.get(ticket)
  if(!order)return fail('报价已失效，请重新选择')
  tickets.delete(ticket)
  return withWalletLock(()=>signal?.aborted?fail('已取消救援'):settle(order,ticket))
}
