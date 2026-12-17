import {controlLayout, motorMode} from '../bicycle.js'
import {layoutKey, validProfile, validScale} from './profile.js'
import {fixedRegions} from './regions.js'

const gap = 12
const eps = 1e-6
const x = r => r.left + r.width / 2
const y = r => r.bottom + r.height / 2
const fits = (r, w, h) => r.left >= -eps && r.bottom >= -eps &&
  r.left + r.width <= w + eps && r.bottom + r.height <= h + eps
const clearance = (a, b) => Math.max(a.left - b.left - b.width, b.left - a.left - a.width,
  a.bottom - b.bottom - b.height, b.bottom - a.bottom - a.height)

// For a separate editor canvas only. The live .sz-touch box is already inset.
export function safeBox(width, height, {left = 0, right = 0, top = 0, bottom = 0} = {}) {
  if (![width, height, left, right, top, bottom].every(n => Number.isFinite(n) && n >= 0))
    throw new RangeError('Invalid viewport')
  return {left, top, width: Math.max(0, width - left - right), height: Math.max(0, height - top - bottom)}
}

function anchorAt({width, height, settings}, cx, cy) {
  const u = settings.mirror ? width - cx : cx
  return {
    corner: (cy <= height / 2 ? 'b' : 't') + (u <= width / 2 ? 'l' : 'r'),
    dx: Math.min(u, width - u),
    dy: Math.min(cy, height - cy)
  }
}

function place(view, base, {anchor, scale}) {
  let cx = x(base), cy = y(base)
  if (anchor) {
    const right = anchor.corner[1] === 'r'
    cx = right !== (view.settings.mirror === true) ? view.width - anchor.dx : anchor.dx
    cy = anchor.corner[0] === 'b' ? anchor.dy : view.height - anchor.dy
  }
  const size = Math.max(44, Math.round(base.width * scale))
  return {left: cx - size / 2, bottom: cy - size / 2, width: size, height: size}
}

// Direction keys and tilt calibration are mounted instead of the stick.
// Keep reserving the entire field so a sensor fallback is safe as well.
function steeringFits({settings, kind}, {zone, pad, turns, assist}) {
  if (assist) return true
  if (!fits(pad, zone.width, zone.height) || Math.min(pad.width, pad.height) < 44) return false
  if (!motorMode(kind)) return true
  if (settings.steer === 'buttons') {
    const {left, right} = turns
    return right.left - left.left - left.width >= gap - eps &&
      [left, right].every(r => r.width >= 44 &&
        fits({...r, left: r.left - zone.left}, zone.width, zone.height))
  }
  if (settings.steer === 'tilt')
    return fits({left: x(pad) - 28, bottom: pad.bottom, width: 56, height: 56}, zone.width, zone.height)
  return true
}

function ceiling({height, kind}, {portrait}) {
  return height - (portrait && !motorMode(kind) ? Math.min(184, height * .36) : Math.min(96, height * .26))
}

function compactLayout(view) {
  const {width, height, settings, kind} = view
  const layout = controlLayout(width, height, {...settings, buttonSize: .6, stickSize: .6}, kind)
  // At minimum key size the last contextual row may still reach the header.
  // Spend the bottom margin before giving up, then recheck the whole field.
  const keys = Object.values(layout.buttons)
  const top = ceiling(view, layout)
  const shift = Math.max(...keys.map(r => r.bottom + r.height)) - top
  if (shift > Math.min(...keys.map(r=>r.bottom)) && kind==='walk' && layout.portrait) {
    // On short 320px phones there is space beside the last action but not
    // above it. Keep the original stick and all three contextual actions.
    for (const slot of ['car','near2','near3']) {
      const r=layout.buttons[slot]
      r.left+=(settings.mirror?1:-1)*(r.width+gap)
      r.bottom=Math.floor(top-r.height)
    }
  } else if (shift > 0) for (const r of keys) r.bottom -= shift
  return layout
}

