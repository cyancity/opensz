// Receiving a message (or focusing the page) isn't evidence it reached
// the screen. Local display bookkeeping only; no receipts go on the wire.
const selector = '.meet-line[data-unread]'
const dwell = 350

function intersection(a, b) {
  const left = Math.max(a.left, b.left), right = Math.min(a.right, b.right)
  const top = Math.max(a.top, b.top), bottom = Math.min(a.bottom, b.bottom)
  return { left, top, right, bottom, width: right - left, height: bottom - top }
}

export function visibleMessages(log) {
  const doc = log?.ownerDocument, sheet = log?.closest('.meet-sheet')
  if (!doc || doc.hidden || !doc.hasFocus() || !log.isConnected || !sheet?.open) return []
  // Editing a reply isn't reading the latest message. Recheck on focusout.
  if (doc.activeElement?.matches('input,textarea,select,[contenteditable]:not([contenteditable=false])')) return []
  const win = doc.defaultView, viewport = win.visualViewport
  const left = viewport?.offsetLeft ?? 0, top = viewport?.offsetTop ?? 0
  const screen = {
    left, top, right: left + (viewport?.width ?? win.innerWidth),
    bottom: top + (viewport?.height ?? win.innerHeight),
  }
  const container = log.getBoundingClientRect()
  const clip = intersection(intersection(screen, sheet.getBoundingClientRect()), container)
  if (clip.width <= 0 || clip.height <= 0) return []

  const ids = []
  for (const row of log.querySelectorAll(selector)) {
    const id = Number(row.dataset.unread), r = row.getBoundingClientRect()
    if (!Number.isSafeInteger(id) || id < 1 || !(r.width > 0 && r.height > 0)) continue
    const v = intersection(clip, r)
    // Require a readable bubble, not a sliver. For messages taller than the
    // entire transcript, show the beginning before counting the first screen.
    if (v.width < r.width * .9 || v.height < Math.min(r.height, container.height) * .9) continue
    if (r.height > container.height && r.top < clip.top - 1) continue
    const hit = doc.elementFromPoint((v.left + v.right) / 2, (v.top + v.bottom) / 2)
    if (hit && row.contains(hit)) ids.push(id)
  }
  return ids
}

// Install only while unread bubbles exist. Re-check after clipping, scroll,
// keyboard and orientation changes; cancel all delayed work on unmount.
export function observeMessages(log, seen) {
  const sheet = log?.closest('.meet-sheet'), doc = log?.ownerDocument
  if (!doc || !sheet) return
  const win = doc.defaultView, viewport = win.visualViewport
  const sources = [
    [sheet, 'scroll'], [log, 'scroll'], [win, 'resize'], [win, 'orientationchange'],
    [viewport, 'resize'], [viewport, 'scroll'], [win, 'focus'], [win, 'blur'],
    [doc, 'visibilitychange'], [sheet, 'focusin'], [sheet, 'focusout'],
  ]
  let frame, timer, ended = false
  function cancel() {
    win.clearTimeout(timer)
    win.cancelAnimationFrame(frame)
  }
  function update() {
    cancel()
    if (ended || doc.hidden || !doc.hasFocus()) return
    frame = win.requestAnimationFrame(() => {
      if (ended) return
      const first = visibleMessages(log)
      if (!first.length) return
      timer = win.setTimeout(() => {
        if (ended) return
        const still = visibleMessages(log).filter(id => first.includes(id))
        if (still.length) seen(still)
      }, dwell)
    })
  }
  const observer = win.IntersectionObserver &&
    new win.IntersectionObserver(update, { threshold: [0, .25, .5, .75, .9, 1] })
  if (observer) for (const row of log.querySelectorAll(selector)) observer.observe(row)
  for (const [target, name] of sources) target?.addEventListener(name, update, { passive: true })
  update()
  return () => {
    ended = true
    cancel()
    observer?.disconnect()
    for (const [target, name] of sources) target?.removeEventListener(name, update)
  }
}
