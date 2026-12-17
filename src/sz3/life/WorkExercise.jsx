import { useEffect, useRef, useState } from 'react'
import { getState, set } from '../store.js'
import { afterPlayTime } from '../screen/pause.js'
import { scopedKey } from './profiles.js'
import { channels, delivery, exercises, light, order, resume, shipment, tolerance, visitors } from './exercise/rules.js'
import './workExercise.css'
import './exercise/wx-controls.css'

export { hasExercise } from './exercise/rules.js'

// 同一角色只有一份进行中的委托。关闭面板、切后台时保留输入，不保存通过状态。
const draftKey = scopedKey('opensz-work-draft-v1')
let memory
function readDraft() {
  if (memory) return memory
  try { return JSON.parse(sessionStorage.getItem(draftKey)) } catch { return null }
}

export default function WorkExercise({ id, index, onDone }) {
  const key = id + ':' + index
  const exercise = exercises[key]
  if (!exercise) return null
  const attempt = key + ':' + getState().task?.started
  return <Exercise key={attempt} {...exercise} attempt={attempt} onDone={onDone}/>
}

const views = {
  stock: [StockCount, '确认入库'],
  photo: [PhotoLight, '拍摄样片'],
  color: [ColorCalibrate, '复打小样并确认'],
  queues: [Queues, '开放两列入口'],
  coupon: [Coupon, '提交复核'],
  series: [Series, '确认交接'],
}

function Exercise({ kind, fields, review, attempt, onDone }) {
  const [values, update] = useState(() => resume(fields, attempt, readDraft()))
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const timer = useRef(null)
  const latest = useRef(values)
  const result = review(values)
  const [View, action] = views[kind]

  useEffect(() => {
    function save() {
      memory = { attempt, values: latest.current }
      try { sessionStorage.setItem(draftKey, JSON.stringify(memory)) } catch { /* 本页仍可继续 */ }
    }
    function onVisibility() {
      if (document.hidden) save()
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', save)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', save)
      timer.current?.()
      save()
    }
  }, [attempt])

  function change(key, value) {
    if (timer.current) return
    latest.current = { ...latest.current, [key]: value }
    update(latest.current)
    setError('')
  }

  function submit() {
    if (timer.current || !review(latest.current).pass) return
    setPending(true)
    setError('')
    timer.current = afterPlayTime(() => {
      // 外层仍会检查现场、任务下标与工时。拒绝提交时允许原地重试。
      if (!onDone || onDone() === false) {
        timer.current = null
        setPending(false)
        setError('提交未成功，请确认仍在现场后重试')
      }
    }, 700)
  }

  return <div className="wx-game wx-work">
    <View {...{ fields, values, result, change, pending }}/>
    <div className="wx-status" role="status" aria-atomic="true">
      {pending ? <div className="wx-banner">✓ 核对通过，正在提交…</div>
        : <div className={error ? 'wx-error' : result.pass ? 'wx-ready' : 'wx-note'}>{error || result.hint}</div>}
    </div>
    <div className="wx-actions">
      <button type="button" className="wx-exit" onClick={() => set({ panel: null })}>暂存退出</button>
      <button type="button" className="wx-primary" disabled={pending || !result.pass} onClick={submit}>
        {action}{kind === 'stock' && ' ' + result.count + ' 盒'}
      </button>
    </div>
  </div>
}

function Slider({ name, label, detail, controls, reading = '' }) {
  const { fields, values, change, pending } = controls
  const { min, max } = fields[name]
  const value = values[name]
  const adjust = step => <button type="button" disabled={pending || value + step < min || value + step > max}
    aria-label={label + (step > 0 ? '加一' : '减一')} onClick={() => change(name, value + step)}>
    {step > 0 ? '+' : '−'}
  </button>
  return <div className={'wx-slider wx-slider-' + name}>
    <div className="wx-reading"><b>{label}{reading}</b><span>{detail}</span></div>
    <div className="wx-track">
      {adjust(-1)}
      <input type="range" min={min} max={max} step={1} value={value} disabled={pending}
        aria-label={label} aria-valuetext={reading + ' ' + detail}
        onChange={e => change(name, e.currentTarget.valueAsNumber)}/>
      {adjust(1)}
    </div>
  </div>
}

const signed = n => n > 0 ? '+' + n : String(n)
function ColorCalibrate(controls) {
  const { values, result: { samples, diff, pass } } = controls
  const rgb = numbers => 'rgb(' + numbers.join(',') + ')'
  return <>
    <div className="wx-hint">拖动滑杆调整补偿，点 <b>− / +</b> 微调。色差 ≤ {tolerance} 即可复打。</div>
    <div className="wx-swatches">
      <div className="wx-swatch">
        <div className="wx-chip" style={{ background: rgb(channels.map(c => c.target)) }}/>
        <span>客户色卡</span>
      </div>
      <div className="wx-swatch">
        <div className={'wx-chip' + (pass ? ' wx-chip-pass' : '')} style={{ background: rgb(samples.map(c => c.value)) }}/>
        <span>印刷小样</span>
      </div>
    </div>
    <div className="wx-diff" role="status">
      色差 <b>{diff}</b> / 100 · {pass ? '✓ 达标' : '还需降低 ' + (diff - tolerance)}
      <div className="wx-diff-bar"><i style={{ width: (100 - diff) + '%' }}/></div>
    </div>
    {channels.map(({ key, name, target }, i) => {
      const { value, delta } = samples[i]
      const hint = delta === 0 ? '✓ 一致' : (delta > 0 ? '加 ' : '减 ') + Math.abs(delta)
      return <Slider key={key} name={key} controls={controls} label={name} reading={' ' + signed(values[key])}
        detail={'当前 ' + value + ' / 目标 ' + target + ' · ' + hint}/>
    })}
  </>
}

