import { fork } from 'node:child_process'
import {
  accessSync, appendFileSync, constants, existsSync, mkdirSync, readFileSync,
  renameSync, statSync, writeFileSync,
} from 'node:fs'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../',import.meta.url))
const here = fileURLToPath(import.meta.url)
const site = resolve(root,'site')
const port = 5173
const pulse = '/tmp/city-bot-pulse'
const watchdogMs = 180_000
const json = path => JSON.parse(readFileSync(resolve(root,path),'utf8'))

export function checkLock(pkg,lock) {
  const packages = lock?.packages
  const version = packages?.['node_modules/playwright']?.version
  if (pkg?.name !== 'opensz' || packages?.['']?.name !== pkg.name)
    throw Error('Build from the sanitized opensz export only')
  if (!/^\d+\.\d+\.\d+$/.test(version) || !pkg.devDependencies?.playwright ||
      packages[''].devDependencies?.playwright !== pkg.devDependencies.playwright ||
      packages['node_modules/playwright-core']?.version !== version ||
      packages['node_modules/playwright'].dependencies?.['playwright-core'] !== version)
    throw Error('Refresh public package.json and package-lock.json together, including Playwright')
  return version
}

function checkImage(version) {
  if (process.getuid?.() === 0) throw Error('City QA must run as a non-root user')
  for (const dep of ['playwright','playwright-core']) {
    if (json('node_modules/' + dep + '/package.json').version !== version)
      throw Error('Installed Playwright does not match the public lock')
  }
  const shell = json('node_modules/playwright-core/browsers.json').browsers.find(b => b.name === 'chromium-headless-shell')
  const browser = resolve('/opt/playwright','chromium_headless_shell-' + shell.revision,
    'chrome-headless-shell-linux' + (process.arch === 'arm64' ? '-arm64' : '64'),'chrome-headless-shell')
  accessSync(browser,constants.X_OK)
  for (const path of ['tools/city-bot.mjs','site/index.html','site/src/sz3/cityQa.js',
    'site/src/main.jsx','site/src/cars/publicModels.js','site/public/chunks/manifest.json']) {
    accessSync(resolve(root,path),constants.R_OK)
  }
  for (const dir of ['inbox/logs','inbox/city-bot-shots']) accessSync(resolve(root,dir),constants.W_OK)
  const source = readFileSync(resolve(site,'src/sz3/SzScene.jsx'),'utf8')
  if (/\bimport\s.*\bMpSz\b|<MpSz\b/.test(source)) throw Error('Private multiplayer import in public export')
}

export function progressClock(now) {
  let last = now, round = 0, failures = 0
  return {
    accept(row,time) {
      if (!row || row.round !== round + 1 || !Number.isSafeInteger(row.seed) ||
          typeof row.ok !== 'boolean' || !Number.isFinite(row.ms)) return false
      last = time
      round = row.round
      // A reproducible gameplay bug is useful work. Relaunch the stack only
      // after repeated failure to reach the input stage or a complete stall.
      failures = row.ok || row.stage === 'input' ? 0 : failures + 1
      return true
    },
    problem(time) {
      if (failures >= 6) return 'startup-failures'
      if (time - last >= watchdogMs) return 'no-progress'
    }
  }
}

export function appendLog(path,line,limit = 4 * 1024 * 1024) {
  if (existsSync(path) && statSync(path).size + Buffer.byteLength(line) > limit) {
    for (let i=3;i>0;i--) {
      const from = i === 1 ? path : path + '.' + (i-1)
      if (existsSync(from)) renameSync(from,path + '.' + i)
    }
  }
  appendFileSync(path,line,{mode:0o600})
}

