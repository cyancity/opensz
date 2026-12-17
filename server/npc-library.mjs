// Opt-in development middleware. The caller supplies a private local path.
// No listening socket, request logging, save access or external service.
import { createHash, randomBytes } from 'node:crypto'
import { mkdir, lstat, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { citizen, publicAnswers, publicIntents } from '../src/npc-lab/identity.js'
import { regulars } from '../src/npc-lab/contacts.js'

const maxRequest=64*1024
const maxFile=2*1024*1024
const maxBatch=64, maxGroup=16, maxReply=160
const maxEntries=regulars.length*publicIntents.length*maxGroup
const tokenPattern=/^[a-zA-Z0-9_-]{43}$/
const digest=value=>createHash('sha256').update(value).digest('base64url')
const validToken=value=>typeof value==='string' && tokenPattern.test(value)
// Keep a bounded replay history even for a DELETE arriving before its POST.
const maxClosed=4096
const pendingByFile=new Map()

class Rejection extends Error {
  constructor(status,reason) { super(reason);this.status=status }
}
const reject=(status,reason)=>{throw new Rejection(status,reason)}
const invalid=()=>reject(400,'invalid_request')
const exact=(value,keys)=>value!==null && typeof value==='object' && !Array.isArray(value) &&
  Object.keys(value).length===keys.length && keys.every(key=>Object.hasOwn(value,key))
// Check the exact same complete replies as the preview, including punctuation.
// Use the character and topic together in case their templates diverge later.
const authored=new Map(regulars.map(id=>{
  const person=citizen(id)
  const topics=publicIntents.map(intent=>[intent,new Set(publicAnswers(person,intent))])
  return [id,new Map(topics)]
}))
const validPair=(id,intent)=>authored.get(id)?.has(intent)===true
const groupKey=({id,intent})=>id+'|'+intent
const entryKey=row=>groupKey(row)+'|'+row.reply

function validEntry(row,stored=false) {
  return exact(row,stored?['id','intent','reply','digest']:['id','intent','reply']) &&
    authored.get(row.id)?.get(row.intent)?.has(row.reply)===true && [...row.reply].length<=maxReply &&
    (!stored || typeof row.digest==='string' && tokenPattern.test(row.digest))
}

function sameOrigin(req,write) {
  const {host,origin,'sec-fetch-site':site}=req.headers
  if(!write && !origin && (!site||site==='none'||site==='same-origin')) return true
  if(site && site!=='same-origin') return false
  if(typeof host!=='string'||!/^(?:[a-z0-9.-]+|\[[0-9a-f:.]+\])(?::\d+)?$/i.test(host)) return false
  try {
    const expected=new URL((req.socket?.encrypted?'https://':'http://')+host).origin
    return origin===expected
  } catch {return false}
}

// JSON.parse keeps the last of two duplicate properties. Count structural
// colons outside strings as well, so duplicate consent and blocked fields
// cannot disappear during parsing, including escaped property names.
function fieldCount(json) {
  let inString=false,total=0
  for(let i=0;i<json.length;i++) {
    const ch=json[i]
    if(inString && ch==='\\') i++
    else if(ch==='"') inString=!inString
    else if(!inString && ch===':') total++
  }
  return total
}
async function payload(req) {
  if(!/^application\/json(?:\s*;\s*charset\s*=\s*(?:"utf-8"|utf-8))?\s*$/i.test(req.headers['content-type']||'') ||
    req.headers['content-encoding']) reject(415,'json_required')
  const declared=Number(req.headers['content-length'])
  if(declared>maxRequest) reject(413,'too_large')
  const chunks=[]
  let count=0
  try {
    for await(const chunk of req.iterator?.({destroyOnReturn:false})??req) {
      const bytes=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk)
      count+=bytes.length
      if(count>maxRequest) reject(413,'too_large')
      chunks.push(bytes)
    }
    if(Number.isFinite(declared) && declared!==count) invalid()
    const json=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks,count))
    const body=JSON.parse(json)
    if(!validToken(body?.token)) invalid()
    if(req.method==='DELETE') {
      if(!exact(body,['token'])||fieldCount(json)!==1) invalid()
    } else {
      if(!exact(body,['consent','entries','token'])||body.consent!==true||!Array.isArray(body.entries)||!body.entries.length) invalid()
      if(body.entries.length>maxBatch) reject(413,'too_many_entries')
      if(!body.entries.every(row=>validEntry(row))||fieldCount(json)!==3+3*body.entries.length) invalid()
    }
    return body
  } catch(error) {
    if(error instanceof Rejection) throw error
    invalid()
  }
}

async function readLibrary(file) {
  let stat
  try {stat=await lstat(file)} catch(error) {
    if(error.code==='ENOENT') return {entries:[],batches:new Map(),closed:[]}
    throw error
  }
  if(!stat.isFile()||stat.size>maxFile) reject(503,'library_unavailable')
  const source=await readFile(file,'utf8')
  const data=JSON.parse(source)
  const legacy=data?.version===1
  const fields=legacy?['version','entries']:['version','entries','batches','closed']
  if(!exact(data,fields)||(!legacy && data.version!==2)||!Array.isArray(data.entries)||
    data.entries.length>maxEntries||fieldCount(source)!==fields.length+data.entries.length*4) reject(503,'library_unavailable')
  const counts=new Map(),known=new Set()
  for(const row of data.entries) {
    if(!validEntry(row,true)) reject(503,'library_unavailable')
    const key=entryKey(row),group=groupKey(row)
    const n=(counts.get(group)||0)+1
    if(n>maxGroup||known.has(key)) reject(503,'library_unavailable')
    counts.set(group,n)
    known.add(key)
  }
  const batches=new Map(),closed=legacy?[]:data.closed
  if(!legacy) {
    const owners=new Set(data.entries.map(row=>row.digest))
    if(!Array.isArray(data.batches)||!Array.isArray(closed)||closed.length>maxClosed||
      !closed.every(key=>validToken(key)&&!owners.has(key))) reject(503,'library_unavailable')
    for(const pair of data.batches) {
      if(!Array.isArray(pair)||pair.length!==2||!owners.has(pair[0])||batches.has(pair[0])||
        !validToken(pair[1])) reject(503,'library_unavailable')
      batches.set(...pair)
    }
  }
  return {entries:data.entries,batches,closed}
}

