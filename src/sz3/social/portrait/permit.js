// Single exposure on one established private channel. No pixels, location,
// pose, name or profile travel with this tiny invitation. Revocation and
// deadlines override all ongoing UI, including an already open viewfinder.
const ASK=1, ACCEPT=2, END=3, SHOT=4, CONFIRM=5
const ASK_MS=15000, SHOT_MS=24000, GRACE=2400
const INTERVAL=800, LEASE=2400
const valid=n=>Number.isSafeInteger(n)&&n>=0&&n<2**42
function ticket(){
  return (crypto.getRandomValues(new Uint32Array(1))[0]%2147483647)+1
}
export function createPortrait({now=Date.now,clock=()=>performance.now(),near,send,notify,next=ticket}){
  let active=null,deadline=0,nextAsk=0,lastOffer=-Infinity
  let pending=null,nextConfirm=0,confirmed=0,freshUntil=0
  const retired=new Map()
  function publish(mode,id,born,until,line){
    const remaining=until-now()
    deadline=clock()+Math.min(remaining,mode==='asking'||mode==='incoming'?ASK_MS:SHOT_MS)
    active=Object.freeze({mode,id,born,until})
    notify(active,line)
  }
  function emit(op,r,end=0){
    try{return !!send({op:'portrait',value:[op,r.id,r.born,end]})}catch{return false}
  }
  function stop(line='',op=0){
    const r=active
    if(!r)return false
    if(retired.size>=32)retired.delete(retired.keys().next().value)
    retired.set(r.id,clock()+ASK_MS+GRACE)
    active=null
    if(op&&!emit(op,r)){
      if(op===END&&r.mode==='joined'){
        pending={id:r.id,born:r.born,until:r.until,deadline,retry:clock()+400}
        line='本机已撤回，通知未送达，对方仍可能拍摄。'
      }else if(op===SHOT)line='连接不稳，本次未拍摄。'
      else line=line||'本机已取消合影，通知未送达。'
      notify(null,line)
      return false
    }
    if(!line&&op===END)line=r.mode==='joined'?'本机已撤回，网络延迟时对方仍可能拍摄。':'合影已取消。'
    notify(null,line)
    return true
  }
  // A successful send only means queued locally. Bound the shutter window
  // even when END cannot reach the photographer. Never renew the hard limit.
  function retry(force=false){
    if(!pending)return
    if(clock()>=pending.deadline||now()>=pending.until){pending=null;return}
    if(!force&&clock()<pending.retry)return
    pending.retry=clock()+400
    if(emit(END,pending))pending=null
    if(force)notify(null,'上次合影撤回通知未送达，对方仍可能拍摄。')
  }
  const separated=()=>stop('两人走远了，合影已取消。',END)
  function expire(refresh=true){
    retry()
    if(!active)return
    if(now()>=active.until||clock()>=deadline)return stop('合影已过期，想拍可以再约。',END)
    if(!near())return separated()
    if(active.mode==='ready'&&clock()>=freshUntil)return stop('未收到持续确认，合影已取消。',END)
    if(refresh&&active.mode==='joined'&&clock()>=nextConfirm){
      nextConfirm=clock()+INTERVAL
      emit(CONFIRM,active,Math.floor(now()))
    }
  }
  function ask(){
    expire()
    if(active||pending||!near()||clock()<nextAsk)return false
    const born=Math.floor(now()),id=next()
    if(!valid(born)||retired.has(id))return false
    if(!emit(ASK,{id,born}))return false
    nextAsk=clock()+3000
    publish('asking',id,born,born+ASK_MS)
    return true
  }
  function accept(view){
    expire()
    if(view!==active||active?.mode!=='incoming')return false
    const {id,born}=active,until=Math.min(Math.floor(now())+SHOT_MS,born+ASK_MS+SHOT_MS)
    if(!emit(ACCEPT,active,until)){stop('没有送达，请重新邀请。');return false}
    nextConfirm=clock()+INTERVAL
    publish('joined',id,born,until,'已同意一张街拍，等朋友按快门。可在同行撤回，断网时撤回可能延迟。')
    return true
  }
  function receive(msg){
    if(!Array.isArray(msg)||msg.length!==4)return
    const [op,id,born,end]=msg
    if(!Number.isInteger(op)||op<ASK||op>CONFIRM||!Number.isInteger(id)||id<1||id>2147483647||
      !valid(born)||!valid(end)||(op!==ACCEPT&&op!==CONFIRM&&end!==0))return
    expire(false)
    const time=now()
    if(op===ASK){
      if(active||pending||born>time+GRACE||time>=born+ASK_MS||clock()-lastOffer<3000||!near())return
      for(const [key,t] of retired)if(clock()>=t)retired.delete(key)
      if(retired.has(id))return
      lastOffer=clock()
      publish('incoming',id,born,born+ASK_MS,'朋友想拍一张合影，点同行图标（双人）回应。')
      return
    }
    if(!active||active.id!==id||active.born!==born)return
    if(op===END)return stop('这次合影已结束。')
    if(op===SHOT&&active.mode==='joined')return stop('朋友按下了快门。')
    if(op===CONFIRM&&active.mode==='ready'){
      if(end<=confirmed||end>=active.until||end>time+GRACE||end<=time-LEASE)return
      // A queued confirmation can advance the lease only by the elapsed
      // sender time. Delivery delay and duplicates cannot buy extra time.
      freshUntil=Math.min(clock()+LEASE,freshUntil+(end-confirmed))
      confirmed=end
      return
    }
    if(op!==ACCEPT||active.mode!=='asking'||end<=time||end>born+ASK_MS+SHOT_MS||
        end>time+SHOT_MS+GRACE||end<=time+SHOT_MS-LEASE)return
    confirmed=end-SHOT_MS
    freshUntil=clock()+LEASE
    publish('ready',id,born,end,'朋友同意了，点同行图标（双人）→ 打开合影相机。')
  }
  function allowed(view){
    expire()
    return !!active&&active.mode==='ready'&&active===view
  }
  function close(){
    stop()
    pending=null
    retired.clear()
    lastOffer=-Infinity
    nextAsk=0
  }
  return {ask,accept,receive,expire,allowed,close,separated,resume:()=>retry(true),
    cancel:()=>stop('',END),expose:view=>allowed(view)&&stop('',SHOT)}
}
