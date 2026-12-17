import {pocket} from './state.js'
import {LOC_MAP,nearestLocation} from '../locations.js'
import {buy,buyCafeCoffee,getState,set,sz} from '../store.js'

export function catalogue(loc){
  return loc.type==='cafe'?[{...loc.coffee,id:'coffee',name:'手冲咖啡'}]:(loc.goods||[])
}

// Re-read the active shop, the catalogue and the wallet at the point of sale.
// A second tap on an old button sees the closed panel and is a no-op.
// Store and hand subscribers can also re-enter before the panel closes.
let paying=false
export function checkout(id,itemId){
  if(paying)return false
  const s=getState()
  const loc=LOC_MAP[id]
  if(!loc||s.panel!==id||!['shop','cafe'].includes(loc.type)||s.near!==id)return false
  if(s.ride||s.job||s.task?.until||nearestLocation(...sz.pos,3.5**2)!==id)return false
  const item=catalogue(loc).find(g=>g.id===itemId)
  if(!item||s.money<item.price)return false
  paying=true
  try{
    const ok=loc.type==='cafe'?buyCafeCoffee(true):buy(id,item,true)
    if(!ok)return false
    const now=getState()
    set({panel:null,toast:null,route:null})
    pocket.receive(item,{shop:loc.name,id,money:now.money,healed:Math.max(0,now.hp-s.hp)})
    return true
  }finally{paying=false}
}
