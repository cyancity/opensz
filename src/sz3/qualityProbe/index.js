import { drive, onDrive } from '../../drive/store.js'
import { saveKey } from '../life/profiles.js'
import { getState, set, sz } from '../store.js'
import { fixtures } from './fixtures.js'
import { connectSamples } from './samples.js'
import { snapshot } from './snapshot.js'

const noop = () => {}

// Verify the key bound at store initialization as well as the current URL.
// A perf session alone does not imply an isolated save or permit fixtures.
export function isolated(win, qa, key) {
  if (!win || !qa || win.__cityQA !== qa || typeof qa.read !== 'function' ||
      typeof qa.place !== 'function') return false
  const { hostname, search } = win.location
  if (hostname !== 'localhost' && hostname !== '127.0.0.1') return false
  const query = new URLSearchParams(search)
  const profile = query.get('profile') ?? 'qa'
  return query.get('qa') === '1' && /^(?:city[-_]?)?qa(?:\d+|[-_][a-z0-9_-]+)?$/i.test(profile)
    && key === 'opensz-save-v1:' + profile
}

export function installP0(qa) {
  if (!import.meta.env?.DEV || typeof window === 'undefined' ||
      !isolated(window, qa, saveKey) || qa.p0) return noop
  const samples = connectSamples()
  let tracked, cancelWait, active = true
  function track() {
    if (drive.mode === 'drive' && drive.vehicle) tracked = drive.vehicle
    else if (!drive.vehicles.includes(tracked)) tracked = undefined
  }
  track()
  const unsubscribe = onDrive(track)
  function check() {
    if (!active || qa.p0 !== api || !isolated(window, qa, saveKey))
      throw new Error('P0 已卸载或已离开隔离测试档')
  }
  function pause(ms) {
    // At most one fixture can own a pending timer.
    return new Promise(resolve => {
      const id = setTimeout(() => { cancelWait = null; resolve() }, ms)
      cancelWait = () => { clearTimeout(id); resolve() }
    })
  }
  const api = Object.freeze({
    read() {
      check()
      track()
      return snapshot(window, getState(), sz, drive, tracked, samples)
    },
    ...fixtures({ qa, drive, getState, set, check, pause }),
  })
  qa.p0 = api
  return () => {
    if (!active) return
    active = false
    cancelWait?.()
    cancelWait = null
    unsubscribe()
    samples.dispose()
    tracked = undefined
    if (qa.p0 === api) delete qa.p0
  }
}
