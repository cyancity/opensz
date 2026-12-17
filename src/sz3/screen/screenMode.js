const standaloneQuery = '(display-mode: standalone)'

function standaloneMedia(win) {
  try { return win.matchMedia?.(standaloneQuery) } catch { return null }
}

export function screenMode(win, media = standaloneMedia(win)) {
  const doc = win.document
  const nav = win.navigator
  const root = doc.documentElement
  const phone = /iPhone|iPod/i.test(nav.userAgent)
  const ios = phone || /iPad/i.test(nav.userAgent) ||
    (/Mac/i.test(nav.platform) && nav.maxTouchPoints > 1)
  const standalone = !!(media?.matches || nav.standalone)
  const element = doc.fullscreenElement || doc.webkitFullscreenElement
  let request
  if (doc.fullscreenEnabled && typeof root.requestFullscreen === 'function') {
    request = () => root.requestFullscreen({ navigationUI: 'hide' })
  } else if (doc.webkitFullscreenEnabled && typeof root.webkitRequestFullscreen === 'function') {
    request = () => root.webkitRequestFullscreen()
  }
  // On iPhone the home screen is the supported route, even in a WebView
  // exposing fullscreen methods that cannot present the document element.
  if (phone) request = undefined
  const active = !!element
  const guide = !standalone && !active && !request && ios
  return { active, guide, ios, request, standalone, visible: active || !!request || guide }
}

function currentDirection(win) {
  const type = win.screen?.orientation?.type?.split('-')[0]
  if (type === 'portrait' || type === 'landscape') return type
  return win.innerWidth > win.innerHeight ? 'landscape' : 'portrait'
}

export function connectScreen(win, render, message) {
  const doc = win.document
  const media = standaloneMedia(win)
  const orientation = win.screen?.orientation
  let alive = true, busy = false, entering = false, lock
  let previous

  function lockDirection() {
    if (!orientation?.lock) return
    try {
      const pending = Promise.resolve(orientation.lock(currentDirection(win)))
      lock = pending
      pending.catch(() => {
        if (lock === pending) lock = null
      })
    } catch { /* Locking is optional. */ }
  }

  function release() {
    if (!lock) return
    lock = null
    try { orientation.unlock?.() } catch { /* The OS may already have released it. */ }
  }

  function sync() {
    if (!alive) return
    const mode = screenMode(win, media)
    if (!mode.active) release()
    if (mode.active && entering) {
      entering = false
      if ((doc.fullscreenElement || doc.webkitFullscreenElement) === doc.documentElement) {
        lockDirection()
        message(mode.ios ? 'rotate' : '')
      }
    }
    if (mode.guide !== previous?.guide) message(mode.guide ? 'install' : '')
    previous = mode
    render(mode)
  }

  function failed() {
    if (!alive) return
    busy = entering = false
    sync()
    message('denied')
  }

  function toggle() {
    if (!alive || busy) return
    const mode = screenMode(win, media)
    if (mode.guide) return message('install')
    if (!mode.visible) {
      if (!mode.standalone) message('unsupported')
      return
    }
    if (win.navigator.userActivation?.isActive === false) return message('gesture')
    // Preserve transient activation. Never queue the request in React or a timer.
    busy = true
    entering = !mode.active
    message('')
    try {
      const result = mode.active
        ? (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc)
        : mode.request()
      // Legacy WebKit returns void. Its change/error events signal completion.
      if (result?.then) {
        result.then(() => {
          busy = false
          sync()
        }, failed)
      } else {
        busy = false
        sync()
      }
    } catch { failed() }
  }

  const error = () => { if (entering || busy) failed() }
  const events = [
    [win, 'sz-fullscreen', toggle], [win, 'pageshow', sync],
    [doc, 'fullscreenchange', sync], [doc, 'webkitfullscreenchange', sync],
    [doc, 'fullscreenerror', error], [doc, 'webkitfullscreenerror', error],
  ]
  for (const [target, name, handler] of events) target.addEventListener(name, handler)
  if (media?.addEventListener) media.addEventListener('change', sync)
  else media?.addListener?.(sync)
  sync()
  return () => {
    alive = false
    for (const [target, name, handler] of events) target.removeEventListener(name, handler)
    if (media?.removeEventListener) media.removeEventListener('change', sync)
    else media?.removeListener?.(sync)
    release()
  }
}
