import {permit,setRoofView} from './permit.js'
import {copyFrame} from './print.js'

export const panelId='roof-memento'
export function createCamera({grant=permit,copy=copyFrame,now=()=>performance.now()}={}){
  let state=Object.freeze({
    mode:'view',angle:0,gesture:null,ticket:0,
    phase:'loading',count:0,message:'',photo:null,
  })
  const listeners=new Set()
  let frames=0,deadline=0,expires=now()+7000,disposed=false
  function update(changes){
    if(disposed)return false
    state=Object.freeze({...state,...changes})
    for(const fn of listeners)fn()
    return true
  }
  function setup(mode='view',ticket=0,message=''){
    if(disposed||!['stand','view','pair'].includes(mode)||state.phase==='saving')return false
    if(mode==='pair'&&!grant.approved(ticket))return false
    expires=now()+7000;frames=0
    return update({mode,phase:'loading',angle:0,gesture:null,ticket,photo:null,count:0,message})
  }
  function fail(message){
    if(disposed||state.phase==='result')return
    if(state.ticket)grant.cancel(state.ticket)
    expires=now()+7000;frames=0
    update({mode:'view',phase:'error',ticket:0,count:0,message,angle:0,gesture:null})
  }
  function valid(){
    if(state.mode!=='pair')return true
    if(grant.approved(state.ticket))return true
    fail('这次合影已取消，请重新邀请。')
    return false
  }
  function tick(){
    if(disposed||['saving','result','error'].includes(state.phase))return
    if(!valid())return
    if(now()>=expires&&state.phase!=='ready'){
      fail('画面还没准备好，请稍后重试。')
      return
    }
    if(state.phase!=='count')return
    const count=Math.max(0,Math.ceil((deadline-now())/1000))
    if(count!==state.count)update({count,phase:count?'count':'shoot'})
  }
  function shoot(timer=false){
    if(disposed||state.phase!=='ready'||!valid())return false
    const wait=timer?3000:0
    deadline=now()+wait;expires=deadline+3800
    return update({phase:wait?'count':'shoot',count:timer?3:0,message:''})
  }
  function cancel(){
    if(!['count','shoot'].includes(state.phase))return false
    return update({phase:'ready',count:0,message:'已取消倒计时。'})
  }
  function adjust(key,value){
    if(state.phase!=='ready')return false
    if(key==='angle'&&Number.isFinite(value))return update({angle:Math.min(1,Math.max(-1,value))})
    if(key==='gesture'&&state.mode!=='view'&&[null,'wave','heart'].includes(value))return update({gesture:value})
    return false
  }
  function after(expected,source){
    if(disposed||state!==expected||!valid())return
    if(state.phase==='loading'){
      if(++frames>=2)update({phase:'ready'})
      return
    }
    if(state.phase!=='shoot')return
    if(now()>=expires)return fail('画面刚刚中断，请重拍。')
    if(state.ticket&&!grant.consume(state.ticket))return fail('邀请已结束，没有拍照。')
    update({phase:'saving',ticket:0,mode:'view',count:0})
    const work=state
    try{
      // copy() must draw now. The deferred operation is JPEG encoding only.
      Promise.resolve(copy(source)).then(photo=>{
        if(state===work&&photo?.blob)update({photo,phase:'result'})
        else if(state===work)fail('压缩未完成，请重拍。')
      },()=>{if(state===work)fail('压缩未完成，请重拍。')})
    }catch{fail('这一帧无法保存，请重拍。')}
  }
  return {getState:()=>state,subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
    tick,setup,adjust,shoot,cancel,fail,after,
    dispose(){
      disposed=true;listeners.clear()
      state=Object.freeze({phase:'closed'})
    }}
}

let active=null
export function currentCamera(){return active}
export function openCamera(){
  if(active)return active
  setRoofView(true)
  active=createCamera()
  return active
}
export function closeCamera(camera){
  if(!camera||camera!==active)return
  permit.cancel(permit.getState().ticket)
  active=null
  camera.dispose()
  setRoofView(false)
}
