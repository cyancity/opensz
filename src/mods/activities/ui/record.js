import {matchActivitySave,normalizeActivity,ACTIVITY_LIMIT} from '../schema.js'

const incompatible='漫游进度版本不支持或数据异常，已保留原存档。新进度仅在本页保留。'
const changed='漫游进度已在其他页面变更，已保留本机存档。新进度仅在本页保留。'
const unavailable='存储不可用，新进度仅在本页保留。'

export function sameWork(a,b) {
  if (!a || !b) return false
  try {
    return JSON.stringify(normalizeActivity(a))===JSON.stringify(normalizeActivity(b))
  } catch { return false }
}

export function records(key,shelf,storage) {
  let warning='', previous=null
  function restore(entry,done) {
    if (entry==null) return null
    try {
      const save=matchActivitySave(entry,shelf.get(entry.work?.id),entry.mission)
      if (!save) return null
      if ((save.completed.length===save.work.missions[save.mission].steps.length)!==done)
        throw new TypeError('activity.prefix')
      return save
    } catch {
      // The other slot can still be resumed, but never rewrite this document.
      warning=incompatible
      return null
    }
  }
  function load() {
    let raw
    try { raw=storage().getItem(key)??null }
    catch {
      warning=unavailable
      return {temporary:true,saveWarning:warning}
    }
    previous=raw
    const result={draft:null,kept:null}
    try {
      if (raw===null) return {}
      if (typeof raw!=='string'||raw.length>2*ACTIVITY_LIMIT+1024) throw new TypeError('activity.size')
      const data=JSON.parse(raw)
      if (!Object.hasOwn(data,'v') || data.v!==1 ||
          Object.keys(data).some(k=>!['v','draft','kept'].includes(k))) throw new TypeError('activity.version')
      if (Object.hasOwn(data,'draft')) result.draft=restore(data.draft,false)
      if (Object.hasOwn(data,'kept')) result.kept=restore(data.kept,true)
    } catch {
      warning=incompatible
    }
    return warning ? {...result,temporary:true,saveWarning:warning} : result
  }
  function save({draft,kept}) {
    if (warning) return false
    try {
      const store=storage()
      const raw=JSON.stringify({v:1,draft,kept})
      // A newer client may have written a format we cannot read since load().
      if ((store.getItem(key)??null)!==previous) {
        warning=changed
        return false
      }
      store.setItem(key,raw)
      previous=raw
      return true
    } catch { return false }
  }
  return {load,save,get failureMessage(){return warning||unavailable}}
}
