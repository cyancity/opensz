import {useEffect,useRef} from 'react'

const sheets = new WeakMap()
const field = 'input,textarea,select,[contenteditable]:not([contenteditable=false])'
const mic = '.meet-mic[data-mic="live"],.meet-mic[data-mic="ask"]'

export function inVisibleViewport(doc, x, y) {
  const v = doc.defaultView?.visualViewport
  if (!v) return true
  const left = v.offsetLeft || 0, top = v.offsetTop || 0
  return x >= left && x < left + v.width && y >= top && y < top + v.height
}

// Scroll only this sheet. A virtual keyboard can cover the layout viewport;
// an oversized invitation should keep its accept and decline buttons together.
export function revealPanel(box) {
  const sheet = box?.closest('.meet-sheet')
  if (!sheet?.open) return
  const b = sheet.getBoundingClientRect(), scale = b.height / sheet.offsetHeight
  if (!(scale > 0) || !Number.isFinite(scale)) return
  const view = sheet.ownerDocument?.defaultView?.visualViewport
  const edge = view?.offsetTop || 0
  const start = Math.max(b.top, edge)
  const end = Math.min(b.bottom, view ? edge + view.height : b.bottom)
  const height = end - start
  if (!(height > 0)) return
  const pad = Math.min(10 * scale, height / 10)
  let a = box.getBoundingClientRect()
  if (a.height + 2 * pad > height) {
    const actions = box.querySelector?.('[data-reveal-actions]')
    if (actions) a = actions.getBoundingClientRect()
  }
  const top = a.top - start - pad, bottom = a.bottom - end + pad
  if (top < 0 || bottom > 0) {
    const delta = top < 0 || a.height + 2 * pad > height ? top : bottom
    sheet.scrollTop += delta / scale
  }
}

// A single queue per sheet prevents two activities from tugging the scroll
// position in opposite directions. Resolve one incoming request at a time.
function createQueue(sheet) {
  const doc = sheet.ownerDocument, win = doc.defaultView, viewport = win.visualViewport
  const panels = new Map()
  let frame, waiting = false, current = null
  const call = () => {
    frame = undefined
    if (!waiting || !sheet.open || doc.hidden || !panels.size) return
    if (doc.activeElement?.matches(field) || sheet.querySelector(mic)) return
    const entries = [...panels.values()]
    const incoming = entries.filter(p => p.mode === 'incoming')
    // Short-lived city cards expire in fifteen seconds. If another invitation
    // is already open, don't move a confirmation button under the pointer.
    const chosen = incoming.includes(current) ? current :
      incoming.find(p => p.box.dataset.choice) || incoming[0] || entries.at(-1)
    current = chosen
    waiting = false
    revealPanel(chosen.box)
  }
  function queue() {
    if (!waiting || frame !== undefined) return
    frame = win.requestAnimationFrame(call)
  }
  function refresh() {
    waiting = true
    queue()
  }
  const listeners = [
    [sheet, 'focusout', queue], [sheet, 'pointerup', queue], [sheet, 'pointercancel', queue],
    [sheet, 'keyup', queue], [win, 'keyup', queue], [doc, 'visibilitychange', queue],
    [win, 'resize', refresh], [win, 'orientationchange', refresh],
    [viewport, 'resize', refresh], [viewport, 'scroll', refresh],
  ]
  for (const [node, name, fn] of listeners) node?.addEventListener(name, fn)
  // Permission resolution, blur and a cancelled hold need not emit pointerup.
  const observer = win.MutationObserver && new win.MutationObserver(queue)
  observer?.observe(sheet, { subtree: true, attributes: true, attributeFilter: ['data-mic'] })

  return function add(box, mode) {
    const entry = { box, mode }
    panels.set(box, entry)
    refresh()
    return () => {
      panels.delete(box)
      if (panels.size) {
        if (entry === current) {
          current = null
          if ([...panels.values()].some(p => p.mode === 'incoming')) refresh()
        }
        return
      }
      waiting = false
      if (frame !== undefined) win.cancelAnimationFrame(frame)
      observer?.disconnect()
      for (const [node, name, fn] of listeners) node?.removeEventListener(name, fn)
      sheets.delete(sheet)
    }
  }
}

export function watchReveal(box, mode) {
  const sheet = box?.closest('.meet-sheet')
  if (!sheet || !mode) return
  if (!sheets.has(sheet)) sheets.set(sheet, createQueue(sheet))
  return sheets.get(sheet)(box, mode)
}

export function useReveal(mode, ticket) {
  const ref = useRef(null)
  useEffect(() => watchReveal(ref.current, mode), [mode, ticket])
  return ref
}
