import { citizen, publicAnswers, publicIntents } from './identity.js'
import { regulars } from './contacts.js'
import { servicesEnabled, siteRequest } from '../feedback/services.js'

export const topics = Object.freeze({
  hello:'打招呼',thanks:'道谢',bye:'道别',directions:'问路',futian:'福田站',pingan:'平安金融中心',
  expo:'会展中心',expoStation:'会展中心站',wongtee:'皇庭广场',sam:'印力中心山姆',metro:'地铁',
  shennan:'深南大道',civic:'市民中心',coco:'购物公园',centralwalk:'中心城',roof:'天台停车场',
})
const validToken = token => typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token)
const validCount = n => Number.isInteger(n) && n > 0 && n <= regulars.length

// Only indices into authored, public responses cross this boundary. Never
// accept a free-form reply, dialogue history, AI result or provider options.
export function preview({ids, intent, variants = {}}) {
  if (!publicIntents.includes(intent) || !Array.isArray(ids)) {
    throw new Error('请选择公共话题和固定街坊。')
  }
  return [...new Set(ids)].map(id => {
    if (!regulars.includes(id)) throw new Error('请重新选择街坊。')
    const replies = publicAnswers(citizen(id), intent)
    const index = variants[id] ?? 0
    if (!Number.isInteger(index) || index < 0 || index >= replies.length) throw new Error('请重新选择回复。')
    return {id,intent,reply:replies[index]}
  })
}

async function request(method, query, payload) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(),10000)
  try {
    const response = await siteRequest('/npc-library' + query, {
      method, signal:controller.signal,
      ...(payload && {headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload)})
    })
    if (response.redirected || !response.headers.get('content-type')?.includes('application/json')) throw new Error()
    const data = await response.json()
    if (method === 'DELETE' && response.status === 404 && data?.error === 'batch_not_found' &&
      Object.keys(data).length === 1) return {deleted:0}
    if (!response.ok) throw new Error()
    return data
  } catch { throw new Error('暂时无法连接本站公共库，请稍后重试。') }
  finally { clearTimeout(timer) }
}

export async function readPublic(id,intent) {
  if (!regulars.includes(id) || !publicIntents.includes(intent)) throw new Error('话题无效。')
  const {replies} = await request('GET','?' + new URLSearchParams({id,intent}))
  const allowed = publicAnswers(citizen(id), intent)
  return allowed.filter(text => Array.isArray(replies) && replies.includes(text))
}

function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').slice(0,43)
}

// Reconstruct retries from public indices only. Never replay stored text.
function retryChoices({picks,intent}) {
  if (!Array.isArray(picks) || !validCount(picks.length)) return null
  const ids = [], variants = {}
  for (const pair of picks) {
    if (!Array.isArray(pair) || pair.length !== 2) return null
    const [id,index] = pair
    if (!regulars.includes(id) || ids.includes(id) || !Number.isInteger(index) ||
      index < 0 || index >= publicAnswers(citizen(id),intent).length) return null
    ids.push(id)
    variants[id] = index
  }
  return {ids,variants,intent}
}

// Separate opaque receipts by profile and by batch so parallel tabs cannot
// overwrite another batch's withdrawal capability. Never put tokens in JSX.
export function createLibrary(scope) {
  // A static copy must not read or change withdrawal receipts for a hosted copy.
  if (!servicesEnabled) {
    const unavailable = async () => {throw new Error('本站未启用公共回复库。')}
    return {enabled:false, list:() => [], share:unavailable, withdraw:unavailable}
  }
  const prefix = scope + '/'
  const receipts = new Map()
  function refresh() {
    try {
      const current = new Map()
      for (let i=0; i<localStorage.length; i++) {
        const key = localStorage.key(i)
        if (!key?.startsWith(prefix)) continue
        const id = key.slice(prefix.length)
        if (!id || id.includes('/')) continue
        const encoded = localStorage.getItem(key)
        let r
        try { r = JSON.parse(encoded) } catch { continue }
        if (!validToken(r?.token) || !publicIntents.includes(r.intent) || !Number.isSafeInteger(r.at)) continue
        if (validCount(r.added) || (r.pending === true && validCount(r.count))) current.set(id,r)
      }
      receipts.clear()
      for (const [id,r] of current) receipts.set(id,r)
    } catch { /* retain in-memory withdrawal if storage becomes unavailable */ }
  }
  refresh()
  const list = () => [...receipts].map(([id,r]) => {
    const {at,added,intent} = r
    return validCount(added) ? {id,at,added,intent} :
      {id,at,intent,pending:true,count:r.count,selection:retryChoices(r)}
  }).sort((a,b) => b.at - a.at)
  function forget(id) {
    receipts.delete(id)
    try { localStorage.removeItem(prefix + id) } catch { /* already closed on server */ }
  }
  return {
    enabled:true,
    list,
    async share(selection,consent,retryId = null) {
      const entries = preview(selection)
      if (consent !== true || !entries.length) throw new Error('请逐条检查后同意共享。')
      refresh()
      const intent = entries[0].intent
      const picks = entries.map(({id,reply}) => [id,publicAnswers(citizen(id),intent).indexOf(reply)])
      const previous = list().find(batch => (retryId === null || batch.id === retryId) &&
        batch.selection && batch.intent === intent &&
        batch.count === entries.length && picks.every(([id,index]) => batch.selection.variants[id] === index))
      if (retryId !== null && !previous) throw new Error('原批次已变更，本次未发送。请检查共享记录。')
      const at = previous?.at ?? Date.now()
      const id = previous?.id ?? at + '-' + crypto.getRandomValues(new Uint32Array(2)).join('-')
      const key = prefix + id
      const receipt = previous ? receipts.get(id) :
        {token:newToken(),pending:true,count:entries.length,picks,at,intent}
      const encoded = JSON.stringify(receipt)
      try {
        if (!previous) {
          if (localStorage.getItem(key) !== null) throw new Error()
          localStorage.setItem(key,encoded)
        }
        if (localStorage.getItem(key) !== encoded) throw new Error()
      } catch { throw new Error('无法保存撤回凭据，未发送。请允许浏览器本机存储。') }
      receipts.set(id,receipt)
      let added
      try {
        const result = await request('POST','',{consent:true,entries,token:receipt.token})
        added = result?.added
        if (Object.keys(result).length !== 1 || !Number.isInteger(added) || added < 0 || added > entries.length) throw new Error()
      } catch { throw new Error('共享结果待核实，可能已公开。可在下方撤回，或重新预览并确认重试。') }
      if (!added) {
        forget(id)
        return {added,saved:true}
      }
      const confirmed = {token:receipt.token,added,at,intent}
      receipts.set(id,confirmed)
      try {
        // A late reply must not restore a receipt withdrawn by another tab.
        if (localStorage.getItem(key) === encoded) localStorage.setItem(key,JSON.stringify(confirmed))
        else refresh()
      } catch { /* the pre-written receipt still permits withdrawal */ }
      return {added,saved:true}
    },
    async withdraw(id) {
      const receipt = receipts.get(id)
      if (!receipt) throw new Error('本机没有找到这批回复。')
      let deleted
      try {
        const result = await request('DELETE','',{token:receipt.token})
        deleted = result.deleted
        if (Object.keys(result).length !== 1 || !Number.isInteger(deleted) ||
          deleted < 0 || deleted > (receipt.added ?? receipt.count)) throw new Error()
      } catch { throw new Error('撤回结果未确认，已保留凭据，请重试撤回。') }
      forget(id)
      return deleted
    }
  }
}
