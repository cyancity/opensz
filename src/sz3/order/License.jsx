import { useState } from 'react'
import { FINE_POINTS, HISTORY_LIMIT, LOCK_POINTS, MAX_POINTS, SIDEWALK_FINE, isPedestrianOffense, reasonText } from './law.js'
import './license.css'

const pad = n => String(n).padStart(2, '0')

function outcome(entry) {
  if (entry.lockMinutes) return '停驾 ' + entry.lockMinutes + ' 分钟'
  if (entry.fine) return '罚款 ¥' + entry.fine
  if (entry.deducted == null) return '旧记录'
  return entry.count === 1 && entry.kind !== 'sidewalk' ? '警告' : '未扣款'
}

function Record({ entry }) {
  const { kind, day, minute, speedKmh, limitKmh, deducted } = entry
  return <li>
    <div className="sz-license-row">
      <b>{reasonText(kind)}</b>
      <span>{outcome(entry)}</span>
      <span className={deducted ? 'sz-license-cost' : undefined}>
        {deducted == null ? '无记分数据' : deducted ? '扣 ' + deducted + ' 分' : '扣 0 分'}
      </span>
    </div>
    <div className="sz-license-meta">
      {day > 0 && <span>游戏第 {day} 天 {pad(Math.floor(minute / 60))}:{pad(minute % 60)}</span>}
      {speedKmh != null && <span>车速 {speedKmh} km/h</span>}
      {limitKmh != null && <span>限速 {limitKmh} km/h</span>}
    </div>
  </li>
}

// 只接收当前角色已恢复的 law。停驾倒计时由生活面板统一显示。
export default function License({ law }) {
  const [hitsOnly, setHitsOnly] = useState(false)
  const points = law?.license?.points ?? MAX_POINTS
  const history = law?.history ?? []
  const hits = history.filter(e => isPedestrianOffense(e.kind))
  const canFilter = hits.length > 0 && hits.length < history.length
  const entries = canFilter && hitsOnly ? hits : history
  return <section className="sz-license" aria-label="驾照记分（游戏模拟）">
    <div className="sz-license-row">
      <h3>驾照记分</h3>
      <span className="sz-license-tag">游戏模拟</span>
      <span>剩余 <b className="sz-license-points">{points}</b> / {MAX_POINTS} 分</span>
    </div>
    <div className="sz-license-meter" aria-hidden="true">
      {Array.from({ length: MAX_POINTS }, (_, i) => <i key={i} data-filled={i < points} />)}
    </div>
    <p>实际罚款扣 {FINE_POINTS} 分，停驾扣 {LOCK_POINTS} 分。连续 24 小时（现实时间）未受处罚恢复 1 分，可逐日回满。零分不追加处罚，始终可步行。</p>
    <p>执法时段驶入步行区，单次最多罚 ¥{SIDEWALK_FINE}，不累计停驾。请避让行人。</p>
    {history.length ? <details>
      <summary>违章明细 {history.length} 条 · 撞人相关 {hits.length} 条</summary>
      <div className="sz-license-row">
        <span>仅保留最近 {HISTORY_LIMIT} 条</span>
        {canFilter && <label>
          <input type="checkbox" checked={hitsOnly} onChange={e => setHitsOnly(e.target.checked)} />
          只看撞人相关
        </label>}
      </div>
      <ol>{entries.map((entry, i) => <Record key={entry.at + '-' + i} entry={entry} />)}</ol>
    </details> : <div className="sz-license-empty">暂无撞人或违章记录</div>}
  </section>
}
