// 城市脚本：HUD 入口（薄组件）
//  面板与挂机收益报告由入口统一挂载。
import { useEffect } from 'react'
import { rt, useRT } from './runtime'
import { ScriptPanel } from './ScriptPanel'
import { fmtTime } from '../store'

// 挂机收益报告弹窗（简版壳：数字 + 事件/问题流水）
function ReportModal({ report }) {
  if (!report) return null
  const es = report.endState || {}
  const events = report.events || []
  const problems = report.problems || []
  return (
    <div className="szscript-overlay szscript-reportMask" onClick={() => rt.clearReport()}>
      <div className="szscript-report" role="dialog" aria-label="挂机收益报告" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <h2>挂机收益报告</h2>
        <div className="szsr-content" tabIndex={0}>
          <div className="szsr-sub">
            离线挂机 {report.days != null ? `${report.days} 天` : ''}
            {report.rate != null ? ` · 挂机收益系数 ${Math.round(report.rate * 100)}%` : ''}
          </div>
          <div className="szsr-row"><span>毛收入</span><b style={{ color: '#52c67a' }}>¥{report.grossEarned != null ? report.grossEarned : report.earned}</b></div>
          <div className="szsr-row"><span>实际入账（×60%）</span><b style={{ color: '#52c67a' }}>¥{report.earned}</b></div>
          <div className="szsr-row"><span>花销</span><b style={{ color: '#ff8a7e' }}>-¥{report.spent}</b></div>
          <div className="szsr-row"><span>净赚</span><b>¥{(report.earned || 0) - (report.spent || 0)}</b></div>
          <div className="szsr-row">
            <span>结束状态</span>
            <span>饱食 {Math.round(es.satiety || 0)} · 体力 {Math.round(es.stamina || 0)} · 心情 {Math.round(es.mood || 0)}</span>
          </div>
          {report.stoppedReason && (
            <div className="szsr-row"><span>停下原因</span><span>{report.stoppedReason}</span></div>
          )}
          {events.length > 0 && (
            <>
              <div className="szsr-sec">做了哪些事</div>
              {events.slice(0, 40).map((ev, i) => (
                <div key={i} className="szsr-ev">
                  {ev.day != null ? `第${ev.day}天 ` : ''}{ev.minute != null ? `${fmtTime(ev.minute)} ` : ''}{ev.text || ev.type}
                </div>
              ))}
            </>
          )}
          {problems.length > 0 && (
            <>
              <div className="szsr-sec">遇到的问题</div>
              {problems.slice(0, 20).map((pb, i) => (
                <div key={i} className="szsr-pb">⚠ {pb.text || pb}</div>
              ))}
            </>
          )}
        </div>
        <button className="szsr-close life-primary" onClick={() => rt.clearReport()}>关闭报告</button>
      </div>
    </div>
  )
}

export function ScriptEntry() {
  const s = useRT()

  // 开机一次性结算离线挂机收益（并自动续挂）
  useEffect(() => {
    rt.bootOfflineCheck()
  }, [])

  const busy = s.running || s.paused
  return (
    <>
      <button
        aria-expanded={s.open}
        className={'szscript-fab' + (busy ? ' szscript-fab-on' : '')}
        onClick={() => (s.open ? rt.closePanel() : rt.openPanel())}
      >
        脚本{busy ? (s.away ? '·离线中' : s.paused ? '·已暂停' : s.remote ? '·其他页挂机' : '·挂机中') : ''}
      </button>
      {s.open && <ScriptPanel />}
      {s.report && <ReportModal report={s.report} />}
    </>
  )
}
