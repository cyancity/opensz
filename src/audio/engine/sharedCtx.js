// 共享 AudioContext：全应用唯一的 WebAudio 上下文（声浪/展厅试听共用）。
// 自动播放受限时等前台手势重试。同时导出每车一个的 EngineSound 实例缓存。
import { EngineSound } from './EngineSound.js'
import { audioBus } from '../mixer.js'
import { isPaused,onPauseChange } from '../../sz3/screen/pause.js'

let ctx = null
let standby = false
let restore = false
let suspending = false

function listenForUnlock(listen) {
  const method = listen ? 'addEventListener' : 'removeEventListener'
  for (const type of ['pointerdown','keydown']) window[method]?.(type, unlock)
}
function unlock() {
  if (isPaused() || standby || !ctx || ctx.state === 'closed') return
  if (ctx.state === 'running' && !suspending) return listenForUnlock(false)
  listenForUnlock(true)
  ctx.resume().then(checkState, () => {})
}
function checkState() {
  if (ctx.state !== 'running') return
  // 某些浏览器会在手势结束甚至页面已隐藏后才兑现 resume。
  if (isPaused()) {
    restore = !standby
    suspend()
  } else listenForUnlock(false)
}
async function suspend() {
  if (suspending) return
  suspending = true
  try {
    await ctx.suspend()
  } catch { /* The device may already be unavailable. */ }
  finally { suspending = false }
  // 快速切回时，先前的 suspend 有可能比 pageshow 更晚完成。
  if (!isPaused() && !standby && ctx.state === 'suspended') unlock()
}
onPauseChange(stop => {
  if (!ctx || ctx.state === 'closed' || standby) return
  if (stop) {
    restore = ctx.state === 'running' || ctx.state === 'interrupted'
    if (restore) suspend()
  } else if (restore) {
    restore = false
    unlock()
  }
})

// Reserve the output device while the street loading screen is visible.
// A suspended context plays nothing. The first sound still uses a gesture.
export function prepareDesktopAudio() {
  if (ctx || isPaused() || typeof window === 'undefined' || !window.AudioContext ||
      window.matchMedia?.('(pointer:coarse)').matches) return
  try {
    ctx = new window.AudioContext()
    standby = true
    ctx.addEventListener?.('statechange',checkState)
    if (ctx.state === 'running') suspend()
  } catch { /* Unsupported or blocked. Retry on first use. */ }
}

// A returning street may reuse a device already unlocked by the player.
// This accessor never creates, reserves or resumes an audio context.
export function runningAudioCtx() {
  return ctx?.state==='running'&&!standby&&!suspending&&!isPaused()?ctx:null
}

export function getAudioCtx() {
  if (isPaused()) return null
  if (!ctx) {
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)
    if (!AC) return null
    ctx = new AC()
    ctx.addEventListener?.('statechange',checkState)
  }
  if (standby || ctx.state === 'suspended' || ctx.state === 'interrupted') {
    standby = false
    unlock()
  }
  return ctx
}

// 每车一个 EngineSound 实例（key 任意唯一串，通常用车辆 id + 用途）。
// 返回 null 表示环境不支持 WebAudio。调用方在车辆点火时 snd.start()、熄火 snd.stop()。
const cache = new Map()
export function engineSoundFor(key, profileId) {
  if (isPaused()) return null
  if (cache.has(key)) return cache.get(key)
  const c = getAudioCtx()
  if (!c) return null
  const street=key.startsWith('sz-')
  const snd=new EngineSound(c, profileId || 'fit-spoon', {
    positional:!street,destination:audioBus(c,'engine'),ambient:street?audioBus(c,'ambient'):null,
  })
  snd.load().catch(() => {}) // 采样缺失自动退回合成兜底，永不 reject
  cache.set(key, snd)
  return snd
}

// 试驾/轰油门一次性使用：点火即 start；调用方负责 stop。
export function revEngine(key, profileId) {
  const snd = engineSoundFor(key, profileId)
  if (!snd) return null
  if (!snd.started) snd.start()
  return snd
}
