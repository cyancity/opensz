// 本机分档，名字只决定本地存档槽，不作为联机认证。
// 没有指定角色时，使用默认 opensz-save-v1 槽。
export const cleanName = name => Array.from(String(name||'').replace(/[\x00-\x1f\x7f\ud800-\udfff]/gu,'').trim()).slice(0,16).join('')

// An opaque per-tab reference survives same-tab reloads and history. It
// can't be used as a player ID on another browser. The actual save keys
// keep their original names so old profiles, photos and mods still work.
const prefix='opensz-tab-v1:'
const opaque=/^[0-9a-f]{32}$/
function randomKey(){
  return Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
}

export function tabProfiles(access=()=>globalThis.sessionStorage,random=randomKey){
  const known=new Map()
  function resolve(key){
    if(!opaque.test(key))return ''
    try{
      const player=cleanName(access().getItem(prefix+key))
      if(player)known.set(player,key)
      return player
    }catch{return ''}
  }
  function register(player){
    const name=cleanName(player)
    if(!name)return ''
    const previous=known.get(name)
    if(previous&&resolve(previous)===name)return previous
    try{
      const storage=access()
      for(let i=0;i<storage.length;i++){
        const key=storage.key(i)
        if(key?.startsWith(prefix)&&resolve(key.slice(prefix.length))===name)return known.get(name)
      }
      const key=random()
      if(!opaque.test(key)||storage.getItem(prefix+key)!==null)return ''
      storage.setItem(prefix+key,name)
      return resolve(key)===name?key:''
    }catch{return ''}
  }
  return {register,resolve}
}

const aliases=tabProfiles()
const params=new URLSearchParams(globalThis.location?.search)
const legacy=cleanName(params.get('profile')??params.get('name'))
// The dev-only driver checks the QA slot before enabling its tools.
const qa=!!import.meta.env?.DEV&&params.get('qa')==='1'&&/^(?:city[-_]?)?qa(?:\d+|[-_][a-z0-9_-]+)?$/i.test(legacy)
export const slot=legacy||aliases.resolve(params.get('slot'))
export const profileName=slot||'深漂新人'
export const scopedKey=key=>slot?key+':'+encodeURIComponent(slot):key
export const saveKey=scopedKey('opensz-save-v1')
if(!qa&&globalThis.history&&globalThis.location&&(params.has('profile')||params.has('name'))){
  const next=new URLSearchParams(params)
  const id=aliases.register(slot)
  next.delete('profile');next.delete('name');next.delete('slot')
  if(id)next.set('slot',id)
  try{
    history.replaceState(history.state,'',location.pathname+(next.size?'?'+next.toString():'')+location.hash)
  }catch{ /* A sandbox can block history. Never recreate the old link. */ }
}
export function gameLink(map,extra={},player=slot) {
  const q=new URLSearchParams({map,...extra})
  q.delete('profile');q.delete('name');q.delete('slot')
  if(player){
    if(qa&&slot===player)q.set('profile',slot)
    else{
      const id=aliases.register(player)
      if(id)q.set('slot',id)
    }
  }
  for(const key of ['touch','perf','npc'])if(params.has(key))q.set(key,params.get(key))
  return '?'+q.toString()
}
export function knownProfiles() {
  const list=['']
  try {
    const prefix='opensz-save-v1:'
    for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i)
      if(key?.startsWith(prefix)){
        try { list.push(cleanName(decodeURIComponent(key.slice(prefix.length)))) }catch{ /* 略过异常的角色名 */ }
      }
    }
  } catch { /* 浏览器禁用存储时仍可使用当前页 */ }
  return [...new Set([...list,slot])]
}
