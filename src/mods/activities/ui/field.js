// Import this small adapter from the street owners. The activity catalog,
// storage and UI stay behind the phone's lazy boundary.
let current=null
export function attachWalk(walk) {
  current=walk
  return ()=>{ if (current===walk) current=null }
}
export const field=Object.freeze({
  frame:()=>current?.frame(),
  canInteract:()=>current?.canInteract() ?? false,
  interact:repeat=>current?.interact(repeat) ?? false,
  shutter:()=>current?.shutter() ?? null,
})
