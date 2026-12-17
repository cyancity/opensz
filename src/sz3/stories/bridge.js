let active=null,tracked=null,unsubscribe=null,revision=0
const shelves=[],peers=[]
const watchers=new Set()
export function subscribe(fn){
  const notify=()=>fn()
  watchers.add(notify)
  return ()=>watchers.delete(notify)
}
export function snapshot(){return active}

// The newest mounted source owns the bridge. A cleanup belongs to one
// registration, even if two callers share the same shelf or reader.
function attach(list,source,refresh){
  const link={source}
  list.push(link)
  refresh?.()
  return ()=>{
    const index=list.indexOf(link)
    if(index<0)return
    list.splice(index,1)
    if(index===list.length)refresh?.()
  }
}

function read(){
  const next=tracked?.current()??null
  if(active===next)return
  active=next
  const turn=++revision
  for(const fn of [...watchers]){
    if(turn!==revision)break
    if(watchers.has(fn))fn()
  }
}

function follow(){
  const shelf=shelves.at(-1)?.source??null
  if(shelf===tracked)return
  unsubscribe?.()
  tracked=shelf
  unsubscribe=shelf?.subscribe(read)
  read()
}

// A session can render its own tiny, live HUD only after it was opened.
// No story code, audio, or skyline props are loaded at city startup.
export function trackShelf(shelf){
  return attach(shelves,shelf,follow)
}

export function getPeers(){
  const read=peers.at(-1)?.source
  return read?read():[]
}
export function connectPeers(read){
  return attach(peers,read)
}
