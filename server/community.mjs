import {validTopic} from './publicIssue.mjs'
import {randomUUID} from 'node:crypto'
import {mkdir,writeFile,readFile,readdir,unlink} from 'node:fs/promises'
import {resolve} from 'node:path'

const maxBody=720*1024
const countLimit=500
const lifespan=30*86400000
const bad=()=>{throw Object.assign(Error('Invalid feedback'),{status:400})}
export function safeDiagnostics(d){
  if(d==null)return null
  if(typeof d!=='object'||Array.isArray(d))bad()
  const out={}
  for(const k of ['x','z','speed','yaw','fps']){
    if(d[k]==null)continue
    if(!Number.isFinite(d[k])||Math.abs(d[k])>1e6)bad()
    out[k]=Math.round(d[k]*100)/100
  }
  if(typeof d.driving==='boolean')out.driving=d.driving
  return out
}

export async function reportData(body) {
  if(body?.consent!==true||typeof body.text!=='string'||body.text.length>1500)bad()
  const text=body.text.trim().replace(/[\x00-\x08\x0b-\x1f]/g,'')
  let screenshot=null
  if(body.screenshot!=null){
    const encoded=body.screenshot
    if(typeof encoded!=='string'||encoded.length>699080||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(encoded))bad()
    const raw=Buffer.from(encoded.slice(23),'base64')
    if(raw.length>524288||raw[0]!==255||raw[1]!==216)bad()
    const {default:sharp}=await import('sharp')
    try{
      const image=sharp(raw,{limitInputPixels:1280*1280,failOn:'warning'})
      const meta=await image.metadata()
      if(meta.format!=='jpeg'||Math.max(meta.width,meta.height)>1280)bad()
      // Strip all EXIF and trailing data. Never host received bytes.
      screenshot='data:image/jpeg;base64,'+(await image.jpeg({quality:78}).toBuffer()).toString('base64')
    }catch{bad()}
  }
  if(!text&&!screenshot)bad()
  return {version:1,...(validTopic(body.topic)?{topic:body.topic}:{}),id:randomUUID(),created:Date.now(),text,screenshot,diagnostics:safeDiagnostics(body.diagnostics)}
}
async function receive(req){
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))bad()
  if(Number(req.headers['content-length'])>maxBody)bad()
  let size=0
  const parts=[]
  for await(const part of req){
    if((size+=part.length)>maxBody)bad()
    parts.push(part)
  }
  try{return JSON.parse(Buffer.concat(parts).toString('utf8'))}catch{bad()}
}
export async function announcements(dir){
  try{
    const src=JSON.parse(await readFile(resolve(dir,'announcements.json'),'utf8'))
    const items=src.items.filter(a=>['id','title','body','date'].every(k=>typeof a?.[k]==='string')).slice(0,6)
    return {items:items.map(a=>({id:a.id.slice(0,48),title:a.title.slice(0,50),body:a.body.slice(0,400),date:a.date.slice(0,10)}))}
  }catch{return {items:[]}}
}
export function community({dir,origin,clock=Date.now,createIssue=null}){
  const limits=new Map()
  let pending=0
  async function persist(report){
    const folder=resolve(dir,'reports')
    await mkdir(folder,{recursive:true,mode:0o700})
    const files=(await readdir(folder)).filter(f=>/^\d{13}-[a-f0-9-]{36}\.json$/.test(f))
    let count=0
    for(const file of files){
      if(Number(file.slice(0,13))<clock()-lifespan)await unlink(resolve(folder,file)).catch(()=>{})
      else count++
    }
    if(count>=countLimit)throw Error('queue full')
    await writeFile(resolve(folder,report.created+'-'+report.id+'.json'),JSON.stringify(report),{flag:'wx',mode:0o600})
  }
  return async function middleware(req,res,next){
    const url=req.url.split('?')[0]
    if(url==='/feedback/options')return reply(200,{publicIntake:!!createIssue})
    if(!['/feedback','/community-announcements'].includes(url))return next()
    function reply(status,data){
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
      res.end(JSON.stringify(data))
    }
    if(url==='/community-announcements')return req.method==='GET'?reply(200,await announcements(dir)):reply(405,{})
    if(req.method!=='POST')return reply(405,{})
    const expected=origin||((req.socket.encrypted?'https://':'http://')+req.headers.host)
    if(req.headers.origin!==expected||req.headers['sec-fetch-site']==='cross-site')return reply(403,{})
    const now=clock(),ip=req.socket.remoteAddress
    for(const [k,l] of limits)if(l.until<=now)limits.delete(k)
    const rate=limits.get(ip)||{until:now+60000,n:0}
    if(pending>=3||limits.size>=4096||rate.n>=6)return reply(429,{})
    rate.n++;limits.set(ip,rate)
    pending++
    try{
      const report=await reportData(await receive(req))
      await persist(report)
      const issue=report.topic&&createIssue?await createIssue({id:report.id,topic:report.topic}).catch(()=>null):null
      reply(201,{id:report.id,issue})
    }catch(e){reply(e.status===400?400:503,{})}
    finally{pending--}
  }
}
