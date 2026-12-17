import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useDialogViewport } from '../../feedback/useDialogViewport.js'
import { getState } from '../../sz3/store.js'
import { encodeMod } from '../../sz3/life/economy.js'
import { compareProposal, FILE_LIMIT, plotStamp, proposalFile, readProposal, sameLayout, SIZE_ERROR } from './proposal.js'
import { desk, downloadLayout } from './trialSession.js'
import { CompareBoard, DraftBoard } from './TrialBoard.jsx'
import PlanMap from './PlanMap.jsx'
import './trial.css'

function Receive({ layout, file, read, text, type, paste, start, busy }) {
  return <div className="pt-split">
    <div className="pt-visual pt-mine">
      <figure><figcaption>我的天台</figcaption><PlanMap layout={layout} title="我的天台"/></figure>
      <button data-testid="plot-draft" onClick={start} disabled={busy}>用我的布局试摆</button>
    </div>
    <div className="pt-options">
      <strong>看看朋友的方案</strong>
      <p>选取天台编辑器导出的 .roof.json 文件，或在下方粘贴完整内容。只在本机查看，最大 8 KB。</p>
      <button className="pt-cta" onClick={() => file.current.click()} disabled={busy}>
        {busy ? '正在读取…' : '选择布局文件'}
      </button>
      <input ref={file} data-testid="plot-file" hidden type="file" accept=".json,application/json"
        onChange={e => { const item = e.target.files?.[0]; e.target.value = ''; if (item) read(item) }}/>
      <label className="pt-field">或粘贴提案
        <textarea data-testid="plot-paste" placeholder="在这里粘贴布局代码" rows="4" autoCapitalize="off"
          autoComplete="off" spellCheck={false} value={text} maxLength={FILE_LIMIT + 1} disabled={busy}
          onChange={e => type(e.target.value)}/>
      </label>
      <button data-testid="plot-compare" disabled={busy || !text.trim()} onClick={paste}>查看差异</button>
      <p>仅试摆可修改建议、导出给朋友。未确认应用前不会改动天台。</p>
    </div>
  </div>
}

