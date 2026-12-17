// The optional social module registers a read-only predicate when loaded.
// No network, avatar, or invitation data crosses into the driving renderer.
let shared=()=>false
export function bindPassenger(read){
  shared=read
  return ()=>{if(shared===read)shared=()=>false}
}
export function hasPassenger(){return shared()}
