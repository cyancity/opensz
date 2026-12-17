import {dialogueBody,safeReply} from './topics.js'

// This capability is intentionally independent of both BYOK and community
// sharing. Only an explicit choice in a street conversation can call it.
export const available=typeof __OPENSZ_DIALOGUE__!=='undefined'&&__OPENSZ_DIALOGUE__===true
export const subjects=Object.freeze([
  ['food','附近美食'],['hobbies','兴趣爱好'],['cityLife','深圳生活'],
  ['expo','会展中心'],['wongtee','皇庭广场'],['shennan','深南大道'],
])
export function supports(role){
  return Boolean(dialogueBody(role,'food',true))
}

async function readAnswer(response){
  if(response.status!==200||!/^application\/json\b/i.test(response.headers.get('content-type')||'')||
    Number(response.headers.get('content-length'))>1024||!response.body){
    await response.body?.cancel()
    return ''
  }
  const stream=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true})
  let n=0,raw=''
  try{
    while(n<=1024){
      const chunk=await stream.read()
      if(chunk.done){
        const json=JSON.parse(raw+decoder.decode())
        if(json?.status!=='ok'||Object.keys(json).length!==2)return ''
        return safeReply(json.reply)
      }
      n+=chunk.value.byteLength
      if(n<=1024)raw+=decoder.decode(chunk.value,{stream:true})
    }
    return ''
  }finally{
    await stream.cancel().catch(()=>{})
  }
}

export function askOnce({role,intent,consent,signal},request=globalThis.fetch,timeout=4000){
  const body=dialogueBody(role,intent,consent)
  if(!body||!subjects.some(([id])=>id===intent)||signal?.aborted)return Promise.resolve('')
  const guard=new AbortController()
  let stop
  const cancel=new Promise(resolve=>{stop=()=>{guard.abort();resolve('')}})
  signal?.addEventListener('abort',stop,{once:true})
  const timer=setTimeout(stop,timeout)
  const send=async()=>readAnswer(await request('/api/npc/chat',{
    method:'POST',mode:'same-origin',cache:'no-store',credentials:'omit',redirect:'error',
    referrerPolicy:'origin',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(body),signal:guard.signal,
  }))
  return Promise.race([cancel,send()]).catch(()=>'').finally(()=>{
    clearTimeout(timer)
    signal?.removeEventListener('abort',stop)
  })
}
