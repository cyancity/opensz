import {scopedKey} from '../../../sz3/life/profiles.js'
import {ACTIVITY_LIMIT,normalizeActivity,parseActivity} from '../schema.js'
import futian from '../futian.json' with {type:'json'}

const key=scopedKey('opensz-walk-shelf-v2')
const byteLimit=512*1024
const encoder=new TextEncoder()
export const cardLimit=24
export const example=normalizeActivity(futian)
const unavailable='无法读取本机存储，仍可查看内置示例。'
const damaged='漫游卡数据异常，已保留原数据，暂停安装和卸载。'
const tooLarge=s=>s.length>byteLimit||encoder.encode(s).length>byteLimit

export async function readWalkFile(file){
  if(typeof file?.name!=='string'||!/^.+\.json$/i.test(file.name))
    throw Error('请选择 .json 文件。')
  if(!Number.isSafeInteger(file.size)||file.size<1||file.size>ACTIVITY_LIMIT)
    throw Error('文件不能为空或超过 128 KiB。')
  let text
  try{
    const data=await file.arrayBuffer()
    if(!(data instanceof ArrayBuffer)||data.byteLength>ACTIVITY_LIMIT||data.byteLength!==file.size)
      throw Error()
    // Preserve a single optional BOM for parseActivity.
    text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(data)
  }catch{throw Error('读取失败，请选择本机的 UTF-8 文件。')}
  try{return parseActivity(text)}
  catch{throw Error('漫游卡无效，请对照 API 2 示例检查字段、文案、相对坐标和活动。')}
}

function snapshot(cards=[],error=''){
  return Object.freeze({items:Object.freeze([example,...cards]),error})
}

function decode(raw){
  if(raw===null)return snapshot()
  if(typeof raw!=='string'||tooLarge(raw))return snapshot([],damaged)
  let data
  try{data=JSON.parse(raw)}catch{return snapshot([],damaged)}
  if(!data||!Object.hasOwn(data,'version')||!Object.hasOwn(data,'items')||
    data.version!==2||!Array.isArray(data.items)||data.items.length>cardLimit||
    Object.keys(data).length!==2)return snapshot([],damaged)

  // Never choose a winner for an ambiguous ID or silently rewrite a damaged shelf.
  const cards=new Map()
  let error=''
  for(const input of data.items){
    try{
      const work=normalizeActivity(input)
      if(work.id===example.id||cards.has(work.id)){
        error=damaged
        cards.set(work.id,null)
      }else cards.set(work.id,work)
    }catch{error=damaged}
  }
  return snapshot([...cards.values()].filter(Boolean),error)
}

// One profile per page, as in profiles.js. Only this key stores API 2 works.
// Keep snapshots stable for useSyncExternalStore and re-read before each write.
export function createShelf(storage,events){
  const listeners=new Set()
  const failed=snapshot([],unavailable)
  let previous,current
  function read(){
    let raw
    try{raw=storage.getItem(key)}
    catch{return failed}
    if(!current||raw!==previous){
      current=decode(raw)
      previous=raw
    }
    return current
  }
  function notify(){
    // A faulty subscriber must not mask a committed change from the runtime.
    for(const listener of [...listeners]){
      try{listener()}catch(error){globalThis.reportError?.(error)}
    }
  }
  function sync(e){
    if((e.key===key||e.key===null)&&(!e.storageArea||e.storageArea===storage)){
      read()
      notify()
    }
  }
  function subscribe(fn){
    if(!listeners.size)events?.addEventListener('storage',sync)
    listeners.add(fn)
    return ()=>{
      listeners.delete(fn)
      if(!listeners.size)events?.removeEventListener('storage',sync)
    }
  }
  function save(items){
    if(items.length>cardLimit)throw Error('每个角色最多安装 '+cardLimit+' 张漫游卡。')
    const raw=JSON.stringify({version:2,items})
    if(tooLarge(raw))throw Error('漫游卡总容量为 512 KiB，请先卸载其他卡片。')
    try{
      if(items.length)storage.setItem(key,raw)
      else storage.removeItem(key)
    }catch{throw Error('无法保存更改，请检查本机空间和浏览器存储权限。')}
    previous=items.length?raw:null
    current=snapshot(items)
    notify()
  }
  function installed(consent){
    if(consent!==true)throw Error('请先确认本次操作。')
    const {items,error}=read()
    if(error)throw Error(error)
    return items.slice(1)
  }
  function install(input,{consent}={}){
    const items=installed(consent)
    const work=normalizeActivity(input)
    if(work.id===example.id)throw Error('此编号属于内置示例，请修改文件中的 id。')
    if(items.some(card=>card.id===work.id))throw Error('编号已存在，请更改 id 或先卸载旧卡。')
    save([...items,work])
  }
  function remove(work,{consent}={}){
    const items=installed(consent)
    if(!items.includes(work))throw Error('卡片已变更或无法卸载，请重新选择。')
    save(items.filter(card=>card!==work))
  }
  return Object.freeze({list:()=>read().items,get:id=>read().items.find(card=>card.id===id),
    subscribe,read,install,remove})
}

function local(){
  try{return globalThis.localStorage}catch{return null}
}
export const shelf=createShelf(local(),globalThis.window)
