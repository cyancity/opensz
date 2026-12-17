import {prepareFace} from './peerFace.js'

// One bank per live room. These symbols cannot collide with a vehicle ID.
// Entries contain no actor, callback, texture or skeleton. Generation is
// synchronous and a failed build never publishes a partial geometry.
const standard=Symbol('peer-display-geometry')
const street=Symbol('street-companion-geometry')

export function peerGeometry(pool,selector=null){
  const channel=selector?street:standard
  return (key,build)=>{
    let bank=pool.get(channel),entry=bank?.get(key)
    if(!entry){
      const geometry=build()
      if(!geometry?.isBufferGeometry)throw new TypeError('Expected completed peer geometry')
      const pair=selector?prepareFace(geometry):null
      if(!bank)pool.set(channel,bank=new Map())
      entry={geometry,pair,refs:0}
      bank.set(key,entry)
    }
    if(selector)selector.pair=entry.pair
    entry.refs++
    let held=true
    function release(){
      if(!held)return
      held=false
      if(selector)selector.pair=null
      if(--entry.refs)return
      // Detach first. A synchronous dispose listener or a delayed callback
      // may already be admitting a fresh member with the same appearance.
      if(bank.get(key)===entry)bank.delete(key)
      if(!bank.size&&pool.get(channel)===bank)pool.delete(channel)
      // Three releases attributes when either view is disposed. Both must
      // stay alive until the very last user of the shared buffers leaves.
      entry.pair?.far?.dispose()
      entry.geometry.dispose()
    }
    return {geometry:entry.geometry,release}
  }
}