function TrialDialog({ s, initial, close, complete }) {
  const ref = useRef(null), file = useRef(null), generation = useRef(0)
  const [mode, show] = useState('receive'), [busy, pending] = useState(!!initial)
  const [text, setText] = useState(''), [message, warn] = useState('')
  const [origin, setOrigin] = useState(null), [plan, setPlan] = useState(null)
  const [selected, choose] = useState([]), [draft, setDraft] = useState(null)
  const [code, setCode] = useState(''), body = useRef(null)
  useDialogViewport(ref)
  useLayoutEffect(() => {
    const el = ref.current
    if (el.showModal) el.showModal()
    else el.setAttribute('open', '')
    el.querySelector('button')?.focus({ preventScroll: true })
    return () => { generation.current++; el.close?.() }
  }, [])
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = 0
    // 切页会卸载触发按钮。让焦点留在弹窗，否则 Escape 可能传给展厅并退出天台。
    if (!ref.current.contains(document.activeElement))
      ref.current.querySelector('button')?.focus({ preventScroll: true })
  }, [mode, code])
  function step(next) { warn(''); setCode(''); show(next) }
  function compare(value) {
    setPlan(compareProposal(getState(), value))
    choose([])
    step('review')
  }
  function receive(value) {
    setOrigin(value); setDraft(value); setText(''); compare(value)
  }
  async function read(item) {
    const ticket = ++generation.current
    pending(true); warn('')
    try {
      const value = await proposalFile(item)
      if (ticket === generation.current) receive(value)
    } catch (err) {
      if (ticket === generation.current) warn(err.message)
    } finally { if (ticket === generation.current) pending(false) }
  }
  useEffect(() => { if (initial) read(initial) }, [initial])
  function paste() {
    try { receive(readProposal(text)) } catch (err) { warn(err.message) }
  }
  function type(value) {
    if (value.length > FILE_LIMIT) { setText(''); warn(SIZE_ERROR); return }
    setText(value); warn('')
  }
  function begin() {
    setOrigin(s.layout); setDraft(s.layout); setText(''); step('draft')
  }
  function share() {
    setCode(encodeMod(draft)); warn('')
  }
  function download() {
    try { downloadLayout(draft, '天台试摆建议'); warn('已生成建议文件，只含四格布局。') }
    catch { share() }
  }
  function apply() {
    try {
      const result = desk.apply(plan, selected)
      complete('已采用 ' + selected.join('').length + ' 区改动', result)
    } catch (err) { warn(err.message) }
  }
  const stale = plan && plan.stamp !== plotStamp(s)
  return <dialog ref={ref} className="pt-dialog social-surface" data-testid="plot-review"
    aria-label="朋友试摆" aria-modal="true" onCancel={e => { e.preventDefault(); close() }}
    onKeyDown={e => {
      e.stopPropagation()
      if (e.key === 'Escape' && !e.nativeEvent.isComposing) { e.preventDefault(); close() }
    }}>
    <div className="pt-card">
      <div className="pt-top">
        <span><small>福田天台　/　{mode === 'receive' ? '提案' : mode === 'draft' ? '草稿' : '对照'}</small>
          <strong>朋友试摆</strong></span>
        <button data-testid="plot-cancel" onClick={close}>取消</button>
      </div>
      <div ref={body} className="pt-body">
        {code ? <label className="pt-field">长按或按 Ctrl / ⌘ + C 复制下方布局，再发给朋友
          <textarea data-testid="plot-code" readOnly spellCheck={false} rows="9" value={code}
            ref={el => { if (el) { el.focus(); el.select() } }} onClick={e => e.currentTarget.select()}/>
          <small>只包含模块、位置、朝向和配色，不含姓名、车辆或账户信息。</small>
        </label> :
        mode === 'receive' ? <Receive layout={s.layout} {...{ file, read, text, busy, paste }}
          type={type} start={begin}/> :
        mode === 'draft' ? <DraftBoard {...{ origin, draft, warn }} revise={value => { setDraft(value); warn('') }}/> :
        <CompareBoard key={plan.stamp} {...{ plan, selected, stale }} edit={() => step('draft')}
          select={value => { choose(value); warn('') }} refresh={() => compare(draft)}/>}
      </div>
      {message && <p className="pt-notice" role="status">{message}</p>}
      {mode !== 'receive' && <div className="pt-foot">
        {code ? <button onClick={() => setCode('')}>返回试摆</button> : mode === 'draft' ? <>
          <button onClick={() => compare(draft)}>对比我的天台</button>
          <button data-testid="plot-copy" onClick={share}>复制建议</button>
          <button data-testid="plot-export" className="pt-cta" onClick={download}>导出建议</button>
        </> : <>
          <button onClick={() => step('receive')}>换一份</button>
          <button data-testid="plot-apply" className="pt-cta" onClick={apply} disabled={stale || !selected.length}>
            应用布局{selected.length ? ' · ' + selected.join('').length + ' 区' : ''}
          </button>
        </>}
      </div>}
    </div>
  </dialog>
}

export default function PlotTrial({ s, file, notice, onOpen }) {
  const [session, setSession] = useState(null)
  const [last, setLast] = useState(desk.previous)
  const [warning, setWarning] = useState('')
  const showUndo = last && sameLayout(last.after, s.layout)
  useEffect(() => {
    const refresh = () => setLast(desk.previous())
    refresh()
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [s.layout])
  function start(item = null) {
    if (getState().panel || session) return
    onOpen(); setWarning(''); setSession({ item })
  }
  function complete(message, result) {
    setSession(null); setLast(desk.previous())
    const hint = result.memoryOnly ? '本机存储不可用，仅本次有效' : ''
    setWarning(hint)
    notice(message + (hint ? ' · ' + hint : ''))
  }
  function undo() {
    try { complete('已撤回试摆，资产与余额不变', desk.undo(last)) }
    catch (err) { setWarning(err.message); setLast(desk.previous()) }
  }
  return <>
    <div className="rg-trial">
      <button data-testid="plot-trial" aria-haspopup="dialog" onClick={() => start()}>
        <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="m10 2 8 4.5-8 4.6-8-4.6L10 2Zm-8 8 8 4.6 8-4.6M2 14l8 4.4 8-4.4"/>
        </svg>
        朋友试摆
      </button>
      {showUndo && <button data-testid="plot-undo" onClick={undo}>撤回试摆</button>}
      <input ref={file} data-testid="plot-import" type="file" hidden accept=".json,application/json"
        onChange={e => { const item = e.target.files?.[0]; e.target.value = ''; if (item) start(item) }}/>
    </div>
    {(warning || (showUndo && desk.memoryOnly)) &&
      <small role="status" className="rg-trial-warning">{warning || '撤回记录仅本次有效'}</small>}
    {session && createPortal(<TrialDialog s={s} initial={session.item} close={() => setSession(null)}
      complete={complete}/>, document.body)}
  </>
}