function PhotoLight(controls) {
  const { values: { angle, expo }, result } = controls
  const texture = Math.max(.15, Math.min(Math.abs(angle) / 60, 1)) * (expo > 80 ? .35 : 1)
  const lightX = Math.max(2, Math.min(98, 50 + angle * .9))
  return <>
    <div className="wx-hint">灯转向左或右 <b>{light.side.join('–')}°</b>，曝光调到 <b>{light.exposure.join('–')}</b>。</div>
    <div className="wx-stage" aria-hidden="true" style={{ filter: 'brightness(' + (.55 + expo * .009) + ')' }}>
      <div className="wx-light" style={{ left: lightX + '%' }}><span className="wx-light-bulb"/></div>
      <div className="wx-product">
        <div className="wx-fabric" style={{ '--tx': texture }}/>
        <div className="wx-shadow" style={{ transform: 'translateX(' + (-angle * .35) + 'px) skewX(' + (-angle * .4) + 'deg)' }}/>
      </div>
      <div className="wx-frame"/>
    </div>
    <Slider name="angle" label="灯光角度" controls={controls}
      detail={(angle < 0 ? '左 ' : angle > 0 ? '右 ' : '正面 ') + Math.abs(angle) + '° · ' + (result.side || '✓ 侧光')}/>
    <Slider name="expo" label="曝光" controls={controls} detail={expo + ' · ' + (result.exposure || '✓ 合适')}/>
  </>
}

function StockCount({ values, result, pending, change }) {
  return <>
    <div className="wx-hint">点按标有<b>「漏液」</b>的鲜奶盒退货。再点一次可以撤销。</div>
    <div className="wx-grid">
      {Array.from({ length: shipment.total }, (_, i) => {
        const bad = shipment.damaged.includes(i)
        const selected = !!values[i]
        return <button key={i} type="button" disabled={pending}
          className={'wx-carton' + (bad ? ' wx-carton-bad' : '') + (selected ? ' wx-carton-sel' : '')}
          onClick={() => change(i, selected ? 0 : 1)} aria-pressed={selected}
          aria-label={'第 ' + (i + 1) + ' 盒，' + (bad ? '漏液' : '完好') + (selected ? '，已隔离' : '')}>
          <span className="wx-carton-cap"/>
          <span className="wx-mark">{bad ? '漏液' : i + 1}</span>
          {selected && <span className="wx-carton-tag">退</span>}
        </button>
      })}
    </div>
    <div className="wx-count">退货 <b>{result.marked}</b> 盒 · 入库 <b>{result.count}</b> 盒</div>
  </>
}

function Choices({ label, name, options, controls }) {
  const { values, pending, change } = controls
  return <div className="wx-options" role="group" aria-label={label}>
    {options.map(([v, text]) => <button type="button" key={v} aria-pressed={values[name] === v}
      disabled={pending} onClick={() => change(name, v)}>{text}</button>)}
  </div>
}

function Queues(controls) {
  return <>
    <div className="wx-hint">已预约走<b>预约列</b>，未预约去<b>现场登记</b>。点按为每位来宾分流。</div>
    {visitors.map(({ ticket, lane }, i) => {
      const selected = controls.values[i]
      return <div className="wx-ticket" key={ticket}>
        <div>{ticket}<br/>{!selected ? '待分流' : selected === lane ? '✓ 已分流' : '↺ 改道'}</div>
        <Choices name={i} label={ticket} controls={controls} options={[[1, '预约列'], [2, '现场登记']]}/>
      </div>
    })}
  </>
}

function Coupon(controls) {
  const { fields, values: { reduction, due } } = controls
  const amount = n => n < 0 ? '待选' : '¥' + n
  return <>
    <div className="wx-hint">新人券满 {order.minimum} 减 {order.discount}。先选优惠金额，再核对应收。</div>
    <div className="wx-bill">¥{order.price} − {amount(reduction)} ＝ {amount(due)}</div>
    {['reduction', 'due'].map(name => {
      const label = name === 'reduction' ? '优惠金额' : '应收金额'
      return <div key={name}>
        <div className="wx-reading">{label}</div>
        <Choices {...{ name, controls, label }} options={fields[name].options.map(v => [v, amount(v)])}/>
      </div>
    })}
  </>
}

function Series(controls) {
  const { values: { sets, each }, result } = controls
  return <>
    <div className="wx-hint">交接单共 <b>{delivery.series} 个系列</b>，每系列 <b>{delivery.groups} 组图</b>。拖动滑杆核对总量。</div>
    <div className="wx-bill">{sets} 系列 × {each} 组 ＝ {result.total} 组</div>
    <Slider name="sets" label="系列数" detail={sets + ' 个系列'} controls={controls}/>
    <Slider name="each" label="每系列" detail={each + ' 组图'} controls={controls}/>
  </>
}
