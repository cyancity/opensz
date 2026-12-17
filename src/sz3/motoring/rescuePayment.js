import {saveKey,scopedKey} from '../life/profiles.js'
import {moneyChange} from '../life/economy.js'
import {REPAIR_MS} from '../carCondition.js'

// 同一角色的两个窗口可能还没收到对方的 storage 事件。
// 锁内只做同步操作，不在复核和结算之间等待。
export async function withWalletLock(commit){
  const locks=globalThis.navigator?.locks
  if(!locks)return commit()
  return locks.request('rescue:'+saveKey,{ifAvailable:true},lock=>
    lock?commit():{ok:false,message:'另一笔救援正在结算，请稍后重试'})
}

// 同一辆街车的一次停放只能结一次。只记录付款时间，不复制钱包、
// 车型名称或位置。新的损伤下车后会有新的免费检修起点。
export function preparePayment(state,number,repairAt,price,label){
  if(!Number.isSafeInteger(state.money)||state.money<price)return {message:'余额不足，可等候免费检修'}
  const patch=moneyChange(state,-price,label)
  const key=scopedKey('opensz-rescue-v1-'+number)
  try{
    const saved=JSON.parse(localStorage.getItem(saveKey)||'null')
    if(saved&&(saved.money!==state.money||(saved.spent??0)!==state.spent||(saved.earned??0)!==state.earned)){
      return {message:'钱包已变动，请同步后重新报价'}
    }
    const start=performance.timeOrigin+repairAt-REPAIR_MS
    if(Number(localStorage.getItem(key))>=start)return {message:'本次检修已结算，请勿重复付款'}
    const now=performance.now()
    if(now>=repairAt)return {message:'免费检修已到期，无需付款'}
    localStorage.setItem(key,String(performance.timeOrigin+now))
  }catch{
    return {message:'无法核对存档，请等候免费检修'}
  }
  return {patch}
}
