import React, { useLayoutEffect, useRef, useState } from 'react'
import { seal, unlock, validKey, providerURL as destination } from './provider.js'
import './npcProvider.css'
import {useDialogViewport} from '../feedback/useDialogViewport.js'

function storageState(slot) {
  try {
    return localStorage.getItem(slot) === null ? 'empty' : 'saved'
  } catch {
    return 'blocked'
  }
}

const secretProps = {
  type: 'password', autoComplete: 'off', spellCheck: false, autoCapitalize: 'none',
  autoCorrect: 'off', onCopy: e => e.preventDefault(), onCut: e => e.preventDefault(),
}

export default function NpcProvider({ config, onApply, onClose, storageKey }) {
  const slot = storageKey || 'opensz:npc-lab:provider:v1'
  return <Settings key={slot} slot={slot} config={config || {}} onApply={onApply} onClose={onClose} />
}

function Settings({ config, onApply, onClose, slot }) {
  const dialog = useRef(null)
  useDialogViewport(dialog)
  const keyField = useRef(null)
  const passField = useRef(null)
  const heldKey = useRef('')
  const revision = useRef(0)
  const [endpoint, setEndpoint] = useState('')
  const [model, setModel] = useState('')
  const [hasKey, setHasKey] = useState(false)
  const [consent, setConsent] = useState(false)
  const [storage, setStorage] = useState(() => storageState(slot))
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  const url = destination(endpoint)
  const modelOK = Boolean(model.trim()) && model.length <= 200 && !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(model)
  const ready = Boolean(url && modelOK && hasKey)
  const saved = storage === 'saved'

  // Keep incoming and unlocked keys out of input values, JSX and storage metadata.
  function load(next) {
    keyField.current.value = ''
    passField.current.value = ''
    const key = next.key || ''
    const unsafe = !!key && (!validKey(key) || [next.endpoint, next.model, destination(next.endpoint || '')]
      .some(value => value?.includes(key)))
    heldKey.current = unsafe ? '' : key
    setHasKey(Boolean(heldKey.current))
    setEndpoint(unsafe ? '' : next.endpoint || '')
    setModel(unsafe ? '' : next.model || '')
    setConsent(false)
    setNotice(unsafe ? '密钥不符合要求或出现在其他字段，请重新填写。' : '')
    setConfirmDelete(false)
  }

  useLayoutEffect(() => {
    const el = dialog.current
    el.showModal()
    return () => {
      revision.current++
      heldKey.current = ''
      el.close()
    }
  }, [])

  useLayoutEffect(() => {
    revision.current++
    setBusy('')
    load({ endpoint: config.endpoint, model: config.model, key: config.key })
  }, [config.endpoint, config.model, config.key])

  function dismiss(next) {
    revision.current++
    heldKey.current = ''
    keyField.current.value = ''
    passField.current.value = ''
    if (next) onApply(next)
    onClose()
  }

  function editTarget(field, value) {
    load({ endpoint, model, [field]: value })
  }

  function draft() {
    const key = keyField.current.value || heldKey.current
    if (!ready || !validKey(key)) {
      setNotice('请核对地址、模型和 API Key。密钥需 8–4096 位可见英文字符、数字或符号。')
      return null
    }
    if ([endpoint, url, model].some(value => value.includes(key))) {
      setNotice('请从地址或模型名中移除密钥。')
      return null
    }
    return { key, endpoint, model }
  }

  function apply() {
    if (busy || !consent) return
    const next = draft()
    if (!next) return
    dismiss(next)
  }

  function disable() {
    dismiss({ key: '', endpoint: '', model: '' })
  }

  async function operate(action) {
    if (busy) return
    const saving = action === 'save'
    const next = saving ? draft() : null
    if (saving && !next) return
    const pass = passField.current.value
    if (Array.from(pass.trim()).length < 8 || pass.length > 1024) {
      setNotice('请输入至少 8 个字符的本机口令。')
      passField.current.focus()
      return
    }
    if (!globalThis.crypto?.subtle) {
      setNotice('本机加密需要 HTTPS 或本机安全环境。')
      return
    }
    if (saving && ([next.endpoint, url, next.model, next.key].some(value => value.includes(pass)) ||
        pass.includes(next.key))) {
      setNotice('请使用独立口令，勿与密钥、地址或模型名重复。')
      return
    }
    const id = ++revision.current
    passField.current.value = ''
    setConfirmDelete(false)
    setBusy(action)
    setNotice('')
    try {
      const raw = localStorage.getItem(slot)
      if (saving && (raw !== null) !== saved) {
        setStorage(storageState(slot))
        setNotice('本机副本已变化，请确认后再保存。')
        return
      }
      if (!saving && (!raw || raw.length > 32768)) throw new Error()
      const result = saving ? await seal(next, pass) : await unlock(JSON.parse(raw), pass)
      if (id !== revision.current) return
      if (localStorage.getItem(slot) !== raw) {
        setStorage(storageState(slot))
        setNotice('本机副本已变化，请重试。')
        return
      }
      if (saving) {
        localStorage.setItem(slot, JSON.stringify(result))
        setStorage('saved')
        setNotice('已加密保存到此浏览器。')
      } else {
        load(result)
        setNotice('已载入本机配置。请核对地址和模型，再授权应用。')
      }
    } catch {
      if (id !== revision.current) return
      setStorage(storageState(slot))
      setNotice(saving ? '保存失败，请检查密钥和浏览器存储权限。' : '无法解锁，请检查口令或重新保存。')
    } finally {
      if (id === revision.current) setBusy('')
    }
  }

  function remove() {
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    try {
      localStorage.removeItem(slot)
      setStorage('empty')
      setNotice('已删除本机副本。本页密钥未变。')
    } catch {
      setNotice('删除失败，请检查浏览器存储权限。')
    }
    passField.current.value = ''
    setConfirmDelete(false)
  }

  return (
    <dialog className="npc-provider" ref={dialog} aria-label="市民对话 AI 设置" lang="zh-CN"
      onCancel={e => { e.preventDefault(); dismiss() }}
      onKeyDown={e => e.stopPropagation()} onKeyUp={e => e.stopPropagation()}
      onWheel={e => e.stopPropagation()} onPointerUp={e => e.stopPropagation()}
      onClick={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()}>
      <header className="np-head">
        <div>
          <span className="np-status">{config.key ? '已启用 AI 对话' : '当前使用本地对话'}</span>
          <h2>市民对话设置</h2>
        </div>
        <button className="np-close" type="button" aria-label="关闭设置" onClick={() => dismiss()}>×</button>
      </header>

      <div className="np-body">
        <fieldset disabled={!!busy}>
          <label>服务地址
            <input type="url" dir="ltr" value={endpoint} autoComplete="off" spellCheck={false}
              autoCapitalize="none" placeholder="填写你信任的服务端点"
              onChange={e => editTarget('endpoint', e.target.value)} />
          </label>
          <p>使用 HTTPS，HTTP 仅限本机回环地址。请勿填写账号、口令、参数或锚点。</p>
          {endpoint && !url && <p className="np-warn">地址无效，请检查协议和路径。</p>}
          <div className="np-pair">
            <label>模型名称
              <input dir="ltr" value={model} autoComplete="off" spellCheck={false} autoCapitalize="none"
                placeholder="服务商提供的模型 ID" onChange={e => editTarget('model', e.target.value)} />
            </label>
            <label>API Key
              <input {...secretProps} ref={keyField} dir="ltr" disabled={!url || !modelOK}
                placeholder={hasKey ? '已载入，输入可替换' : '输入密钥'}
                onChange={e => {
                  heldKey.current = ''
                  setHasKey(validKey(e.target.value))
                  setNotice(e.target.value&&!validKey(e.target.value)?'密钥需 8–4096 位可见英文字符、数字或符号。':'')
                  setConsent(false)
                }} />
            </label>
          </div>
          {model && !modelOK && <p className="np-warn">请输入有效的模型名称，最多 200 个字符。</p>}
          <p>密钥默认仅留在本页内存。改动地址或模型会清空待应用的密钥。</p>
        </fieldset>

        <details onToggle={e => {
          if (!e.currentTarget.open) {
            passField.current.value = ''
            setConfirmDelete(false)
          }
        }}>
          <summary>本机加密副本 <span>{saved ? '已保存' : storage === 'blocked' ? '不可用' : '未保存'}</span></summary>
          <p>仅密钥加密，地址与模型明文保存在此浏览器。口令不保存，遗忘后无法找回。解锁会替换上方内容。</p>
          <fieldset disabled={!!busy}>
            <label>本机口令
              <input {...secretProps} ref={passField} maxLength={1024} placeholder="至少 8 个字符，使用独立口令" />
            </label>
            <div className="np-actions">
              {saved && <button type="button" onClick={() => operate('unlock')}>解锁并载入</button>}
              <button type="button" disabled={!ready} onClick={() => operate('save')}>
                {saved ? '加密覆盖' : '加密保存'}
              </button>
              {storage !== 'empty' && <button type="button" className="np-danger" onClick={remove}>
                {confirmDelete ? '确认删除副本' : '删除副本'}
              </button>}
              {confirmDelete && <button type="button" onClick={() => setConfirmDelete(false)}>取消</button>}
            </div>
          </fieldset>
        </details>

        <section className="np-review" aria-label="授权范围">
          <strong>对话发送至</strong>
          <bdi dir="ltr">{url || '请先填写有效的服务地址'}</bdi>
          {modelOK && <div className="np-model">模型 <bdi>{model}</bdi></div>}
          <p>对话时，服务方会收到用于认证的 API Key、模型名、角色指令与资料、关系、回忆、当前消息和最近最多 6 条消息。服务方可能留存内容或计费，请勿输入隐私信息。</p>
          <p>约见游戏好友会另行确认，发送虚构角色资料和固定邀请，不附带聊天、回忆或玩家位置。</p>
          <p>此授权只用于本页的 AI 对话和已确认的游戏邀请。关闭页面后自动恢复离线。</p>
          <label className="np-consent">
            <input type="checkbox" checked={consent} disabled={!ready || !!busy}
              onChange={e => setConsent(e.target.checked)} />
            我信任此端点，同意向它发送上述信息
          </label>
        </section>
      </div>

      <footer>
        <div role="status" aria-live="polite">{busy ? (busy === 'save' ? '正在加密…' : '正在解锁…') : notice}</div>
        <div className="np-actions">
          {config.key && <button type="button" className="np-danger" disabled={!!busy} onClick={disable}>
            停用并清空本页密钥
          </button>}
          <button type="button" onClick={() => dismiss()}>取消</button>
          <button type="button" className="np-apply" disabled={!!busy || !ready || !consent} onClick={apply}>
            应用设置
          </button>
        </div>
      </footer>
    </dialog>
  )
}
