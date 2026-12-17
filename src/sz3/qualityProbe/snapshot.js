import { quality } from '../../perf/settings.js'
import { gesturePose } from '../avatar/gestures.js'
import { view } from '../guide/camera.js'
import { isRestricted, strictHours } from '../order/law.js'
import { screenMode } from '../screen/screenMode.js'
import { steering, touch, wantsTouch } from '../touch/input.js'
import { getTouchSettings } from '../touch/preferences.js'

function visible(el) {
  if (!el || el.closest('[hidden]')) return false
  if (el.checkVisibility) return el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
  const style = el.ownerDocument.defaultView.getComputedStyle(el)
  return !!el.getClientRects().length && style.visibility === 'visible' && Number(style.opacity) > 0
}

function guideStatus(doc) {
  const tip = doc.querySelector('.sz-guide-tip')
  const marker = doc.querySelector('.sz-guide-marker[data-kind="car"]')
  const car = visible(marker)
  return {
    tip: visible(tip) ? tip.dataset.id : null,
    car, edge: car && marker.hasAttribute('data-edge'),
  }
}

function screenStatus(win) {
  const { active, guide, ios, standalone, visible } = screenMode(win)
  const viewport = win.visualViewport ?? win
  return {
    width: viewport.width ?? win.innerWidth, height: viewport.height ?? win.innerHeight,
    active, guide, ios, standalone, visible,
  }
}

function controls() {
  const { stick, mirror, buttonSize, stickSize, opacity, portrait, steer } = getTouchSettings()
  return {
    enabled: wantsTouch(), x: touch.x, y: touch.y, run: touch.run,
    steering: steering.active, axis: steering.axis, assist: steering.assist,
    stick, mirror, buttonSize, stickSize, opacity, portrait, steer,
  }
}

export function lawStatus(state, lastContactAt) {
  const { day, minute, money, law } = state
  const last = law?.history?.[0]
  return {
    day, minute, money, count: law?.count, lockedUntil: law?.lockedUntil,
    kind: last?.kind ?? null, at: last?.at ?? 0, lastContactAt,
    strict: strictHours(state), restricted: isRestricted(state),
  }
}

function cameraStatus(state, sz, drive, samples) {
  const v = drive.mode === 'drive' && drive.vehicle
  const mode = !v ? state.camMode : v.kind === 'moto'
    ? (drive.motoFirstPerson === false ? 'third' : 'first') : samples.camera(v)
  // The camera's world +Z axis is the reverse of its optical axis.
  const m = view.camera?.matrixWorld?.elements
  const yaw = m ? Math.atan2(m[8], m[10]) : !v ? sz.viewYaw : undefined
  return { mode, yaw: Number.isFinite(yaw) ? yaw : undefined }
}

export function snapshot(win, state, sz, drive, tracked, samples) {
  const doc = win.document
  const { lastContactAt, ...observations } = samples.read()
  const { id, weight, time, wheelOpen, auto } = gesturePose
  const result = {
    ...observations,
    art: { preset: doc.documentElement.dataset.art ?? '', switchVisible: visible(doc.querySelector('.art-switch')) },
    camera: cameraStatus(state, sz, drive, samples),
    gesture: { id, weight, time, wheelOpen, auto },
    tier: quality.tier, effects: quality.effects,
    touch: controls(), guide: guideStatus(doc), screen: screenStatus(win),
    law: lawStatus(state, lastContactAt),
  }
  if (tracked && drive.vehicles.includes(tracked)) {
    const { id, condition, speed, limp, throttle, brake, handbrake, engineRpm, gear } = tracked
    result.vehicle = {
      id, condition, speed, limp, throttle, brake, handbrake, engineRpm, gear,
      launchHold: tracked.launchHold, launchReady: tracked.launchReady, launchDrive: tracked.launchDrive,
      ...samples.vehicle(tracked),
    }
  }
  return result
}
