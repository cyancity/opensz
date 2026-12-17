// 在驾驶和街头快捷键前注册捕获。展厅仍可单独使用隐藏界面的模式。
import { drive, emitDrive } from './drive/store.js'

let street, finder
export function bindStreetCamera(open) {
  street = open
  return () => { if (street === open) street = null }
}

// 拍照模式共享状态。focal 单位为相机 fov 度数（范围 15..85，默认 40），
// 名字沿用"焦距"语义：值越小越望远（视角越窄）。pose: 'stand'|'sit'|'ride'|'lean'
export const photo = { active: false, focal: 40, pose: 'stand' }

const photoListeners = new Set()
// 订阅 active/focal/pose 变化，返回退订函数
export function onPhoto(fn) { photoListeners.add(fn); return () => photoListeners.delete(fn) }
export function emitPhoto() {
  // 步行手机取景仍由明信片、同行合影系统识别。车内则冻结车辆与驾驶输入。
  drive.photoActive = photo.active && (!finder || drive.mode === 'drive')
  for (const fn of photoListeners) fn(photo)
  emitDrive()
}

// 拍照模式下除 canvas 外全部隐藏；.photo-keep 元素及其后代保持可见（姿势选择条等 HUD 用）
const css = `body.photo-mode *:not(canvas):not(:has(canvas)):not(.photo-keep):not(.photo-keep *){visibility:hidden!important}
body.photo-mode .photo-keep,body.photo-mode .photo-keep *{visibility:visible!important}
#photo-btn{position:fixed;right:14px;bottom:14px;z-index:99999;width:44px;height:44px;border-radius:50%;border:none;background:rgba(0,0,0,.55);color:#fff;font-size:22px;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.4)}
#photo-btn:hover{background:rgba(0,0,0,.8)}`
const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st)
const btn = document.createElement('button'); btn.id = 'photo-btn'; btn.title = '拍照模式（P）'; btn.textContent = '📷'
const toggle = (on = !document.body.classList.contains('photo-mode')) => {
  document.body.classList.toggle('photo-mode', on)
  const active = document.body.classList.contains('photo-mode')
  if (active !== photo.active) { photo.active = active; emitPhoto() }
}
const modal = () => document.querySelector('dialog[open],.szscript-overlay,[role="dialog"][aria-modal="true"]')
btn.onclick = (e) => {
  e.stopPropagation()
  if (!modal()) street ? street(false) : toggle(true)
}
document.body.appendChild(btn)

export function bindViewfinder(session) {
  finder = session
  const release = () => {
    session.keys.clear()
    session.release()
    window.dispatchEvent(new Event('sz-controls-release'))
  }
  release()
  toggle(true)
  window.addEventListener('blur', release)
  window.addEventListener('pagehide', release)
  window.addEventListener('sz-gesture-wheel', release)
  document.addEventListener('visibilitychange', release)
  return () => {
    window.removeEventListener('blur', release)
    window.removeEventListener('pagehide', release)
    window.removeEventListener('sz-gesture-wheel', release)
    document.removeEventListener('visibilitychange', release)
    finder = null
    release()
    toggle(false)
  }
}

function routeKey(e) {
  const code = e.code || (e.key === 'Escape' ? 'Escape' : 'Key' + e.key?.toUpperCase())
  const down = e.type === 'keydown'
  if (!down) finder?.keys.delete(code)
  const t = e.target
  if (e.isComposing || e.keyCode === 229 || e.ctrlKey || e.metaKey || e.altKey ||
      t?.isContentEditable || ['INPUT','TEXTAREA','SELECT'].includes(t?.tagName) ||
      t?.closest?.('[role="textbox"],[role="dialog"],.szd-chat,dialog:not(.hand-phone)')) return
  if (finder) {
    if (code === 'Tab' || code === 'Enter' && !e.repeat) return
    e.stopImmediatePropagation()
    e.preventDefault()
    if (!down || e.repeat || finder.keys.has(code) || document.hidden) return
    finder.keys.add(code)
    if (code === 'Space') finder.snap()
    if (code === 'KeyB' || code === 'KeyP' || code === 'Escape') finder.close()
    if (code === 'KeyG') finder.toggleHud()
    if (code === 'KeyY') window.dispatchEvent(new Event('sz-gestures'))
    return
  }
  if (!down || e.repeat) return
  if (street && !photo.active && (code === 'KeyB' || code === 'KeyP')) {
    if (!modal() && street(code === 'KeyP')) {
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    return
  }
  if (code !== 'KeyP' && code !== 'Escape') return
  // A report can mount behind the photo while the HUD is hidden.
  if (photo.active) toggle(false)
  else if (code !== 'Escape' && !modal()) toggle(true)
}
addEventListener('keydown', routeKey, true)
addEventListener('keyup', routeKey, true)
addEventListener('dblclick', e => {
  if (finder) {
    if (e.target?.classList?.contains('phone-frame')) finder.close()
  } else if (photo.active) toggle(false)
})

