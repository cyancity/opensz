import { useState } from 'react'
import { MODULES, SLOTS, STYLES } from './plotData.js'
import { chosenLayout, describe, placeDraft, sameLayout, styleDraft } from './proposal.js'
import PlanMap from './PlanMap.jsx'

function Pair({ before, after, left, right, changed, active, missing }) {
  return <div className="pt-comparison">
    <div className="pt-pair">
      <figure><figcaption>{left}</figcaption>
        <PlanMap layout={before} title={left} changed={changed} active={active}/>
      </figure>
      <figure><figcaption>{right}</figcaption>
        <PlanMap layout={after} title={right} {...{ changed, active, missing }}/>
      </figure>
    </div>
    <p>上北下南 · 三角指向正面{missing ? ' · 虚线为未解锁' : ''}</p>
  </div>
}

export function CompareBoard({ plan, selected, select, edit, stale, refresh }) {
  const [result, setResult] = useState(false)
  const { before, draft, changes } = plan
  const missing = changes.flatMap(c => c.blocked).join('')
  const ready = changes.filter(c => !c.issue).map(c => c.key)
  const full = ready.length > 0 && selected.length === ready.length
  return <div className="pt-split">
    <div className="pt-visual">
      <Pair before={before} after={result ? chosenLayout(plan, selected) : draft}
        left="我的天台" right={result ? '选中效果' : '建议方案'} changed={changes.map(c => c.key).join('')}
        active={selected.join('')} missing={result ? '' : missing}/>
      <div className="pt-row pt-switch">
        <button aria-pressed={!result} onClick={() => setResult(false)}>完整建议</button>
        <button aria-pressed={result} onClick={() => setResult(true)}>选中效果</button>
      </div>
    </div>
    <div className="pt-options">
      <div className="pt-row">
        <button data-testid="plot-edit" onClick={edit}>仅试摆</button>
        {stale ? <button className="pt-cta" onClick={refresh}>重新比较</button> :
          <button data-testid="plot-all" disabled={!ready.length}
            onClick={() => select(full ? [] : ready)}>{full ? '取消全选' : '全选可用'}</button>}
      </div>
      {!changes.length && <p>四格完全相同。可以选「仅试摆」，换个朝向或配色再分享。</p>}
      {changes.map(({ key, ids, issue }) => {
        const checked = selected.includes(key)
        return <button key={key} className="pt-change" data-plot-group={key} aria-pressed={checked}
          disabled={!!issue || stale}
          onClick={() => select(checked ? selected.filter(k => k !== key) : [...selected, key])}>
          <span className="pt-check" aria-hidden="true">{issue ? '–' : checked ? '✓' : ''}</span>
          <span>
            {ids.length > 1 && <strong>{ids.join('、')} 一起调整</strong>}
            {ids.map(id => <span className="pt-zone" key={id}>
              <b>{id}</b>
              <span><small>{describe(before[id])}</small>
                <span>→ {draft[id] ? describe(draft[id]) : '收起 · 仍可复用'}</span>
              </span>
            </span>)}
            {issue && <small className="pt-issue">{issue}</small>}
          </span>
        </button>
      })}
      {stale ? <p className="pt-issue">天台或资产已更新，请重新比较。</p> :
        <p>换位一起采用。只调整勾选的地块，未勾选的保持原样，不扣款。</p>}
    </div>
  </div>
}

export function DraftBoard({ origin, draft, revise, warn }) {
  const [id, setId] = useState('A')
  const entry = draft[id]
  function change(make) {
    try { revise(make()) } catch (err) { warn(err.message) }
  }
  return <div className="pt-split">
    <div className="pt-visual">
      <Pair before={origin} after={draft} left="原始布局" right="我的试摆" active={id}/>
      <p>可以试摆五种公共模块。只在本次草稿中调整，不购买、不解锁。</p>
    </div>
    <div className="pt-options">
      <div className="pt-row pt-slots">
        {SLOTS.map(s => <button key={s.id} data-plot-slot={s.id} aria-pressed={id === s.id}
          onClick={() => { setId(s.id); warn('') }}>
          <b>{s.id} 区</b><small>{s.name}</small>
        </button>)}
      </div>
      <label className="pt-field">{id} 区 · {describe(entry)}
        <select aria-label="试摆模块" value={entry?.type || ''}
          onChange={e => change(() => placeDraft(draft, id, e.target.value || null))}>
          <option value="">空地 · 收起模块</option>
          {MODULES.map(m => {
            const from = SLOTS.find(s => draft[s.id]?.type === m.id)?.id
            return <option key={m.id} value={m.id}>{m.name}{from && from !== id ?
              (entry ? ' · 与 ' + from + ' 区交换' : ' · 移自 ' + from + ' 区') : ''}</option>
          })}
        </select>
      </label>
      {entry && <>
        <div className="pt-row">
          {STYLES.map(s => <button key={s.id} aria-pressed={s.id === entry.style}
            onClick={() => change(() => styleDraft(draft, id, { style: s.id }))}>
            <i style={{ background: s.color }}/>{s.name}
          </button>)}
        </div>
        <button onClick={() => change(() => styleDraft(draft, id, { rotation: (entry.rotation+1)%4 }))}>
          ↺ 旋转 90°
        </button>
      </>}
      <button disabled={sameLayout(origin, draft)} onClick={() => revise(origin)}>重置为原稿</button>
    </div>
  </div>
}
