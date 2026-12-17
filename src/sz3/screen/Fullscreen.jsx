import { useEffect, useLayoutEffect, useState } from 'react'
import { useEntry } from '../../EntryLoading.jsx'
import { connectScreen } from './screenMode.js'
import { watchViewport } from './viewport.js'
import './fullscreen.css'

const notices = {
  denied: '全屏切换失败，请检查浏览器权限后重试',
  gesture: '请直接点按全屏按钮',
  unsupported: '当前浏览器不支持全屏',
  rotate: '想横屏玩，转动设备即可',
}

function Glyph({ name }) {
  const paths = {
    enter: 'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
    exit: 'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',
    share: 'M12 15V3m-4 4 4-4 4 4M8 10H5v11h14V10h-3',
    close: 'M6 6l12 12M18 6 6 18',
  }
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name]}/>
  </svg>
}

function InstallGuide({ portrait }) {
  return <>
    <strong>添加到主屏幕，全屏玩</strong>
    <ol aria-label="在 Safari 中操作">
      <li>Safari <Glyph name="share"/>分享</li>
      <li>添加到主屏幕</li>
      <li>添加</li>
    </ol>
    <small>从主屏幕打开游戏{portrait && '，转动设备即可横屏玩'}</small>
  </>
}

function toggle() {
  window.dispatchEvent(new Event('sz-fullscreen'))
}

export default function Fullscreen() {
  const loading = !!useEntry()
  const [mode, setMode] = useState({})
  const [notice, setNotice] = useState(null)
  const [portrait, setPortrait] = useState(false)
  useLayoutEffect(() => {
    const focusArrival=()=>setNotice(null)
    window.addEventListener('sz-car-arrived',focusArrival)
    const unwatch = watchViewport(window, setPortrait)
    const disconnect = connectScreen(window, setMode, kind => setNotice(kind ? { kind } : null))
    return () => {
      window.removeEventListener('sz-car-arrived',focusArrival)
      disconnect()
      unwatch()
    }
  }, [])
  useEffect(() => {
    if (loading || !notice) return
    const timer = setTimeout(() => setNotice(null), notice.kind === 'install' ? 15000 : 3500)
    return () => clearTimeout(timer)
  }, [loading, notice])

  const label = mode.active ? '退出全屏' : mode.guide ? '添加到主屏幕，全屏玩' : '全屏'
  const kind = notice?.kind
  const show = kind === 'install' ? mode.guide : kind === 'rotate' ? portrait && mode.active : !!kind
  if (loading || (!mode.visible && !show)) return null
  return <div className="sz-fullscreen" data-hud-control="" data-portrait={portrait}
    onPointerDown={event => event.stopPropagation()}>
    {mode.visible && <button type="button" className="sz-fullscreen-toggle" title={label}
      aria-label={label} onClick={toggle}>
      <Glyph name={mode.active ? 'exit' : 'enter'}/>
    </button>}
    {show && <div className="sz-fullscreen-note">
      <div role="status">
        {kind === 'install' ? <InstallGuide portrait={portrait}/> : notices[kind]}
      </div>
      {kind === 'install' && <button type="button" aria-label="关闭主屏幕引导"
        onClick={() => setNotice(null)}><Glyph name="close"/></button>}
    </div>}
  </div>
}
