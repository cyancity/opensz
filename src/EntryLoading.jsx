import { createContext, Suspense, useContext, useLayoutEffect, useRef, useState } from 'react'
import ReportLinks from './feedback/ReportLinks.jsx'
import './entryLoading.css'

const EntryContext = createContext(null)
const PlotContext = createContext(null)
export const useEntry = () => useContext(EntryContext)
export const usePlotEntry = () => useContext(PlotContext)

// 每个入口独立记录信号。Canvas 和 DOM 属于不同的 React 根，提交顺序不固定。
function createEntry(update) {
  let code = false, scene = false, finished = false
  let batch = null, link = null
  function report() {
    if (!finished) update({ step: !code ? 0 : scene ? 2 : 1, batch, link })
  }
  function fail(message) {
    if (finished) return
    finished = true
    const text = typeof message === 'string' && message.trim()
    update({ error: text || '画面未能载入，请检查网络或浏览器的图形支持。' })
  }
  return {
    fail,
    codeReady() {
      code = true
      report()
      return () => { code = false }
    },
    sceneReady() {
      scene = true
      report()
      // Suspense 重新挂起时，下一张空帧不能解除遮罩。
      return () => { scene = false; report() }
    },
    progress(label, loaded, total) {
      if (finished || scene) return
      const known = Number.isSafeInteger(total) && total > 0 &&
        Number.isSafeInteger(loaded) && loaded >= 0 && loaded <= total
      batch = { label, count: known ? `${loaded} / ${total}` : null }
      report()
    },
    link(loaded, total) {
      if (finished) return
      link = total ? { label:'正在准备光影', count:loaded+' / '+total } : null
      report()
    },
    frame(gl, before) {
      if (finished || !code || !scene) return
      const canvas = gl.domElement
      if (gl.getContext().isContextLost()) return fail('图形连接已中断，请重新载入。')
      const { frame, calls } = gl.info.render
      if (!canvas.isConnected || !canvas.width || !canvas.height ||
          gl.getRenderTarget() !== null || !(calls > 0) ||
          (Number.isFinite(before) && frame === before)) return
      finished = true
      if(new URLSearchParams(location.search).get('perf')==='1')window.__szEntryMs=performance.now()
      update({ step: 3 })
    },
  }
}

function CodeReady() {
  const entry = useEntry()
  useLayoutEffect(() => entry?.codeReady(), [entry])
  return null
}

export function EntryScene({ ready = true, failed = false }) {
  const entry = useEntry()
  useLayoutEffect(() => {
    if (failed) entry?.fail('场景资源未能载入，请重试。')
    else if (ready) return entry?.sceneReady()
  }, [entry, ready, failed])
  return null
}

// 沿用优先级 1 的唯一渲染器。仅在 gl.render 正常返回后检查屏幕绘制。
export function useEntryRender(render) {
  const entry = useEntry()
  if (!entry) return render
  return (state, dt) => {
    try {
      const before = state.gl.info.render.frame
      if (render(state, dt, entry) !== false) entry.frame(state.gl, before)
    } catch (error) {
      entry.fail('绘制场景时出现错误，请重新载入。')
      throw error
    }
  }
}

export default function EntryLoading({ roof = false, error = false, children }) {
  const [status, update] = useState({ step: 0 })
  const [entry, replace] = useState(() => createEntry(update))
  const [hidden, hide] = useState(false)
  const [plot, setPlot] = useState(() => {
    const query = new URLSearchParams(location.search)
    return roof && query.get('arrival') !== 'lift' && query.get('view') === 'plot'
  })
  const layer = useRef(null)
  const { step, batch } = status
  const failure = status.error || (error && '画面未能载入，请检查网络或使用支持 WebGL 2 的浏览器。')
  const pending = !failure && step !== 3

  // 菜单切入 MOD 时只重置进场信号，保留 Canvas、车队和编辑状态。
  function beginPlot() {
    setPlot(true)
    replace(createEntry(update))
    update({ step: 0 })
    hide(false)
  }

  useLayoutEffect(() => {
    if (!pending) return
    const lost = event => {
      if (layer.current?.parentElement?.contains(event.target)) {
        entry.fail('无法启动图形画面，请检查浏览器的硬件加速设置。')
      }
    }
    window.addEventListener('webglcontextlost', lost, true)
    window.addEventListener('webglcontextcreationerror', lost, true)
    return () => {
      window.removeEventListener('webglcontextlost', lost, true)
      window.removeEventListener('webglcontextcreationerror', lost, true)
    }
  }, [entry, pending])

  useLayoutEffect(() => {
    if (failure || step !== 3 || hidden) return
    // 留出一次浏览器合成机会。淡出只处理已提交的帧，不参与进度计算。
    const node = layer.current
    let fade
    const raf = requestAnimationFrame(() => {
      if (!node.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        hide(true)
        return
      }
      fade = node.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' })
      fade.onfinish = () => hide(true)
    })
    return () => {
      cancelAnimationFrame(raf)
      if (fade) { fade.onfinish = null; fade.cancel() }
    }
  }, [step, hidden, failure])

  const map = roof ? 'roof' : 'street'
  const current = status.link || step === 1 && batch
  const label = current?.label || ['正在载入游戏', roof ? '正在布置天台' : '正在载入街区', '正在绘制首帧', '已抵达'][step]
  return <>
    {!failure && <PlotContext.Provider value={roof && hidden ? beginPlot : null}>
      <EntryContext.Provider value={pending ? entry : null}>
        <Suspense fallback={null}>{children}<CodeReady/></Suspense>
      </EntryContext.Provider>
    </PlotContext.Provider>}
    {(!hidden || failure) && <div className="sz-entry" data-map={map} ref={layer}>
      <img className="sz-entry-preview" alt="" decoding="async"
        src={import.meta.env.BASE_URL + 'sz/preview/' + map + '.webp'}
        onError={event => { event.currentTarget.hidden = true }}/>
      <div className="sz-entry-brand">
        <svg viewBox="0 0 48 32" width="48" height="32" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M1 29h46M6 29V16h7v13m4 0 2-15L24 2l5 12 2 15m-7 0V3m11 26V12l7-3v20"/>
        </svg>
        来了就是深圳人
      </div>
      <div className="sz-entry-info">
        <div className="sz-entry-place">FUTIAN　/　{roof ? 'ROOFTOP' : 'CENTRAL DISTRICT'}</div>
        <h1>{plot ? '我的天台 MOD' : roof ? '天台咖啡' : '福田中心区'}</h1>
        {failure ? <div className="sz-entry-error">
          <span role="alert">{failure}</span>
          <button type="button" onClick={() => location.reload()}>重新载入</button>
          <ReportLinks/>
        </div> : <>
          <div className="sz-entry-status">
            <span role="status">{label}{current?.count && `　${current.count}`}</span>
            <span>{step} / 3</span>
          </div>
          <progress aria-label="进场阶段" max="3" value={step || undefined}/>
        </>}
        <footer style={{marginTop:10,fontSize:11,opacity:.8}}>地图数据 © OpenStreetMap 贡献者</footer>
      </div>
    </div>}
  </>
}
