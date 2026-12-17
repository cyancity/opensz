import { Frustum, Matrix4, Sphere } from 'three'
import { vehicleBytes, vehicleUrl, releaseVehicle, proceduralVehicle } from './vehicleStreamAssets.js'
import { isPrivateVehicle, loadPrivateVehicle } from './privateVehicles.js'

const MiB=1024*1024
// This is the vehicle pool's estimated GPU footprint, not a page-wide
// allocation. Always keep the requested hero, even if it alone exceeds it.
const budgets=[32,48,72,96].map(n=>n*MiB)
const slotLimits=[3,5,7,11]
const nearLimits=[0,1,2,3]
const retainedMs=2400
const missingMs=45000
const idFor=(car,lod)=>car.id+':'+lod
export const stageView=view=>['stage','inside','detail','lift'].includes(view)

export function garageSlots(catalogue, hero, stalls=[]) {
  const slots=Object.create(null)
  let i=0
  for(const car of catalogue) {
    if(car===hero) continue
    if(i>=stalls.length) break
    slots[car.id]=stalls[i++]
  }
  return slots
}

// Called after Camera sets its new pose. The padded frustum starts loading
// just before the car enters the shot. Hysteresis keeps LOD stable near a
// distance boundary. The initial stage view requests only LOD0 + LOD2.
export function createGaragePlanner(catalogue) {
  const frustum=new Frustum(),matrix=new Matrix4(),sphere=new Sphere()
  let near=new Set()
  return function plan({camera,car,slots,view,parkingId,tier=2,settled=false}) {
    const hero=stageView(view)?car:null
    const wanted=hero?[{car,lod:0}]:[]
    if(view==='plot'||view==='city') {
      const personal=view==='plot' && catalogue.find(c=>c.id===parkingId)
      if(personal) wanted.push({car:personal,lod:tier>0?1:2})
      near.clear()
      return {wanted,budget:budgets[tier]}
    }
    camera.updateMatrixWorld()
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(matrix,camera.coordinateSystem,camera.reversedDepth)
    const visible=[]
    for(const c of catalogue) {
      if(c===hero || !slots[c.id]) continue
      const [x,z]=slots[c.id]
      const [l,w,h]=c.dims
      sphere.center.set(x,h*.0005,z)
      sphere.radius=Math.hypot(l,w,h)*.0005+.42
      if(!frustum.intersectsSphere(sphere)) continue
      const distance=camera.position.distanceTo(sphere.center)
      visible.push({car:c,distance})
    }
    visible.sort((a,b)=>a.distance-b.distance)
    const closer=new Set()
    for(const {car:c,distance} of visible.slice(0,slotLimits[tier])) {
      const threshold=(tier===3&&camera.fov<42?(c.bike?7:18):(c.bike?3.7:5.6))+(near.has(c.id)?1.4:0)
      const medium=settled && closer.size<nearLimits[tier] && distance<threshold
      if(medium) closer.add(c.id)
      wanted.push({car:c,lod:medium?1:2})
    }
    near=closer
    return {wanted,budget:budgets[tier]}
  }
}

export const emptyFleet={models:{},stage:null,shown:null,status:'idle',bytes:0}

