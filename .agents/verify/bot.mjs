import {createServer} from 'vite'
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {mkdirSync,writeFileSync,appendFileSync} from 'node:fs'
import react from '@vitejs/plugin-react'
import {artBoundary} from '../../tools/art-boundary.mjs'
import {qaGraph,prepareStreet} from '../../tools/qa-startup.mjs'

// Use an ephemeral loopback server with no real accounts or feedback services.
const server=await createServer({...qaGraph(),configFile:false,envDir:false,
  define:{__OPENSZ_SERVICES__:'false',__OPENSZ_DIALOGUE__:'false'},
  plugins:[artBoundary(),react()],
  server:{host:'127.0.0.1',port:0,strictPort:true,hmr:false,watch:null},logLevel:'error'})
try {
  await server.listen()
  await prepareStreet(server)
  mkdirSync('inbox',{recursive:true})
  const out='inbox/city-bot.jsonl'
  writeFileSync(out,'')
  const child=spawn(process.execPath,['tools/city-bot.mjs'],{
    env:{...process.env,CITY_PORT:String(server.httpServer.address().port),
      CITY_ROUNDS:process.env.CITY_ROUNDS||'8',CITY_TIMEOUT_MS:process.env.CITY_TIMEOUT_MS||'120000'},
    stdio:['ignore','pipe','inherit']
  })
  const done=new Promise((resolve,reject)=>{
    child.once('error',reject)
    child.once('exit',(status)=>resolve(status??1))
  })
  const stop=()=>child.kill('SIGTERM')
  process.once('SIGINT',stop)
  process.once('SIGTERM',stop)
  let rows=0
  for await(const line of createInterface({input:child.stdout})){
    const row=JSON.parse(line)
    appendFileSync(out,line+'\n')
    console.log(++rows,row.kind,row.spot,row.ok?'pass':row.fault,row.ms+'ms')
  }
  process.exitCode=await done
  if(!rows)throw Error('Player produced no observations')
}finally{
  await server.close()
}