async function serve() {
  // Use the shipped front end with the dev-only QA hooks. Do not load a
  // workspace config, .env, HMR, telemetry endpoint or local service middleware.
  const {createServer} = await import('vite')
  const {default:react} = await import('@vitejs/plugin-react')
  const cacheDir = '/tmp/city-vite'
  const server = await createServer({
    root:site,configFile:false,envFile:false,mode:'development',cacheDir,
    plugins:[react()],logLevel:'error',clearScreen:false,
    server:{
      host:'127.0.0.1',port,strictPort:true,open:false,watch:null,hmr:false,ws:false,cors:false,
      fs:{strict:true,allow:[site,resolve(root,'node_modules'),cacheDir]},
    },
  })
  await server.listen()
  const address = server.httpServer.address()
  if (address?.address !== '127.0.0.1' || address.port !== port) throw Error('Unexpected Vite listener')
  process.send('ready')
  process.once('SIGTERM',async () => {await server.close(); process.exit(0)})
}

function supervise(version) {
  process.umask(0o077)
  mkdirSync('/tmp/home',{recursive:true})
  const logFile = resolve(root,'inbox/logs/rounds.jsonl')
  const clock = progressClock(performance.now())
  const children = new Set()
  let stopping = false
  function log(data) {
    const line = JSON.stringify({at:new Date().toISOString(),...data}) + '\n'
    appendLog(logFile,line)
    process.stdout.write(line)
  }
  const interval = setInterval(() => {
    const failure = clock.problem(performance.now())
    if (failure) stop(failure,1)
  },5000)
  function stop(reason,code) {
    if (stopping) return
    stopping = true
    clearInterval(interval)
    process.exitCode = code
    for (const child of children) child.kill('SIGTERM')
    setTimeout(() => {
      for (const child of children) child.kill('SIGKILL')
      process.exit(code)
    },16000).unref()
    log({event:'stop',reason})
  }
  process.once('SIGTERM',() => stop('signal',0))
  process.once('SIGINT',() => stop('signal',0))
  // The child environment is an allowlist. No host tokens, proxy, custom
  // channel, profile or URL may be inherited by the browser or development app.
  const env = {
    PATH:process.env.PATH,HOME:'/tmp/home',LANG:'C.UTF-8',NODE_ENV:'development',
    VITE_PUBLIC_GAME:'1',PLAYWRIGHT_BROWSERS_PATH:'/opt/playwright',
    RAYON_NUM_THREADS:'2',TOKIO_WORKER_THREADS:'2',
  }
  function child(role,file,args,vars) {
    const proc = fork(file,args,{cwd:root,env:vars,execArgv:[],silent:true})
    children.add(proc)
    proc.once('error',() => stop(role + '-error',1))
    proc.once('exit',() => {
      children.delete(proc)
      stop(role + '-exit',1)
    })
    proc.stderr.pipe(process.stderr,{end:false})
    return proc
  }
  log({event:'start',playwright:version})
  const vite = child('vite',here,['--serve'],env)
  vite.stdout.resume()
  vite.once('message',message => {
    if (stopping || message !== 'ready') return
    log({event:'vite-ready'})
    const botEnv = {...env,CITY_PORT:String(port),CITY_ROUNDS:'0',CITY_TIMEOUT_MS:'60000'}
    for (const name of ['CITY_SEED','CITY_PAUSE_MS','CITY_CPU','CITY_ROTATE']) {
      if (process.env[name]) botEnv[name] = process.env[name]
    }
    const bot = child('bot',resolve(root,'tools/city-bot.mjs'),[],botEnv)
    const output = createInterface({input:bot.stdout,crlfDelay:Infinity})
    output.on('line',line => {
      if (stopping || line.length > 32768) return
      let row
      try {row = JSON.parse(line)} catch {return}
      if (!clock.accept(row,performance.now())) return
      log(row)
      writeFileSync(pulse,String(Date.now()),{mode:0o600})
    })
  })
}

if (import.meta.main) {
  const mode = process.argv[2]
  if (mode === '--health') {
    const at = existsSync(pulse) ? Number(readFileSync(pulse,'utf8')) : NaN
    const age = Date.now() - at
    process.exitCode = age >= 0 && age < watchdogMs ? 0 : 1
  } else {
    const version = checkLock(json('package.json'),json('package-lock.json'))
    if (mode === '--check-lock') console.log('Locked Playwright ' + version)
    else {
      checkImage(version)
      if (mode === '--serve' && process.send) await serve()
      else if (!mode) supervise(version)
      else if (mode !== '--check-image') throw Error('Unknown city bot mode')
    }
  }
}
