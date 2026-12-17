// The person initiating a link must also apply the return code. No server
// stores descriptions. Each page owns exactly one pending invitation.
import {encodeInvite,decodeInvite} from './iceCode.js'
import {identifier} from './link.js'
import {validName} from './roomRules.js'

function message(error){
  if(error?.message==='邀请已过期，请重新邀请。')return error.message
  if(error?.message==='邀请串无效，请重新复制。')return error.message
  return '这次没有连上。请双方保留页面，使用同一个网络或重新发起。'
}
export function createExchange({patch,active,session,stop,now=Date.now,
  encode=encodeInvite,decode=decodeInvite,generate=identifier}){
  const redeemed=new Map()
  let offer=null,busy=null
  const expired=()=>new Error('邀请已过期，请重新邀请。')
  function useOnce(id,expiry){
    for(const [key,until] of redeemed)if(until<=now())redeemed.delete(key)
    if(redeemed.has(id)||redeemed.size>=80)return false
    redeemed.set(id,expiry)
    return true
  }
  function current(s){return active()===s}
  async function make(name,stun,code=''){
    if(busy||!validName(name)||active())return
    const job=busy={}
    patch({stage:'checking',error:'',invite:''})
    let s
    try{
      const incoming=code?await decode(code,now()):null
      if(job!==busy||active())return
      if(incoming&&incoming.description.type!=='offer'){
        patch({stage:'idle',error:'这是回执，请回到发出邀请的那个页面粘贴。'})
        return
      }
      const id=incoming?.id||generate()
      const expiry=incoming?.expires??now()+120000
      if(expiry<=now())throw expired()
      if(incoming&&!useOnce(id,expiry)){
        patch({stage:'idle',error:'这份邀请已用过，请让朋友重新邀请。'})
        return
      }
      const config={iceServers:stun?[{urls:'stun:stun.cloudflare.com:3478'}]:[]}
      s=session({initiator:!incoming,manual:true,config,name,peer:incoming?.name})
      if(job!==busy||!current(s))return
      offer={s,id,expiry,waiting:!incoming}
      const description=await (incoming?s.pc.answer(incoming.description):s.pc.offer())
      if(job!==busy||!current(s))return
      const invite=await encode({id,name,description,expires:expiry})
      if(job!==busy||!current(s)||s.live)return
      if(now()>=expiry)throw expired()
      patch({stage:incoming?'reply':'offer',invite,expiry})
    }catch(e){
      if(job!==busy)return
      if(s&&current(s))stop(message(e))
      else if(!s&&busy&&!active())patch({stage:'idle',error:message(e)})
    }finally{if(job===busy)busy=null}
  }
  async function complete(code){
    const latest=offer
    if(busy||!latest?.waiting||!current(latest.s)||latest.s.live)return
    const job=busy={}
    const s=latest.s
    try{
      const info=await decode(code,now())
      if(job!==busy||!current(s)||s.live)return
      if(now()>=latest.expiry){stop(message(expired()));return}
      if(info.description.type!=='answer'||info.id!==latest.id||info.expires!==latest.expiry){
        patch({error:'回执和邀请不匹配，请让朋友重新复制回执。'})
        return
      }
      s.peer=info.name
      latest.waiting=false
      patch({stage:'connecting',invite:'',error:''})
      await s.pc.accept(info.description)
    }catch(e){
      if(job===busy&&current(s)&&!s.live){
        if(latest.waiting)patch({error:message(e)})
        else stop(message(e))
      }
    }finally{if(job===busy)busy=null}
  }
  function expire(){
    if(offer&&current(offer.s)&&!offer.s.live&&now()>=offer.expiry)stop('两分钟已到，请重新发起邀请。')
  }
  return {make,complete,expire,clear(){offer=null;busy=null}}
}
