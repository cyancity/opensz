// Activating another walk pauses the previous draft. Reading a cover never
// consumes progress. Photo goals, transit pins and jobs have separate owners.
export function createShelf(catalog){
  const entries=new Map(catalog.map(entry=>[entry.id,entry]))
  if(entries.size!==catalog.length)throw new Error('重复的漫游编号')
  let current=null,revision=0
  const watchers=new Set(),off=[]
  function change(entry){
    const active=entry.store.getState().active
    if(active?current===entry:current!==entry)return
    const last=current
    current=active?entry:null
    const turn=++revision
    if(active)last?.store.pause()
    // Pausing or notifying can switch walks synchronously. The nested
    // change already notified listeners of the newer selection.
    for(const cb of [...watchers]){
      if(turn!==revision)break
      if(watchers.has(cb))cb()
    }
  }
  for(const entry of entries.values()){
    off.push(entry.store.subscribe(()=>change(entry)))
    change(entry)
  }
  return {
    get:id=>entries.get(id),items:catalog,
    current:()=>current,
    subscribe(fn){
      const notify=()=>fn()
      watchers.add(notify)
      return ()=>watchers.delete(notify)
    },
    dispose(){for(const remove of off)remove();off.length=0;watchers.clear()},
  }
}