// Only one resident GLB per car. Defer releasing a replaced scene until the
// React commit that removed the last Display and Plot clone. Decodes that
// lost their consumer are never mounted and can be freed immediately.
export function createVehicleStream({
  load, publish, close=()=>{}, release=releaseVehicle, measure=vehicleBytes,
  now=()=>performance.now(),
}) {
  const cache=new Map(),pending=new Map(),costs=new Map(),failures=new Map()
  const retired=new Set()
  let plan={wanted:[],budget:0},snapshot=emptyFleet,closed=false,disposed=false

  function finish() {
    if(closed&&!disposed&&!pending.size){disposed=true;close()}
  }
  function remove(id) {
    const old=cache.get(id)
    if(!old) return
    cache.delete(id)
    if(old.exposed) retired.add(old.scene)
    else release(old.scene)
  }
  function commit(current) {
    if(current!==snapshot) return
    for(const scene of retired) release(scene)
    retired.clear()
  }
  function publishIfChanged(stage,shown,status) {
    const models={}
    let bytes=0,changed=false
    for(const [id,asset] of cache) {
      bytes+=asset.bytes
      models[id]=asset.scene
      changed||=snapshot.models[id]!==asset.scene
      asset.exposed=true
    }
    if(!changed && Object.keys(snapshot.models).length===cache.size &&
      snapshot.stage===stage && snapshot.shown===shown && snapshot.status===status) return
    snapshot={stage,shown,status,models,bytes}
    publish(snapshot)
  }

  function start({car,lod,key}) {
    const controller=new AbortController()
    pending.set(key,controller)
    const {signal}=controller
    async function run() {
      let scene
      try {
        // Local files and built-in generated cars never construct a network URL.
        scene=await (isPrivateVehicle(car)?loadPrivateVehicle(car,signal)
          :car.procedural?proceduralVehicle(car,lod):load(vehicleUrl(car,lod),signal))
        if(closed||signal.aborted) return
        const bytes=measure(scene)
        costs.set(key,bytes)
        // If a promotion is too expensive, keep the lower LOD in place.
        // Re-evaluate priorities, as the camera may have moved mid-decode.
        if(!targets(now()).some(entry=>entry.key===key)) return
        remove(car.id)
        cache.set(car.id,{scene,bytes,lod,key,used:now(),exposed:false})
        scene=null
      } catch(error) {
        if(!closed&&!signal.aborted) failures.set(key,now()+missingMs)
      } finally {
        if(scene) release(scene)
        pending.delete(key)
        if(closed) finish()
        else reconcile()
      }
    }
    void run()
  }

  function targets(time) {
    let left=plan.budget
    const chosen=[]
    for(const {car,lod:preferred} of plan.wanted) {
      for(let lod=preferred;lod<=2;lod++) {
        const local=isPrivateVehicle(car)
        const key=idFor(car,local?'local':lod)
        if(failures.get(key)>time) continue
        const cost=costs.get(key)
        if(lod!==0 && (left<=0 || cost>left)) continue
        // A local file has a single resolution. Keep it resident when moving
        // between a parking space and the turntable without fetching another LOD.
        chosen.push({car,lod:local?-1:lod,key})
        left-=cost??cache.get(car.id)?.bytes??0
        break
      }
    }
    return chosen
  }

  function reconcile() {
    if(closed) return
    const time=now()
    const stage=plan.wanted[0]?.lod===0?plan.wanted[0].car.id:null
    const choices=targets(time)
    const active=stage && choices.find(c=>c.car.id===stage)
    const ready=stage && cache.get(stage)
    const status=!stage?'idle':!active?'failed':ready?.key!==active.key?'loading':
      ready.lod<=0?'ready':'fallback'
    // Keep the last stage intact if the new selection has no preview yet.
    // A quick sequence A → B → C only ever commits the latest selection.
    const shown=status==='loading'&&!ready&&cache.has(snapshot.shown)?snapshot.shown:stage
    const keep=new Set(choices.map(c=>c.car.id))
    const idle=[]
    let used=0
    for(const [id,asset] of cache) {
      if(asset.lod===0 && id!==shown && id!==stage) {remove(id);continue}
      if(keep.has(id)||id===shown) {
        asset.used=time
        used+=asset.bytes
      } else idle.push([id,asset])
    }
    // First evict off-screen models, least recently seen first. Retain a
    // short grace interval for a pan which immediately reverses direction.
    idle.sort((a,b)=>b[1].used-a[1].used)
    for(const [id,asset] of idle) {
      if(time-asset.used>retainedMs || used+asset.bytes>plan.budget) remove(id)
      else used+=asset.bytes
    }
    const queue=(status==='loading'?[active]:choices).filter(({car,key})=>cache.get(car.id)?.key!==key)
    for(const [key,handle] of pending) {
      if(!queue.some(c=>c.key===key)) handle.abort()
    }
    publishIfChanged(stage,shown,status)
    for(const target of queue) {
      if(pending.size>=2 || closed) break
      if(!pending.has(target.key)) start(target)
    }
  }
  function update(request) {
    if(closed) return
    plan=request
    reconcile()
  }
  function dispose() {
    if(closed) return
    closed=true
    for(const handle of pending.values()) handle.abort()
    for(const id of cache.keys()) remove(id)
    commit(snapshot)
    finish()
  }
  return {update,commit,dispose}
}
