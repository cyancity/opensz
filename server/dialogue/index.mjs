import {createHmac,randomBytes} from 'node:crypto'
import {dialogueBody,publicTopics,safeReply} from './protocol.mjs'

const path='/api/npc/chat'
const limit=512
const unavailable={status:'unavailable'}
const utf8=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true})
function sameSite(req,origin){
  const h=req.headers
  if(!h.host||!h.origin||'authorization'in h||'cookie'in h||
     h['sec-fetch-site']&&h['sec-fetch-site']!=='same-origin')return false
  const fields=req.headersDistinct
  if(fields&&['host','origin','content-type','sec-fetch-site'].some(k=>fields[k]?.length>1))return false
  try{
    const site=new URL(h.origin)
    const loopback=['127.0.0.1','localhost','[::1]'].includes(site.hostname)
    if(h.origin!==site.origin||site.host!==h.host)return false
    if(origin!=null)return origin===site.origin&&(site.protocol==='https:'||loopback&&site.protocol==='http:')
    return loopback&&['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)&&
      site.protocol===(req.socket.encrypted?'https:':'http:')
  }catch{return false}
}

function parse(bytes){
  try{
    const raw=utf8.decode(bytes)
    // None of the allowed keys or values contains a colon. Counting separators
    // also rejects duplicate keys, including escaped spellings, before projection.
    if(raw.split(':').length!==4)return null
    const data=JSON.parse(raw)
    if(!data||Object.keys(data).length!==3||
      !['consent','role','intent'].every(k=>Object.hasOwn(data,k)))return null
    return dialogueBody(data.role,data.intent,data.consent)
  }catch{return null}
}

function read(req,signal){
  return new Promise(resolve=>{
    const chunks=[]
    let bytes=0
    const abort=()=>finish(408)
    function finish(status){
      signal.removeEventListener('abort',abort)
      req.off('data',part)
      req.off('end',end)
      req.off('error',abort)
      resolve(status===200?parse(Buffer.concat(chunks)):status)
    }
    function part(chunk){
      if((bytes+=chunk.length)>limit)return finish(413)
      chunks.push(chunk)
    }
    function end(){finish(200)}
    signal.addEventListener('abort',abort,{once:true})
    req.on('error',abort)
    req.on('end',end)
    req.on('data',part)
  })
}

// Ephemeral, process-local budgets. Never trust request-supplied forwarding
// headers. A reverse proxy can impose its own tighter per-client budget.
function limiter(clock){
  const salt=randomBytes(32),clients=new Map()
  let resets=0,total=0
  return address=>{
    const now=clock()
    if(now>=resets){resets=now+60000;total=0;clients.clear()}
    if(total>=120)return false
    const key=createHmac('sha256',salt).update(address||'').digest('base64url')
    const count=clients.get(key)??0
    if(count>=6)return false
    clients.set(key,count+1)
    total++
    return true
  }
}

// Inject a trusted server function. No outbound requests or provider
// configuration by default. Keep one instance per server, not per request.
export function createDialogue({origin,generate,clock=Date.now,timeoutMs=3500}={}){
  const budget=limiter(clock),cache=new Map()
  let pending=0,running=0
  const wait=Number.isInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=10000?timeoutMs:3500
  async function respond({role,intent},signal){
    const key=publicTopics.includes(intent)?role+'/'+intent:null
    const hit=key&&cache.get(key)
    if(hit&&hit.until>clock())return hit.reply
    if(running>=4||signal.aborted)return ''
    running++
    // Count even an uncooperative provider until it finishes. Do not cache
    // results from closed connections or timed-out requests.
    let reply
    try{reply=safeReply(await generate({role,intent,signal}))}
    catch{return ''}
    finally{running--}
    if(!reply||signal.aborted)return ''
    if(key){
      cache.delete(key)
      if(cache.size>=128)cache.delete(cache.keys().next().value)
      cache.set(key,{reply,until:clock()+300000})
    }
    return reply
  }
  return async function handle(req,res,next=()=>false){
    if(req.url?.split('?')[0]!==path)return next()
    function send(status,reply){
      if(res.destroyed||res.writableEnded)return true
      const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',
        'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'}
      if(!req.complete)headers.Connection='close'
      if(status===405)headers.Allow='POST'
      res.writeHead(status,headers)
      res.end(JSON.stringify(reply?{status:'ok',reply}:unavailable))
      return true
    }
    if(req.url!==path)return send(400)
    if(req.method!=='POST')return send(405)
    if(!sameSite(req,origin))return send(403)
    if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type']||'')||
       req.headers['content-encoding'])return send(415)
    if(Number(req.headers['content-length'])>limit)return send(413)
    if(typeof generate!=='function')return send(503)
    if(pending>=4||!budget(req.socket.remoteAddress))return send(429)
    pending++
    const controller=new AbortController()
    const {signal}=controller
    const stop=()=>controller.abort()
    const timer=setTimeout(stop,wait)
    res.once('close',stop)
    try{
      const data=await read(req,signal)
      if(typeof data==='number')return send(data)
      if(!data)return send(400)
      if(signal.aborted)return send(408)
      const cancelled=new Promise(resolve=>signal.addEventListener('abort',()=>resolve(''),{once:true}))
      const reply=await Promise.race([respond(data,signal),cancelled])
      return reply&&!signal.aborted?send(200,reply):send(503)
    }catch{return send(503)}
    finally{
      clearTimeout(timer)
      res.off('close',stop)
      pending--
    }
  }
}

export const handle=createDialogue()
