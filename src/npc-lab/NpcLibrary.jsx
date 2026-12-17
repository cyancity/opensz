import React, {useLayoutEffect, useRef, useState} from 'react'
import {citizen, publicAnswers} from './identity.js'
import {regulars} from './contacts.js'
import {preview, readPublic, topics} from './library.js'
import './npcProvider.css'
import {useDialogViewport} from '../feedback/useDialogViewport.js'

export default function NpcLibrary({selected, library, onClose}) {
  const dialog = useRef(null)
  const picker = useRef(null)
  useDialogViewport(dialog)
  const [ids,setIds] = useState(regulars.includes(selected) ? [selected] : [])
  const [intent,setIntent] = useState('hello')
  const [variants,setVariants] = useState({})
  const [consent,setConsent] = useState(false)
  const [busy,setBusy] = useState(false)
  const [status,setStatus] = useState('')
  const [withdrawal,setWithdrawal] = useState(null)
  const [retryId,setRetryId] = useState(null)
  const entries = preview({ids,intent,variants})
  const batches = library.list()
  useLayoutEffect(() => {
    const el = dialog.current
    el.showModal()
    return () => el.close()
  }, [])
  function change() {
    setStatus('')
    setConsent(false)
    setWithdrawal(null)
    setRetryId(null)
  }
  async function run(action) {
    if (busy) return
    change()
    setBusy(true)
    try { setStatus(await action()) }
    catch (e) { setStatus(e.message) }
    finally { setBusy(false) }
  }
  function share() {
    run(async () => {
      const {added} = await library.share({ids,intent,variants},consent,retryId)
      if (!added) return '本批没有新增，重复或已撤回的回复不会再次写入。'
      return '本批已确认公开 ' + added + ' 条，重复内容已跳过。可在下方撤回。'
    })
  }
  function review(id,selection) {
    change()
    setRetryId(id)
    setIds(selection.ids)
    setIntent(selection.intent)
    setVariants(selection.variants)
    setStatus('请重新检查并勾选同意。原样共享会重试本批，改选后按新选择共享。')
    picker.current?.scrollIntoView({block:'start'})
  }
  function withdraw(id) {
    if (withdrawal !== id) { change(); setWithdrawal(id); return }
    run(async () => {
      const n = await library.withdraw(id)
      return n ? '已从本站撤回本批新增的 ' + n + ' 条回复。' : '本站没有本批可撤回的回复。'
    })
  }
  const stop = e => e.stopPropagation()
  return <dialog className="npc-provider szd-library" aria-label="街坊公共回复库" ref={dialog}
    onKeyDown={stop} onKeyUp={stop} onPointerDown={stop} onPointerUp={stop} onWheel={stop} onClick={stop}
    onCancel={e => {e.preventDefault(); if (!busy) onClose()}}>
    <header className="np-head">
      <div><span className="np-status">独立授权 · 本站</span><h2>街坊公共回复库</h2></div>
      <button type="button" className="np-close" aria-label="返回聊天" disabled={busy} onClick={onClose}>×</button>
    </header>
    <div className="np-body">
      <p>只向本站公开所选街坊编号、话题和下方预设回复。不会上传自由输入、私聊、关系、回忆、AI 生成内容或模型密钥。此处不会授权 AI 对话。</p>
      <fieldset disabled={busy} ref={picker}>
        <label>公开话题
          <select value={intent} onChange={e => {change(); setIntent(e.target.value); setVariants({})}}>
            {Object.entries(topics).map(([id,label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <div className="np-actions">
          <button type="button" onClick={() => {change(); setIds(regulars)}}>全选 8 位</button>
          <button type="button" onClick={() => {change(); setIds([])}}>清空选择</button>
        </div>
        <div className="szd-picker">
          {regulars.map(id => <button key={id} type="button" aria-pressed={ids.includes(id)}
            onClick={() => {change(); setIds(ids.includes(id) ? ids.filter(i => i !== id) : [...ids,id])}}>
            {ids.includes(id) ? '✓ ' : ''}{citizen(id).name}
          </button>)}
        </div>
        <strong>逐条预览 · {topics[intent]}</strong>
        {!entries.length && <p>请选择一位或多位固定街坊。</p>}
        {entries.map(({id,reply}) => {
          const p = citizen(id)
          const count = publicAnswers(p,intent).length
          return <div key={id} className="szd-preview">
            <div><strong>{p.name}</strong><p>{reply}</p></div>
            <div className="np-actions">
              {count > 1 && <button type="button" onClick={() => {
                change()
                setVariants({...variants,[id]:((variants[id] || 0) + 1) % count})
              }}>换一句</button>}
              <button type="button" onClick={() => run(async () => {
                const found = await readPublic(id,intent)
                return p.name + ' · ' + topics[intent] + ' · ' + (found.join(' ') || '尚无预设回复。')
              })}>查公共库</button>
            </div>
          </div>
        })}
        <p>「查公共库」只发送该街坊编号和话题。共享前会在本机保存随机撤回凭据，随本批发给本站核验。清除浏览器数据会丢失凭据。</p>
        <p>共享后他人可读取。撤回只移除本站本批新增内容，不影响他人的回复，无法收回已保存的副本。</p>
        <label className="np-consent">
          <input type="checkbox" disabled={!entries.length} checked={consent} onChange={e => setConsent(e.target.checked)} />
          我已逐条检查，同意公开以上 {entries.length} 条预设回复
        </label>
      </fieldset>
      {batches.length > 0 && <section className="np-review">
        <strong>本角色的共享批次 · 可撤回</strong>
        {batches.some(b => b.pending) && <p>待核实的回复可能已公开。可直接撤回，无需先重试。</p>}
        {batches.map(({id,added,at,intent:topic,pending,count,selection}) => <div className="szd-preview" key={id}>
          <span>{topics[topic]} · {pending ? '待核实，提交 ' + count : '已新增 ' + added} 条<br/>{new Date(at).toLocaleString('zh-CN')}</span>
          <div className="np-actions">
            {selection && <button type="button" disabled={busy} onClick={() => review(id,selection)}>重新预览</button>}
            <button type="button" className="np-danger" disabled={busy} onClick={() => withdraw(id)}>
              {withdrawal === id ? '确认撤回本批' : '撤回'}
            </button>
          </div>
        </div>)}
      </section>}
    </div>
    <footer>
      <div role="status">{busy ? '正在联系本站公共库…' : status}</div>
      <div className="np-actions">
        <button type="button" disabled={busy} onClick={onClose}>返回聊天</button>
        <button type="button" className="np-apply" disabled={busy || !consent || !entries.length} onClick={share}>
          {retryId ? '重试共享' : '共享'} {entries.length} 条
        </button>
      </div>
    </footer>
  </dialog>
}