async function saveLibrary(file,{entries,batches,closed}) {
  const data=JSON.stringify({version:2,entries,batches:[...batches],closed:closed.slice(-maxClosed)})
  if(Buffer.byteLength(data)>maxFile) reject(409,'library_full')
  await mkdir(dirname(file),{recursive:true,mode:0o700})
  const temp=file+'.'+randomBytes(12).toString('hex')+'.tmp'
  try {
    await writeFile(temp,data,{flag:'wx',mode:0o600})
    await rename(temp,file)
  } catch(error) {
    if(error.code!=='EEXIST') await unlink(temp).catch(()=>{})
    throw error
  }
}

// One local development process can have multiple middleware instances
// after hot reload. Serialize each read/modify/rename transaction by path.
async function serialized(file,action) {
  const before=pendingByFile.get(file)??Promise.resolve()
  const run=before.then(action,action)
  pendingByFile.set(file,run)
  try {return await run}
  finally {if(pendingByFile.get(file)===run) pendingByFile.delete(file)}
}

async function update(file,body) {
  const state=await readLibrary(file)
  const {entries:stored,batches,closed}=state
  const owner=digest(body.token)
  if(!body.entries) {
    state.entries=stored.filter(row=>row.digest!==owner)
    const deleted=stored.length-state.entries.length
    if(!closed.includes(owner)) {
      batches.delete(owner)
      closed.push(owner)
      await saveLibrary(file,state)
    }
    if(!deleted) reject(404,'batch_not_found')
    return {deleted}
  }

  if(closed.includes(owner)) return {added:0}
  // Bind the entire preview, including duplicates owned by someone else.
  // A retry must never add those rows later, even if they have disappeared.
  const signature=digest(JSON.stringify([...new Set(body.entries.map(entryKey))].sort()))
  const owned=stored.filter(row=>row.digest===owner).length
  if(owned) {
    if(batches.get(owner)!==signature) reject(409,'batch_conflict')
    return {added:owned}
  }
  const known=new Set(stored.map(entryKey)),counts=new Map()
  for(const row of stored) counts.set(groupKey(row),(counts.get(groupKey(row))||0)+1)
  const added=[]
  for(const row of body.entries) {
    const key=entryKey(row),group=groupKey(row)
    if(known.has(key)) continue
    const n=(counts.get(group)||0)+1
    if(n>maxGroup||stored.length+added.length>=maxEntries) reject(409,'library_full')
    known.add(key)
    counts.set(group,n)
    added.push(row)
  }
  if(added.length) batches.set(owner,signature)
  else closed.push(owner)
  for(const {id,intent,reply} of added) stored.push({id,intent,reply,digest:owner})
  await saveLibrary(file,state)
  return {added:added.length}
}

export function createNpcLibrary({file}) {
  if(typeof file!=='string'||!file.trim()) throw new TypeError('A local library file is required')
  const path=resolve(file)
  return async function npcLibrary(req,res,next) {
    const url=req.url||''
    const marker=url.indexOf('?')
    if((marker<0?url:url.slice(0,marker))!=='/npc-library') return next()
    res.setHeader('Content-Type','application/json; charset=utf-8')
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Cross-Origin-Resource-Policy','same-origin')
    res.removeHeader?.('Access-Control-Allow-Origin')
    res.removeHeader?.('Access-Control-Allow-Credentials')
    function send(status,data) {
      res.statusCode=status
      res.end(JSON.stringify(data))
    }
    try {
      const write=req.method==='POST'||req.method==='DELETE'
      if(!write && req.method!=='GET') {
        res.setHeader('Allow','GET, POST, DELETE')
        reject(405,'method_not_allowed')
      }
      if(!sameOrigin(req,write)) reject(403,'same_origin_required')
      if(req.headers.authorization || req.headers['x-api-key'] || req.headers['proxy-authorization']) invalid()
      if(!write) {
        if(marker<0||url.length>180||Number(req.headers['content-length'])>0||req.headers['transfer-encoding']) invalid()
        const params=new URLSearchParams(url.slice(marker+1))
        const id=params.get('id'),intent=params.get('intent')
        if(params.size!==2||!validPair(id,intent)) invalid()
        const {entries:rows}=await serialized(path,()=>readLibrary(path))
        const replies=rows.filter(row=>row.id===id && row.intent===intent).map(row=>row.reply)
        return send(200,{replies})
      }
      if(marker!==-1) invalid()
      const body=await payload(req)
      const result=await serialized(path,()=>update(path,body))
      send(200,result)
    } catch(error) {
      // Do not echo submitted values, errors, URLs, paths or credentials.
      req.resume?.()
      if(error instanceof Rejection) send(error.status,{error:error.message})
      else send(503,{error:'library_unavailable'})
    }
  }
}
