import { useEffect, useId, useRef } from 'react'
import { drive, onDrive } from '../drive/store.js'
import { quality } from '../perf/settings.js'
import './rush.css'

const FAST_KMH = 140

// 与 DriveHud 同级。所有线段反向延长后交于 (500, 420)，中间留空。
export default function Rush() {
  const rays = useRef(null)
  const gradient = useId()

  useEffect(() => {
    const layer = rays.current
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame = null
    let visible = false

    function hide() {
      if (!visible) return
      layer.style.opacity = '0'
      visible = false
    }

    function canRun() {
      return !document.hidden && !motion.matches &&
        drive.mode === 'drive' && drive.vehicle
    }

    function stop() {
      if (frame !== null) cancelAnimationFrame(frame)
      frame = null
      hide()
    }

    function tick(now) {
      frame = null
      if (!canRun()) return stop()
      frame = requestAnimationFrame(tick)

      // 先过滤慢速和低画质。加速瞬间增强，但保留中心视野。
      const v=drive.vehicle
      const k=(v.speed*3.6-FAST_KMH)/75
      if(k<=0||v.paused||drive.photoActive||quality.effects<1)return hide()
      const t=(now%780)/780
      const pulse=Math.min(1,drive.speedPulse||0)
      // With only two trails per side, leave enough contrast at the trough.
      const ripple=Math.cos(Math.PI*2*t)
      const gain=quality.effects===1 ? .276+.09*pulse+.038*ripple : .53*(.58+.3*pulse+.12*ripple)
      layer.style.opacity=String(Math.min(1,k+.1)*gain)
      layer.style.transform=`scale(${.98+.09*Math.sin(Math.PI*2*t)})`
      if (!visible || layer.dataset.effects !== String(quality.effects)) {
        layer.dataset.effects = String(quality.effects)
      }
      visible = true
    }

    function sync() {
      if (!canRun()) return stop()
      if (frame === null) frame = requestAnimationFrame(tick)
    }

    const unsubscribe = onDrive(sync)
    motion.addEventListener('change', sync)
    document.addEventListener('visibilitychange', sync)
    sync()
    return () => {
      unsubscribe()
      motion.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', sync)
      stop()
    }
  }, [])

  return (
    <svg className="sz-rush" aria-hidden="true" focusable="false"
      viewBox="0 0 1000 500" preserveAspectRatio="none">
      <defs>
        <linearGradient id={gradient} x1="100%" y1="100%" x2="0%" y2="0%">
          <stop stopColor="#c5eeff" stopOpacity="0" />
          <stop offset=".62" stopColor="#f3fcff" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g ref={rays} className="sz-rush-rays" stroke={`url(#${gradient})`}>
        {[false, true].map(right => (
          <g key={String(right)} transform={right ? 'translate(1000 0) scale(-1 1)' : undefined}>
            <line x1="315" y1="235" x2="196" y2="116" />
            <line x1="190" y1="358" x2="55" y2="331" />
            <line x1="244" y1="292" x2="82" y2="211" opacity=".75" />
            <line x1="380" y1="156" x2="335" y2="57" opacity=".65" />
          </g>
        ))}
      </g>
    </svg>
  )
}
