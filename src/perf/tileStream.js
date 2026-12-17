import { Frustum, Matrix4, Vector3 } from 'three'
import { distanceUnits } from './settings.js'
import { cameraFrustum } from './tilePlan.js'

const timeoutMs=15000
const spare=[3,5,7,9]
const maxMemory=[14,22,36,52].map(m=>m*1048576)

export function tileMetrics() {
  return {
    ready:false,failed:false,resident:0,pending:0,loading:0,queued:0,requests:0,
    bytes:0,residentBytes:0,gpuBytes:0,triangles:0,draws:0,evictions:0,aborted:0,
    lod:[0,0,0],near:0,nearReady:0,firstReadyMs:0,centre:null,
  }
}

// One root per cell. An arriving replacement is attached before the old
// geometry is removed, with no suspension or React commit between the two.
export function createTileStream({root,load,onReady,onFail,stats=tileMetrics(),now=()=>performance.now()}) {
  const resident=new Map(),pending=new Map()
  const frustum=new Frustum(),matrix=new Matrix4(),eye=new Vector3()
  let requested=new Map(),queued=[],tier=2,bookmark=null
  // A temporary camera can move kilometres while its owner stays on foot.
  // Preserve only their centre cell, within the existing spare/byte limits.
  function keepOrigin(on){
    if(!on)bookmark=null
    else if(!bookmark&&resident.has(stats.centre))bookmark=stats.centre
  }
  let first=true,closed=false,failed=false,deadline=0,cleanup=0

  function retire(id,cell) {
    resident.delete(id)
    cell.tile.dispose()
    stats.evictions++
  }
  function trim(time) {
    const unused=[]
    let memory=0
    for(const [id,cell] of resident) {
      if(!requested.has(id)) unused.push([id,cell])
      memory+=cell.tile.memory
    }
    unused.sort((a,b)=>Number(a[0]===bookmark)-Number(b[0]===bookmark)||a[1].last-b[1].last)
    for(const [id,cell] of unused) {
      if((id===bookmark||time-cell.last<3500) && resident.size<=requested.size+spare[tier] && memory<=maxMemory[tier]) break
      memory-=cell.tile.memory
      retire(id,cell)
    }
    cleanup=time+480
  }
  function refresh() {
    queued=[]
    let near=0,ready=0
    for(const next of requested.values()) {
      const cell=resident.get(next.id)
      const loaded=cell?.lod===next.lod
      if(next.core) {near++;if(loaded) ready++}
      if(!loaded&&!pending.has(next.id)) queued.push(next)
    }
    stats.near=near
    stats.nearReady=ready
    stats.resident=resident.size
    stats.loading=pending.size
    stats.queued=queued.length
    stats.pending=stats.loading+stats.queued
    stats.gpuBytes=stats.residentBytes=0
    stats.lod.fill(0)
    for(const cell of resident.values()) {
      stats.gpuBytes+=cell.tile.memory
      stats.residentBytes+=cell.file.bytes
      stats.lod[cell.lod]++
    }
    stats.ready=!failed&&!closed&&stats.centre!==null&&near===ready
    if(first && stats.ready) {
      first=false
      stats.firstReadyMs=now()
      onReady?.()
    }
  }
  function cancel(job) {
    if(job.controller.signal.aborted) return
    clearTimeout(job.timer)
    job.controller.abort()
    stats.aborted++
  }
  function fail() {
    if(closed||failed) return
    failed=stats.failed=true
    stats.ready=false
    for(const job of pending.values()) cancel(job)
    pending.clear()
    queued.length=0
    stats.pending=stats.loading=stats.queued=0
    // Keep all committed cells alive until the parent fallback commits.
    onFail?.()
  }
  async function start(next) {
    const job={controller:new AbortController(),lod:next.lod}
    const signal=job.controller.signal
    const {id,lod,file}=next
    pending.set(id,job)
    job.timer=setTimeout(fail,timeoutMs)
    stats.requests++
    try {
      const tile=await load(next,signal)
      if(closed||failed||signal.aborted) {tile.dispose();return}
      stats.bytes+=file.bytes
      const wanted=requested.get(id)
      const old=resident.get(id)
      if(!wanted || (wanted.lod!==lod && old)) {tile.dispose();return}
      // A moving camera can promote a tile before its first decode ends.
      // Show that first result while the new level streams in.
      tile.scene.name='City '+id+' L'+lod
      root.add(tile.scene)
      if(old) retire(id,old)
      resident.set(id,{tile,lod,file,last:now()})
    } catch {
      if(!signal.aborted) fail()
    } finally {
      clearTimeout(job.timer)
      // Returning to a cell can start another job while this decode winds down.
      if(pending.get(id)===job) pending.delete(id)
      if(!closed&&!failed) refresh()
    }
  }
  function update(plan) {
    if(closed||failed) return
    tier=plan.tier
    stats.centre=plan.centre
    const time=now()
    requested=new Map(plan.wanted.map(r=>[r.id,r]))
    const home=requested.get(bookmark),saved=resident.get(bookmark)
    if(home&&saved&&saved.lod<home.lod&&stats.residentBytes<=maxMemory[tier]){
      requested.set(home.id,{...home,lod:saved.lod,file:saved.file})
    }
    for(const [id,job] of pending) {
      const next=requested.get(id)
      if(!next || (next.lod!==job.lod && resident.has(id))) {
        // Decoders can outlive abort(). Never let abandoned views starve
        // the live camera of all its near-tile loading slots.
        pending.delete(id)
        cancel(job)
      }
    }
    for(const [id,cell] of resident) {
      cell.tile.scene.visible=requested.has(id)
      if(cell.tile.scene.visible) cell.last=time
    }
    trim(time)
    refresh()
  }

  // Async completions only mark work available. The render loop meters
  // requests, even on a fast local cache. No waterfall of promise retries.
  function pump() {
    if(closed||failed) return
    const time=now()
    if(time>=cleanup) {trim(time);refresh()}
    const limit=tier<2?2:3
    if(time<deadline||!queued.length||pending.size>=limit) return
    const count=stats.requests===0?2:1
    deadline=time+(stats.ready?40:22)
    for(let i=0;i<count&&queued.length&&pending.size<limit&&!failed;i++) {
      void start(queued.shift())
    }
    refresh()
  }

  function cull(camera) {
    cameraFrustum(camera,frustum,matrix)
    eye.setFromMatrixPosition(camera.matrixWorld)
    let draws=0,triangles=0
    const range=distanceUnits[tier]+5
    for(const [id,cell] of resident) {
      const request=requested.get(id)
      if(!request) continue
      const tile=cell.tile
      const shadow=request.dist<72 && cell.lod<2
      const visible=frustum.intersectsBox(tile.bounds)
      tile.scene.visible=visible||shadow
      if(!tile.scene.visible) continue
      for(const mesh of tile.meshes) {
        const box=mesh.userData.tileBounds
        const seen=visible && frustum.intersectsBox(box) && box.distanceToPoint(eye)<range
        // Outside the view, nearby walls can still cast into the sun map.
        mesh.visible=seen || (shadow&&mesh.castShadow)
        if(seen) {draws++;triangles+=mesh.userData.tileTriangles}
      }
    }
    stats.draws=draws
    stats.triangles=triangles
  }
  function dispose() {
    if(closed) return
    closed=true
    for(const job of pending.values()) cancel(job)
    pending.clear()
    requested.clear()
    for(const [id,cell] of resident) retire(id,cell)
    refresh()
    stats.triangles=stats.draws=0
  }
  return {update,pump,cull,dispose,stats,fail,keepOrigin}
}
