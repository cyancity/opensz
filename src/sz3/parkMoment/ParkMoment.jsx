import { useLayoutEffect, useRef, useState } from 'react'
import { drive, onDrive } from '../../drive/store.js'
import { getState, sz, isPaused, onPauseChange } from '../store.js'
import { motion } from '../contact.js'
import { reliableTap } from '../touch/reliableTap.js'
import { carCard } from './card.js'
import { canRead } from './available.js'
import { safeAtDoor } from './site.js'
import { watchPark } from './session.js'
import { Silhouette } from './Silhouette.jsx'
import './parkMoment.css'

function Entry({ open }) {
  return <button type="button" ref={reliableTap} data-tool="park" onClick={open}>
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <rect x="2" y="4" width="20" height="16" rx="3"/>
      <path d="M5 14v-2l2-1 2-3h5l3 3 2 1v2M10 15h4"/>
      <circle cx="7.5" cy="15" r="1.5"/><circle cx="16.5" cy="15" r="1.5"/>
    </svg>
    <span>展车卡</span>
  </button>
}

function Card({ card, action }) {
  return <section data-park-card="" aria-label="展车卡" style={{ '--park-paint': card.color }}>
    <div className="park-profile">
      <div className="park-top">
        <small>福田 · {card.scope}</small>
        <button type="button" ref={reliableTap} data-park-action="back" onClick={action}>返回菜单</button>
      </div>
      <h3>{card.name}</h3>
      <Silhouette card={card}/>
    </div>
    <div className="park-facts">
      <small>游戏参数</small>
      <dl>
        <div><dt>车漆</dt><dd><i/>{card.color}</dd></div>
        <div><dt>功率</dt><dd>{card.kw} kW</dd></div>
        <div><dt>0–100 km/h</dt><dd>{card.seconds.toFixed(1)} 秒</dd></div>
      </dl>
      <div className="park-buttons">
        <button type="button" ref={reliableTap} data-park-action="stretch" onClick={action}>伸个懒腰</button>
        <button type="button" ref={reliableTap} data-park-action="still" onClick={action}>车旁看风景</button>
      </div>
    </div>
  </section>
}

// Mounted with CityDock, even when its menu is collapsed. No floating HUD,
// camera controls, player movement or custom photo state.
export function useParkMoment({ menu, enabled = true, still }) {
  const [car, show] = useState(null)
  const [open, expand] = useState(false)
  const watch = useRef(null), ready = useRef(false), reading = useRef(false)
  const refocus = useRef(false)
  const allowed = enabled && menu.drawer === 'menu' && !still.active
  useLayoutEffect(() => {
    ready.current = allowed
    reading.current = open && allowed
    watch.current?.sync()
  }, [allowed, open])
  useLayoutEffect(() => {
    const session = watchPark({
      drive, player: sz, onDrive, safeExit: safeAtDoor, reading: () => reading.current,
      valid: v => ready.current && !isPaused() && canRead(v, getState(), sz, drive, motion),
      change(v) { show(v); expand(false) },
    })
    watch.current = session
    const off = onPauseChange(paused => paused ? session.clear() : session.sync())
    return () => { off(); session.dispose(); watch.current = null }
  }, [])
  useLayoutEffect(() => {
    if (!refocus.current) return
    refocus.current = false
    const selector = open ? '[data-park-action="back"]' : '[data-tool="park"]'
    document.querySelector(selector)?.focus({ preventScroll: true })
  }, [open])
  if (!allowed || !car) return { entry: null }
  const card = carCard(car, getState())
  if (!card) return { entry: null }
  function toggle() {
    if (watch.current?.sync() !== car) return
    refocus.current = true
    expand(!open)
  }
  function action(e) {
    const choice = e.currentTarget.dataset.parkAction
    if (choice === 'back') return toggle()
    if (watch.current?.sync() !== car) return
    if (choice === 'still') still.start()
    if (choice === 'stretch') {
      menu.close()
      window.dispatchEvent(new CustomEvent('sz-gesture', { detail: { id: 'stretch' } }))
    }
  }
  return { entry: open ? <Card card={card} action={action}/> : <Entry open={toggle}/> }
}
