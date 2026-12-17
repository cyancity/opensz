// 城市脚本 · 挂机编辑器面板
// 左列：透明 textarea 覆盖在带高亮的 <pre> 上（滚动同步），左侧行号槽同步滚动；
// 竖屏时编辑器在上，横屏时在左。日志、示例和试运行共用可独立滚动的查看区。
// 数据全部来自 useRT() 与 rt.*，本组件不直接跑任何解释器逻辑。
import { useEffect, useMemo, useRef, useState } from 'react'
import { useRT, rt } from './runtime'
import { EXAMPLES } from './examples'

import './scriptMobile.css'

// ---- 高亮配色 ----
const C = {
  kw: '#6cb6ff',   // 关键字
  bi: '#e8a23a',   // 内置变量
  num: '#ffd23a',  // 数字 / 时间字面量
  str: '#52c67a',  // 字符串
  cmt: '#98acc3',  // 注释
  op: '#9aa4bb',   // 运算符
  txt: '#dfe5f0',  // 普通文本
}

// 顺序敏感：多字关键字（否则如果/否则）在前；时间字面量在数字前
const TOKEN_RE =
  /("(?:[^"\\]|\\.)*")|(#[^\n]*)|(\d{1,2}:\d{2})|(否则如果|否则|每天|如果|打工|重复|直到|睡觉|回家|等待|当|去|买|吃|喝|说|设|停止|次|与|或|非|小时|分钟)|(饱食|体力|心情|时间|星期|天数|钱)|(\d+(?:\.\d+)?)|(<=|>=|==|!=|<|>|\+|-|\*|\/|=)/g