function conflict(view, layout, overrides, fixed) {
  const {width: w, height: h, kind, settings} = view
  const {buttons, zone, assist, portrait, handX, handBottom, compact} = layout
  const limit = ceiling(view, layout)
  const half = portrait ? 90 : compact ? 76 : 106
  const hand = {left: handX - half, bottom: handBottom, width: half * 2, height: 54}
  if (!fits(zone, w, h) || !steeringFits(view, layout)) return 'steering'
  const keys = Object.keys(buttons)
  for (const [i, slot] of keys.entries()) {
    const a = buttons[slot]
    if (a.width < 44 || !fits(a, w, limit)) return 'bounds'
    if (assist) {
      // The two half-screen turn targets are intentional backgrounds.
      // touch.css reserves the outer 95px for actions and a 12px icon gap.
      if (w < 294 || (settings.mirror ? a.left + a.width : w - a.left) > 95 + eps) return 'turns'
    } else if (clearance(a, zone) < gap - eps) return 'zone'
    if (kind === 'walk' && clearance(a, hand) < -eps) return 'hand'
    if (overrides?.[slot]) {
      for (const area of fixed) if (clearance(a, area) < 3 - eps) return area.id
    }
    for (let j = 0; j < i; j++) {
      const b = buttons[keys[j]]
      if (Math.hypot(x(a) - x(b), y(a) - y(b)) < (a.width + b.width) / 2 + gap - eps)
        return 'buttons'
    }
  }
  return null
}

// One evaluation per layout change. No subscriptions, storage or active input.
export function resolveLayout(view, profile) {
  const {width: w, height: h, settings, kind, device} = view
  layoutKey(device)
  const tall = h >= w
  const mode = !motorMode(kind) ? kind : tall && settings.portrait === 'assist' ? 'assist' : 'drive'
  const page = (tall ? 'tall.' : 'wide.') + mode
  const unavailable = {page, layout: null, status: 'unavailable', reason: 'viewport'}
  // Never feed an unbounded scale into the production layout's sizing loop.
  if (![w, h].every(n => Number.isFinite(n) && n >= 256 && n <= 32768) ||
      !validScale(settings.buttonSize) || !validScale(settings.stickSize)) return unavailable
  const stock = controlLayout(w, h, settings, kind)
  let base = stock
  let status = 'default'
  if (conflict(view, base)) {
    base = compactLayout(view)
    if (conflict(view, base)) return unavailable
    status = 'compact'
  }
  if (!validProfile(device, profile)) return {page, layout: base, status, reason: 'profile'}
  const overrides = profile.pages[page]
  if (!overrides || !Object.keys(overrides).length) return {page, layout: base, status}
  const buttons = {...base.buttons}
  for (const [slot, edit] of Object.entries(overrides)) {
    if (!Object.hasOwn(buttons, slot)) return {page, layout: base, status: 'fallback', reason: 'slot'}
    buttons[slot] = place(view, buttons[slot], edit)
  }
  const layout = {...base, buttons}
  const reason = conflict(view, layout, overrides, fixedRegions(view, stock))
  return reason ? {page, layout: base, status: 'fallback', reason} : {page, layout, status: 'custom'}
}

// An untouched profile must get precisely the previous controls at all sizes.
// Failing to fit a saved page never removes input or rewrites its anchors.
export function liveLayout(width,height,settings,kind,profile){
  if(Object.keys(profile.pages).length){
    const view={width,height,settings,kind,device:profile.device}
    const result=resolveLayout(view,profile)
    if(result.status==='custom'||result.status==='fallback')return result.layout
  }
  return controlLayout(width,height,settings,kind)
}

// Absolute centre in the safe box, measured from left/bottom. Omit x AND y
// to resize in place. A null change restores one slot, never removes a key.
export function editLayout(view, profile, slot, change) {
  const current = resolveLayout(view, profile)
  const {page, layout} = current
  const reject = reason => ({...current, ok: false, profile, reason})
  if (!layout || current.reason === 'profile') return reject(current.reason)
  if (typeof slot !== 'string' || !Object.hasOwn(layout.buttons, slot)) return reject('slot')
  const edits = {...profile.pages[page]}
  if (change === null) {
    delete edits[slot]
  } else {
    if (!change || typeof change !== 'object' || Array.isArray(change) ||
        !Object.keys(change).length || Object.keys(change).some(k => !['x', 'y', 'scale'].includes(k)))
      return reject('change')
    const next = {...(edits[slot] || {scale: 1})}
    if (Object.hasOwn(change, 'scale')) {
      if (!validScale(change.scale)) return reject('scale')
      next.scale = change.scale
    }
    if (Object.hasOwn(change, 'x') || Object.hasOwn(change, 'y')) {
      if (![change.x, change.y].every(Number.isFinite) || change.x < 0 || change.x > view.width ||
          change.y < 0 || change.y > view.height) return reject('bounds')
      next.anchor = anchorAt(view, change.x, change.y)
    }
    edits[slot] = next
  }
  const candidate = {...profile, pages: {...profile.pages, [page]: edits}}
  const result = resolveLayout(view, candidate)
  if (result.reason) return reject(result.reason)
  return {...result, ok: true, profile: candidate}
}
