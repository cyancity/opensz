import {startActivity,saveActivity,advance,offer} from '../progress.js'
import {validShot} from '../../../sz3/postcard/session.js'
import {routeIssue} from './route.js'
import {peerSlot} from './peers.js'
import {guide} from './guide.js'
import {records,sameWork} from './record.js'

export function createWalk({shelf,read,pose,key,storage=()=>localStorage,
  events=globalThis.window,now=()=>performance.now()}) {
  const listeners=new Set(), file=records(key,shelf,storage)
  let state=Object.freeze({active:false,draft:null,kept:null,hint:null,notice:'',
    temporary:false,saveWarning:'',...file.load(),works:shelf.list()})
  let run=null, epoch=0, seq=0, next=0, scan, getPeers, lock, pending, shot

  function publish(change,persist=false) {
    const result={...state,...change}
    if (persist) {
      result.temporary=!file.save(result)
      result.saveWarning=result.temporary?file.failureMessage:''
    }
    state=Object.freeze(result)
    for (const fn of listeners) fn()
    return true
  }
  function detach() {
    if (run) advance(run,{epoch:run.epoch,stop:true})
    run=scan=getPeers=lock=pending=shot=null
    events?.removeEventListener('sz-gesture-selected',onSelected)
  }
  function refresh() {
    const change={works:shelf.list()}
    for (const kind of ['draft','kept']) {
      const work=state[kind]?.work
      if (!work || sameWork(work,shelf.get(work.id))) continue
      if (kind==='draft') {
        detach()
        Object.assign(change,{active:false,hint:null,notice:'活动已卸载或更新，漫游已中断'})
      }
      change[kind]=null
    }
    publish(change,'draft' in change || 'kept' in change)
  }
  const unsubscribe=shelf.subscribe(refresh)
  function start(work,mission,peers) {
    if (run || !sameWork(work,shelf.get(work.id)) || routeIssue(work,mission)) return false
    const draft=state.draft
    if (draft && (draft.mission!==mission || !sameWork(work,draft.work))) return false
    run=startActivity(work,{mission,consent:true,epoch:++epoch,save:draft||undefined})
    scan=peerSlot()
    getPeers=peers
    next=seq=0
    events?.addEventListener('sz-gesture-selected',onSelected)
    return publish({active:true,draft:saveActivity(run),notice:'',hint:null},true)
  }
  function pause() {
    if (!run) return false
    detach()
    return publish({active:false,hint:null},true)
  }
  function discard(draft) {
    return !run && !!draft && draft===state.draft && publish({draft:null},true)
  }

  const stamp=()=>({epoch:run.epoch,cursor:run.cursor,seq:++seq})
  function snapshot(camera=false) {
    const owner=run
    const scene=read(owner,camera,scan,getPeers)
    if (owner!==run) return null
    return {...scene,epoch:owner.epoch,cursor:owner.cursor,permitted:true}
  }
  const inside=f=>f && !f.blocked && f.walkFree && f.reachable && f.metres>=0 && f.metres<2.8
  function apply(f) {
    if (!run || !f || run.epoch!==f.epoch || run.cursor!==f.cursor) return false
    // A cross-tab storage event may still be queued when an input arrives.
    if ((f.press || f.receipt || !run.binding && inside(f)) &&
        !sameWork(run.work,shelf.get(run.work.id))) {
      refresh()
      return false
    }
    const result=advance(run,f)
    run=result.state
    if (result.command!=='advance') return false
    lock=pending=shot=null
    next=0
    const save=saveActivity(run)
    if (run.phase==='done') {
      detach()
      return publish({active:false,hint:null,draft:null,kept:save,notice:'漫游完成'},true)
    }
    return publish({draft:save,hint:null},true)
  }

  // A selection only arms one attempt while the actual animation is at t=0.
  // The player animation tick owns the proof, including immediate cancellation.
  function onSelected() {
    pending=null
    const b=run?.binding
    if (!b || !pose.id || pose.id!==(b.gesture||b.solo) || pose.auto || pose.photo ||
        pose.time!==0 || pose.weight!==0) return
    const f=snapshot()
    if (inside(f)) pending={...stamp(),template:'gesture',gesture:pose.id}
  }
  function frame() {
    if (!run) return
    if (pending) {
      const attempt=pending
      pending=null
      if (pose.id===attempt.gesture && pose.auto===false && pose.photo===false &&
          pose.time>0 && pose.weight>0) {
        const f=snapshot()
        if (!f || apply({...f,receipt:{...attempt,status:'performed',manual:true,photo:false}}) || !run) return
      }
    }
    const t=now()
    if (t<next) return
    next=t+200
    const f=snapshot()
    if (!f) return
    if (!run.binding && (apply(f) || !run)) return
    const key=offer(run,f)
    const hint=guide(run,f,key)
    lock=hint && (key==='checkIn'||key==='companion') ? {key,person:f.person} : null
    if (hint?.label!==state.hint?.label || hint?.glyph!==state.hint?.glyph)
      publish({hint})
  }

  function interact(repeat=false) {
    if (!run || repeat || !lock) return false
    const shown=lock
    const f=snapshot()
    if (!f || offer(run,f)!==shown.key) return false
    return apply({...f,press:{...stamp(),template:shown.key,person:shown.person}})
  }

  // Called at shutter down, before the asynchronous canvas read. Only the
  // owning camera can confirm this ticket at render and successful encoding.
  function shutter() {
    shot=null
    if (run?.binding?.template!=='photo' || !inside(snapshot(true))) return null
    const ticket=shot=stamp()
    let exposed=false
    return {
      expose() {
        if (shot===ticket) {
          exposed=inside(snapshot(true))
          if (!exposed) shot=null
        }
      },
      finish(url) {
        if (shot!==ticket) return false
        shot=null
        if (!exposed || !validShot(url)) return false
        const f=snapshot(true)
        return !!f && apply({...f,receipt:{...ticket,template:'photo',status:'captured'}})
      },
    }
  }
  return {
    getState:()=>state,
    subscribe(fn) { listeners.add(fn);return ()=>listeners.delete(fn) },
    start,pause,discard,frame,interact,canInteract:()=>!!lock,shutter,
    dispose() { pause();unsubscribe();listeners.clear() },
  }
}
