import {validateMod} from './modSchema.js'

// One origin-local key. No game/profile keys, grants, running sessions, model
// paths or file handles live here. Revalidate on library changes and page restore.
export const LIBRARY_KEY='opensz-mod-library-v1'
export function libraryEvent(event,storage){
  return (event.key===LIBRARY_KEY||event.key===null)&&(!event.storageArea||event.storageArea===storage)
}
export const FILE_LIMIT=128*1024
export const LIBRARY_LIMIT=512*1024
export const WORK_LIMIT=24
const encoder=new TextEncoder()
const bytes=s=>encoder.encode(s).length
const tooBig=(s,limit)=>s.length>limit||bytes(s)>limit
const fileLimit='每个作品最大为 128 KiB。'
const unavailable='本机存储不可用，仍可导入和单次试玩。'
const invalidStorage='本机工坊数据损坏或版本不兼容，已保留原数据。仍可单次试玩。'
const stale='本机作品已经变更，请重新选择并确认。'

export function validatedWork(input){
  const mod=validateMod(input)
  if(!mod.permissions.length)throw Error('作品还没有可试玩的内容。')
  if(tooBig(JSON.stringify(mod),FILE_LIMIT))throw Error(fileLimit)
  return mod
}

export function parseWork(source){
  if(typeof source!=='string'||tooBig(source,FILE_LIMIT))throw Error(fileLimit)
  let input
  try{input=JSON.parse(source.replace(/^\uFEFF/,''))}
  catch{throw Error('需要有效的 JSON 文件。')}
  return validatedWork(input)
}

export async function readWorkFile(file){
  if(!file||!/^.+\.json$/i.test(file.name))throw Error('请选择扩展名为 .json 的作品。')
  if(!Number.isSafeInteger(file.size)||file.size<0||file.size>FILE_LIMIT)throw Error(fileLimit)
  let source
  try{
    const data=await file.arrayBuffer()
    if(data.byteLength>FILE_LIMIT)throw Error(fileLimit)
    source=new TextDecoder('utf-8',{fatal:true}).decode(data)
  }catch{throw Error('无法读取作品，请确认文件是 UTF-8 编码。')}
  return parseWork(source)
}

// Pretty-printed downloads normally make editing easier. Compact large files
// so every downloaded document can be selected in the same file picker.
export function exportWork(input){
  const mod=validatedWork(input)
  const pretty=JSON.stringify(mod,null,2)
  return tooBig(pretty,FILE_LIMIT)?JSON.stringify(mod):pretty
}

export function browserStorage(){
  try{return globalThis.localStorage??null}catch{return null}
}

export function readLibrary(storage){
  let raw
  try{raw=storage.getItem(LIBRARY_KEY)}
  catch{return {items:[],error:unavailable}}
  if(raw===null)return {items:[]}
  const invalid={items:[],error:invalidStorage}
  if(typeof raw!=='string'||tooBig(raw,LIBRARY_LIMIT))return invalid
  let data
  try{data=JSON.parse(raw)}catch{return invalid}
  if(data?.version!==1||!Array.isArray(data.items)||data.items.length>WORK_LIMIT||
    Object.keys(data).length!==2)return invalid
  const items=[],ids=new Set()
  let skipped=0
  for(const input of data.items){
    try{
      const mod=validatedWork(input)
      if(ids.has(mod.id)){skipped++;continue}
      ids.add(mod.id)
      items.push(mod)
    }catch{skipped++}
  }
  return skipped?{items,warning:`已忽略 ${skipped} 份无效或重复记录，下次更改列表时将清理。`}:{items}
}

const same=(a,b)=>a?.id===b?.id&&JSON.stringify(a)===JSON.stringify(b)
export function installedCopy(items,mod){
  return mod&&items.find(item=>same(item,mod))
}

function save(storage,items){
  if(items.length>WORK_LIMIT)throw Error(`本机最多保存 ${WORK_LIMIT} 份作品，请先移除其他作品。`)
  const raw=JSON.stringify({version:1,items})
  if(tooBig(raw,LIBRARY_LIMIT))throw Error('作品库容量为 512 KiB，请先移除其他作品。')
  try{
    if(items.length)storage.setItem(LIBRARY_KEY,raw)
    else storage.removeItem(LIBRARY_KEY)
  }catch{throw Error('无法保存更改，请检查本机存储空间和浏览器权限。')}
  return {items}
}

// Confirm a snapshot of the exact previous work before overwriting or
// removing it. A re-opened or stale dialog cannot grant permission by ID.
export function installWork(storage,input,{consent=false,replace=null}={}){
  if(consent!==true)throw Error('请先同意将作品安装到本机。')
  const mod=validatedWork(input)
  const {items,error}=readLibrary(storage)
  if(error)throw Error(error)
  const index=items.findIndex(item=>item.id===mod.id)
  if(index<0){
    if(replace!==null)throw Error(stale)
    items.push(mod)
  }else{
    if(!replace||!same(items[index],validatedWork(replace)))throw Error(stale)
    items[index]=mod
  }
  return save(storage,items)
}

export function removeWork(storage,input,{consent=false}={}){
  if(consent!==true)throw Error('请先确认移除作品。')
  const mod=validatedWork(input)
  const {items,error}=readLibrary(storage)
  if(error)throw Error(error)
  if(!installedCopy(items,mod))throw Error(stale)
  return save(storage,items.filter(item=>item.id!==mod.id))
}