function esc(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function span(cls, s) {
  return `<span style="color:${cls}${cls === C.cmt ? ';font-style:italic' : ''}">${esc(s)}</span>`
}

// 逐行正则着色（不解析语义，纯装饰）
export function highlightDSL(src) {
  const lines = String(src).split('\n')
  const html = lines
    .map((line) => {
      let out = ''
      let last = 0
      TOKEN_RE.lastIndex = 0
      let m
      while ((m = TOKEN_RE.exec(line))) {
        if (m.index > last) out += esc(line.slice(last, m.index))
        if (m[1]) out += span(C.str, m[1])
        else if (m[2]) out += span(C.cmt, m[2])
        else if (m[3]) out += span(C.num, m[3])
        else if (m[4]) out += span(C.kw, m[4])
        else if (m[5]) out += span(C.bi, m[5])
        else if (m[6]) out += span(C.num, m[6])
        else if (m[7]) out += span(C.op, m[7])
        last = m.index + m[0].length
      }
      if (last < line.length) out += esc(line.slice(last))
      return out
    })
    .join('\n')
  // 文本以换行结尾时补一个零宽字符，保证 <pre> 里最后一行有高度，与 textarea 对齐
  return String(src).endsWith('\n') || html === '' ? html + '​' : html
}

function fmtMinute(minute) {
  const h = String(Math.floor(minute / 60) % 24).padStart(2, '0')
  const mm = String(Math.floor(minute % 60)).padStart(2, '0')
  return `${h}:${mm}`
}

const R = (n) => Math.round(n || 0)

function logColor(level) {
  if (level === 'error' || level === 'problem') return '#ff8a7a'
  if (level === 'warn') return '#ffb03a'
  return '#d7e6f4'
}

function StatusChip({ running, paused, remote, away }) {
  let text = '未运行'
  let color = '#adc1d3'
  let pulse = false
  if (running && !paused) { text = '挂机中'; color = '#52c67a'; pulse = true }
  else if (running && paused) { text = '已暂停'; color = 'var(--city-accent)' }
  if (remote && !paused) text = '其他页挂机中'
  if (away) text = '离线中'
  return (
    <span className="szscript-status">
      <span
        className={pulse ? 'szscript-pulse' : undefined}
        style={{background:color}}
      />
      {text}
    </span>
  )
}

function StatDelta({ label, before, after }) {
  const diff = R(after) - R(before)
  const sign = diff > 0 ? `+${diff}` : `${diff}`
  const diffColor = diff > 0 ? '#52c67a' : diff < 0 ? '#ff8a7a' : '#adc1d3'
  return (
    <div className="szscript-stat">
      <span>{label}</span>
      <span>
        {R(before)} → {R(after)}
        <span style={{ color: diffColor, marginLeft: 6 }}>({sign})</span>
      </span>
    </div>
  )
}

function TrialCard({ rep, onClose }) {
  const net = R(rep.earned) - R(rep.spent)
  const evts = rep.events || []
  const prbs = rep.problems || []
  const shownEvts = evts.slice(-8)
  return (
    <div className="szscript-trial">
      <div className="szscript-resultHead">
        试运行结果 · {rep.days} 天
        <button className="szscript-close" onClick={onClose} aria-label="关闭试运行结果">✕</button>
      </div>
      <div className="szscript-stat">
        <span>赚了</span>
        <span>
          <b style={{ color: '#ffd23a' }}>¥{R(rep.earned)}</b>
          <span style={{ color: '#adc1d3' }}>（手动约 ¥{R(rep.grossEarned)}，挂机 {Math.round((rep.rate ?? 0.6) * 100)}%）</span>
        </span>
      </div>
      <div className="szscript-stat">
        <span>花了</span>
        <span style={{ color: '#ff9d7a' }}>¥{R(rep.spent)}</span>
      </div>
      <div className="szscript-stat">
        <span>净收入</span>
        <b style={{ color: net >= 0 ? '#52c67a' : '#ff8a7a' }}>
          {net >= 0 ? '+' : ''}¥{net}
        </b>
      </div>
      <div style={{ margin: '6px 0 2px', color: '#adc1d3' }}>状态变化</div>
      <StatDelta label="钱" before={rep.startState.money} after={rep.endState.money} />
      <StatDelta label="饱食" before={rep.startState.satiety} after={rep.endState.satiety} />
      <StatDelta label="体力" before={rep.startState.stamina} after={rep.endState.stamina} />
      <StatDelta label="心情" before={rep.startState.mood} after={rep.endState.mood} />
      {evts.length > 0 && (
        <>
          <div style={{ margin: '6px 0 2px', color: '#adc1d3' }}>
            事件（共 {evts.length} 条{evts.length > 8 ? '，以下为最近 8 条' : ''}）
          </div>
          {shownEvts.map((e, i) => (
            <div key={i} className="szscript-event">第{e.day}天 {fmtMinute(e.minute)} · {e.text}</div>
          ))}
        </>
      )}
      {prbs.length > 0 && (
        <>
          <div style={{ margin: '6px 0 2px', color: '#ff8a7a' }}>遇到的问题（{prbs.length}）</div>
          {prbs.slice(-6).map((p, i) => (
            <div key={i} className="szscript-problem">第{p.day}天 {fmtMinute(p.minute)} · {p.text}</div>
          ))}
        </>
      )}
      {rep.stoppedReason && (
        <div style={{ marginTop: 6, color: '#ffb03a' }}>⏹ {rep.stoppedReason}</div>
      )}
    </div>
  )
}

export function ScriptPanel() {
  const state = useRT()
  const { script, running, paused, errors, revision, confirmed } = state
  const [offline, setOffline] = useState(false)
  const log = state.log || []
  const errorList = errors || []

  const overlayRef = useRef(null)
  const taRef = useRef(null)
  const preRef = useRef(null)
  const gutterRef = useRef(null)
  const logRef = useRef(null)
  const [trial, setTrial] = useState(null)
  const [pane, setPane] = useState(() => script || running || log.length ? 'log' : 'examples')

  useEffect(() => {
    if (!running && pane === 'confirmed') setPane('log')
    if (running) setOffline(false)
  }, [running, pane])

  const errLines = useMemo(() => new Set(errorList.map((e) => e.line)), [errorList])
  const hlHTML = useMemo(() => highlightDSL(script || ''), [script])

  useEffect(() => {
    const previous = document.activeElement
    const overlay = overlayRef.current
    const viewport = window.visualViewport
    const onKey = e => {
      if (e.key !== 'Escape' || e.isComposing) return
      if (state.report) return
      rt.closePanel()
    }
    // 手机上软键盘可能只改变可视区域，保持关闭和运行操作在键盘上方。
    const resize = () => {
      if (!viewport || !overlay) return
      overlay.style.height = viewport.height + 'px'
      overlay.style.top = viewport.offsetTop + 'px'
    }
    resize()
    overlay.focus({preventScroll:true})
    window.addEventListener('keydown', onKey)
    viewport?.addEventListener('resize', resize)
    viewport?.addEventListener('scroll', resize)
    return () => {
      window.removeEventListener('keydown', onKey)
      viewport?.removeEventListener('resize', resize)
      viewport?.removeEventListener('scroll', resize)
      if (previous?.isConnected) previous.focus({preventScroll:true})
    }
  }, [state.report])

  // 日志自动滚到底
  useEffect(() => {
    const el = logRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [log.length, pane])

  const syncScroll = () => {
    const ta = taRef.current
    if (!ta) return
    if (preRef.current) {
      preRef.current.scrollTop = ta.scrollTop
      preRef.current.scrollLeft = ta.scrollLeft
    }
    if (gutterRef.current) gutterRef.current.scrollTop = ta.scrollTop
  }

  const applyScript = (text) => {
    if (trial) {
      setTrial(null)
      if (pane === 'result') setPane('log')
    }
    rt.setScript(text)
    rt.validate(text)
  }

  const onChange = (e) => applyScript(e.target.value)

  // Tab 插入两个空格
  const onKeyDown = (e) => {
    if (e.key !== 'Tab' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return
    e.preventDefault()
    const ta = e.target
    const start = ta.selectionStart
    const end = ta.selectionEnd
    const cur = ta.value
    applyScript(cur.slice(0, start) + '  ' + cur.slice(end))
    requestAnimationFrame(() => {
      try { ta.setSelectionRange(start + 2, start + 2) } catch {}
    })
  }

  const jumpToLine = (line) => {
    const ta = taRef.current
    if (!ta) return
    const lines = (script || '').split('\n')
    let pos = 0
    for (let i = 0; i < line - 1 && i < lines.length; i++) pos += lines[i].length + 1
    ta.focus()
    try { ta.setSelectionRange(pos, pos) } catch {}
  }

  const runTrial = () => {
    const rep = rt.trial(rt.getScript())
    setTrial(rep || 'error')
    setPane('result')
  }

  const hasErrors = errorList.length > 0
  const lineCount = (script || '').split('\n').length
  const lineNums = []
  for (let i = 1; i <= lineCount; i++) lineNums.push(i)

  const closeTrial = () => {
    setTrial(null)
    setPane('log')
  }

  const useExample = text => {
    applyScript(text)
    const ta = taRef.current
    if (ta) {
      ta.scrollTop = 0
      ta.scrollLeft = 0
      syncScroll()
    }
  }

  return (
    <div ref={overlayRef} tabIndex={-1} className="city-scrim szscript-overlay" onClick={() => rt.closePanel()}>
      <div className="city-script" role="dialog" aria-modal="true" aria-label="城市脚本" onClick={e => e.stopPropagation()}>
        <div className="szscript-head">
          <h3>城市脚本<span> · 挂机编辑器</span></h3>
          <StatusChip running={running} paused={paused} remote={state.remote} away={state.away} />
          <button className="szscript-close" onClick={() => rt.closePanel()} aria-label="关闭">✕</button>
        </div>

        <div className="szscript-body">
          <div className="szscript-left">
            <div className="szscript-editor">
              <div ref={gutterRef} className="szscript-gutter" aria-hidden="true">
                {lineNums.map(n => (
                  <div key={n} className={errLines.has(n) ? 'szscript-lineError' : undefined}>
                    {errLines.has(n) ? '●' : ''}{n}
                  </div>
                ))}
              </div>
              <div className="szscript-code">
                <pre ref={preRef} className="szscript-hl" aria-hidden="true" dangerouslySetInnerHTML={{ __html: hlHTML }} />
                <textarea
                  ref={taRef} className="szscript-ta" aria-label="脚本代码" aria-invalid={hasErrors}
                  placeholder="输入脚本，或选择示例" wrap="off" autoCapitalize="off" autoCorrect="off" spellCheck={false}
                  value={script || ''} onChange={onChange} onScroll={syncScroll} onKeyDown={onKeyDown}
                />
              </div>
            </div>
            {hasErrors && (
              <div className="szscript-errors" role="alert">
                {errorList.map((err, i) => (
                  <button key={i} onClick={() => jumpToLine(err.line)}>第{err.line}行：{err.msg}</button>
                ))}
              </div>
            )}
          </div>

          <div className="szscript-inspector">
            <div className="szscript-tabs" role="group" aria-label="脚本工具">
              <button aria-pressed={pane === 'examples'} onClick={() => setPane('examples')}>示例脚本</button>
              <button aria-pressed={pane === 'log'} onClick={() => setPane('log')}>运行日志</button>
              {running && <button aria-pressed={pane === 'confirmed'} onClick={() => setPane('confirmed')}>已确认</button>}
              {trial && <button aria-pressed={pane === 'result'} onClick={() => setPane('result')}>模拟结果</button>}
            </div>
            {running && pane === 'confirmed' && (
              <div className="szscript-scroll" tabIndex={0}>
                <p>{state.offline ? '允许离线结算和续挂' : '仅在线挂机'} · 修改草稿后需停止并重新开始。</p>
                <pre style={{whiteSpace:'pre-wrap'}}>{confirmed}</pre>
              </div>
            )}
            {pane === 'log' && (
              <div ref={logRef} className="szscript-log szscript-scroll" role="log" aria-label="运行日志" tabIndex={0}>
                {!log.length && <p>开始挂机后，运行记录会显示在这里。</p>}
                {log.map((entry, i) => (
                  <div key={i} style={{color:logColor(entry.level)}}>
                    <span>第{entry.day}天 {fmtMinute(entry.minute)}</span>
                    {entry.text}
                  </div>
                ))}
              </div>
            )}
            {pane === 'result' && trial && (
              <div key="result" className="szscript-scroll" tabIndex={0} aria-label="试运行结果" role="region">
                {trial === 'error'
                  ? <>
                      <div className="szscript-resultHead">
                        试运行失败
                        <button className="szscript-close" onClick={closeTrial} aria-label="关闭试运行结果">✕</button>
                      </div>
                      <p>{hasErrors ? '点击代码下方的错误提示，跳转到对应行修改。' : '请查看运行日志。'}</p>
                    </>
                  : <TrialCard rep={trial} onClose={closeTrial} />}
              </div>
            )}
            {pane === 'examples' && (
              <div className="szscript-scroll szscript-examples">
                <p>点选示例会替换当前代码。可先模拟约一天。</p>
                {EXAMPLES.map(ex => (
                  <button key={ex.id} title={ex.desc} onClick={() => useExample(ex.code)}>
                    <strong>{ex.name}</strong><span>{ex.desc}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {(state.draftError || state.sessionError) && (
          <div className="szscript-problem" role="alert">{[state.draftError, state.sessionError].filter(Boolean).join(' · ')}</div>
        )}
        <div className="szscript-footer">
          <div className="szscript-actions">
            {!running && (
              <button className="life-primary" disabled={hasErrors || !script.trim() || !!state.draftError} title={hasErrors ? '脚本有错误，先改完再挂机' : undefined}
                onClick={() => {rt.start({script, offline});setPane('log')}}>开始挂机</button>
            )}
            {running && (paused
              ? <button className="life-primary" onClick={() => rt.resume(revision)}>{state.restart ? '重跑原稿' : '继续原稿'}</button>
              : <button className="life-primary" onClick={() => rt.pause(revision)}>暂停</button>
            )}
            {running && <button onClick={() => rt.stop(revision)}>停止</button>}
            <button onClick={runTrial}>模拟约一天</button>
          </div>
          {running
            ? <div role="status">
                {confirmed !== script && '草稿未生效 · '}
                {state.offline ? '离线已开' : '仅在线'} · 暂停后不结算、不自动续挂
              </div>
            : <label><input type="checkbox" checked={offline} onChange={e => setOffline(e.target.checked)} />
                离线结算并自动续挂（收益 60%）
              </label>}
        </div>
      </div>
    </div>
  )
}
