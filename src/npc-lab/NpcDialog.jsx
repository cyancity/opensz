import React, { useLayoutEffect, useRef, useState } from 'react'
import { relationships } from './contacts.js'
import {npcSpeech} from './speech.js'
import {voiceClip} from './voices/mandarin.js'
import {hasRecording} from './voices/lines.js'
import Remembered from './friends/keepsake/Remembered.jsx'
import Visit from './friends/Visit.jsx'
import {dialogKey,messageKey,modified} from './friends/keys.js'
import './npcDialog.css'
import {useDialogViewport} from '../feedback/useDialogViewport.js'

const paths = {
  search: 'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM16 16l6 6',
  settings: 'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  back: 'M15 5l-7 7 7 7',
  next: 'M9 6l6 6-6 6',
  close: 'M6 6l12 12M6 18 18 6',
  share: 'M12 15V3m-5 5 5-5 5 5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7',
  send: 'M12 20V4m-7 7 7-7 7 7',
  pin: 'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
}

function Icon({ name }) {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>
}

function Avatar({ person }) {
  const hue = (person.name.charCodeAt(0) * 37 + person.id.charCodeAt(0) * 19) % 360
  return <span className="szd-avatar" style={{ '--hue': hue }} aria-hidden="true">{person.name[0]}</span>
}

function Introduction({ person }) {
  return <div className="szd-intro">
    <svg aria-hidden="true" viewBox="0 0 320 94" fill="none">
      <circle cx="203" cy="33" r="24" fill="#ffd5a4" />
      <path fill="#dbefe9" d="M0 86Q40 52 82 68T169 64T235 65T320 86Z" />
      <g stroke="#699d97" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round">
        <path d="M12 86h296M38 86V64h16v22m5 0V41l17-6v51m6 0V57h12v29m7 0 6-57 6-24 6 24 6 57m-12-57v57m19 0V47h12v39m90 0V52h14v34m5 0V37q19 14 19 49m7 0V63h9v23" />
        <path fill="#aad9cb" d="M150 58q41 14 79 0l-9 10q-31 9-61 0Z" />
        <path d="M163 70v16m52-16v16m-38 0V73h24v13m-12-12v12M137 20l5 3 5-4m9 12 4 2 4-3" />
      </g>
    </svg>
    <h3>{person.name}</h3>
    <span>{person.role} · {person.shift}</span>
    <span><Icon name="pin" />{person.place}</span>
    {person.friend&&<p className="szd-friend-welcome">已交换游戏名片，随时可以在这里续聊。</p>}
  </div>
}

function Profile({ person, relation, memory, onUpdate, hasChat, onRemove, done }) {
  const [label, setLabel] = useState(relation)
  const [note, setNote] = useState(memory)
  const [confirm, setConfirm] = useState('')

  function apply() {
    onUpdate({relation:label,memory:note.trim()})
    done()
  }
  function clear(key) {
    if (confirm !== key) return setConfirm(key)
    if (key === 'friend') {
      onRemove()
      done()
      return
    }
    onUpdate(key === 'memory' ? {memory:''} : {messages:[]})
    if (key === 'memory') setNote('')
    setConfirm('')
  }

  return <div className="szd-profile">
    <h3>人物资料</h3>
    {person.friend&&<Remembered id={person.id}/>}
    <p>{person.traits}。{person.shift}，常在{person.place}。</p>
    <fieldset>
      <legend>关系备注</legend>
      {relationships.map(value => <button type="button" key={value} aria-pressed={label === value}
        onClick={() => setLabel(value)}>{value}</button>)}
    </fieldset>
    {!person.friend&&<p>改备注不会交换名片。街上遇见 NPC 时，选择「交朋友」即可加入游戏好友。</p>}
    <label>共同回忆 <small>{note.length} / 160</small>
      <textarea rows={4} maxLength={160} value={note}
        placeholder="比如，上次聊过天台咖啡和摄影" onChange={e => setNote(e.target.value)} />
    </label>
    <p>最近 48 条消息和回忆在此浏览器按角色明文保存。启用 AI 后会发送聊天背景，请勿填写隐私信息。</p>
    <div className="szd-erase">
      {memory && <button type="button" onClick={() => clear('memory')}>{confirm === 'memory' ? '确认删除回忆' : '删除回忆'}</button>}
      {hasChat && <button type="button" onClick={() => clear('messages')}>{confirm === 'messages' ? '确认删除聊天' : '删除聊天'}</button>}
      {person.friend && onRemove && <button type="button" data-npc-forget="" onClick={() => clear('friend')}>
        {confirm === 'friend' ? '确认移除并清空聊天与回忆' : '移除好友并清空记录'}
      </button>}
      {confirm && <button type="button" onClick={() => setConfirm('')}>取消删除</button>}
    </div>
    <div className="szd-actions">
      <button type="button" onClick={done}>取消</button>
      <button type="button" className="szd-primary" onClick={apply}>完成</button>
    </div>
  </div>
}

function Conversation({ person, messages, busy, draft, setDraft, onSend, memory, sending, setSending }) {
  const log = useRef(null)
  const input = useRef(null)
  const [failed, setFailed] = useState(false)
  const waiting = busy || sending
  useLayoutEffect(()=>()=>npcSpeech.stop(),[person.id])
  const [speechNote,tell]=useState('')
  const last = messages[messages.length - 1]
  const topics = [messages.length ? '谢谢你！' : '你好呀！', '你平时做什么？',
    memory ? '还记得上次聊过什么吗？' : '最近的地铁站怎么走？']

  useLayoutEffect(() => {
    log.current.scrollTop = log.current.scrollHeight
  }, [messages.length, last?.content, waiting])

  useLayoutEffect(() => {
    input.current.style.height = 'auto'
    input.current.style.height = input.current.scrollHeight + 'px'
  }, [draft])

  async function send() {
    const text = draft.trim()
    if (!text || waiting || !onSend) return
    setFailed(false)
    setSending(true)
    input.current.focus()
    try {
      const result = await onSend(text)
      if (result === false) setFailed(true)
      else setDraft('')
    } catch {
      setFailed(true)
    } finally {
      setSending(false)
    }
  }

  return <>
    <div className="szd-log" role="log" aria-label={person.name + '的聊天记录'} tabIndex={0} ref={log}>
      {!messages.length && <Introduction person={person} />}
      {messages.map(({ role, content }, index) => {
        if (role !== 'user' && role !== 'assistant') return null
        const mine = role === 'user'
        return <div key={index} className={mine ? 'szd-row szd-mine' : 'szd-row'}>
          {!mine && <Avatar person={person} />}
          <div className="szd-bubble" dir="auto">
            <span className="szd-sr">{mine ? '我' : person.name}说，</span>{content}
          </div>
          {!mine&&content.length<=56&&<button type="button" className="szd-read" aria-label="朗读这条回复"
            title={hasRecording(person.id,content)?'播放普通话录音':'仅用本机语音朗读'} onClick={()=>{
              const ok=npcSpeech.begin(person,voiceClip)(content)
              tell(ok?'':'请检查人声和本机中文语音，或稍后重试。')
            }}>
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"
              stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <path d="M3 9h4l5-4v14l-5-4H3ZM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>
            </svg>
          </button>}
        </div>
      })}
      {speechNote&&<div className="szd-typing" role="status">{speechNote}</div>}
      {waiting && <div className="szd-typing">对方正在输入<span>•••</span></div>}
    </div>
    <div className="szd-compose">
      {failed && <div className="szd-error" role="alert">未能发送，请重试。</div>}
      {!draft && !waiting && <div className="szd-topics" aria-label="常用语">
        {topics.map(text => <button key={text} type="button" onClick={() => {
          setDraft(text)
          input.current.focus()
        }}>{text}</button>)}
      </div>}
      <div className="szd-input">
        <textarea ref={input} aria-label="消息" rows={1} maxLength={320} readOnly={sending}
          value={draft} onChange={e => { setDraft(e.target.value); setFailed(false) }}
          onKeyDown={e => messageKey(e, send)} placeholder={'给' + person.name + '发消息…'} />
        {draft.length >= 280 && <small>{draft.length}/320</small>}
        <button className="szd-primary" type="button" aria-label="发送" title="发送"
          disabled={!draft.trim() || waiting || !onSend} onClick={send}><Icon name="send" /></button>
      </div>
    </div>
  </>
}

export default function NpcDialog({
  people = [], selected, onSelect, messages = [], onSend, onClose, onSettings, onShare,
  busy = false, notice, relation = '', memory = '', onUpdate, listFirst = false,
  onRemove, onInvite, onCancelInvite, providerHost = '', subscribe, card,
}) {
  const [sending, setSending] = useState(false)
  const [query, setQuery] = useState('')
  const [listOpen, setListOpen] = useState(listFirst)
  const [friendsOnly, filterFriends] = useState(false)
  const [visitId, setVisit] = useState(null)
  const [profileId, setProfileId] = useState(null)
  const [drafts, setDrafts] = useState(() => new Map())
  // A deleted contact may have an unsent draft while a different chat is
  // open. Never deliver that draft to a later owner of the same number.
  useLayoutEffect(()=>subscribe?.((id,external)=>{
    if (!external) return
    setDrafts(previous=>{
      if (id===null) return new Map()
      if (!previous.has(id)) return previous
      const next=new Map(previous)
      next.delete(id)
      return next
    })
  }),[subscribe])
  const person = people.find(p => p.id === selected)
  const term = query.trim()
  const friends = people.filter(p=>p.friend)
  const source = friendsOnly ? friends : people
  const matches = term ? source.filter(p => [p.name, p.place, p.role].some(s => s.includes(term))) : source
  const editing = !!person && profileId === selected
  const visiting = !!person?.friend && visitId === selected
  const header = useRef(null)
  const search = useRef(null)
  const overlay = useRef(null)
  useDialogViewport(overlay)

  function setDraft(value) {
    setDrafts(previous => {
      const next = new Map(previous)
      if (value) next.set(selected, {value,card})
      else next.delete(selected)
      return next
    })
  }

  function endVisit(){
    if (sending) onCancelInvite?.()
    setSending(false)
    setVisit(null)
  }
  function removeFriend(){
    setDraft('')
    filterFriends(false)
    setQuery('')
    onRemove()
    setListOpen(true)
  }
  function select(id) {
    if (busy || sending) return
    setVisit(null)
    setProfileId(null)
    setListOpen(false)
    if (id !== selected) onSelect?.(id)
  }

  useLayoutEffect(() => {
    if (visiting) return
    const current = overlay.current?.querySelector('.szd-results [aria-current=true]')
    const target = person && !listOpen ? header.current : current || search.current
    target?.focus({preventScroll:true})
    if (listOpen) current?.scrollIntoView({block:'nearest'})
  }, [selected, listOpen, editing, visiting, !!person])

  function keyboard(e) {
    e.stopPropagation()
    if (modified(e)) return
    if (dialogKey(e)) return
    if (e.key === 'Enter' && e.repeat) {
      e.preventDefault()
      return
    }
    if (e.key === 'Enter' && e.target === search.current && matches.length) {
      e.preventDefault()
      select(matches[0].id)
      return
    }
    if (e.key === 'Tab') {
      const controls = Array.from(e.currentTarget.querySelectorAll(
        'button:enabled, input, textarea, [tabindex="0"]'
      )).filter(node => node.getClientRects().length)
      const first = controls[0]
      const last = controls[controls.length - 1]
      if (e.target === (e.shiftKey ? first : last)) {
        e.preventDefault()
        const target = e.shiftKey ? last : first
        target.focus()
      }
      return
    }
    if (e.key !== 'Escape' || e.defaultPrevented || e.repeat) return
    e.preventDefault()
    if (visiting) endVisit()
    else if (editing) setProfileId(null)
    else if (e.target === search.current && query) setQuery('')
    else onClose?.()
  }

  const close = <button type="button" className="szd-close" onClick={() => onClose?.()}>
    <Icon name="close" />关闭
  </button>

  const stop = e => e.stopPropagation()
  return <div ref={overlay} className="szd-overlay" onKeyDown={keyboard} onKeyUp={stop}
    onWheel={stop} onPointerDown={stop} onPointerUp={stop} onClick={stop}>
    <section className="szd" role="dialog" aria-modal="true" aria-label="深圳街坊聊天" data-list={!person || listOpen}>
      <aside className="szd-contacts" aria-label="街坊列表">
        <div className="szd-bar">
          <h2>深圳街坊</h2>
          <button type="button" aria-label="AI 对话设置" title="AI 对话设置" disabled={!onSettings || busy || sending}
            onClick={() => onSettings()}><Icon name="settings" /></button>
          {close}
        </div>
        <label className="szd-search">
          <Icon name="search" />
          <input type="search" ref={search} value={query} aria-label="搜索街坊"
            placeholder="姓名、职业或地点" onChange={e => setQuery(e.target.value)} />
        </label>
        <div className="szd-contact-tabs" role="group" aria-label="联系人分类">
          <button type="button" aria-pressed={!friendsOnly} onClick={()=>filterFriends(false)}>全部</button>
          <button type="button" aria-pressed={friendsOnly} onClick={()=>filterFriends(true)}>游戏好友 {friends.length}</button>
        </div>
        <div className="szd-results">
          {!friends.length&&!term&&<p className="szd-empty-help">走近街坊，按 E 或点「对话」，选择「交朋友」交换游戏名片。</p>}
          {matches.map(p => <button key={p.id} type="button" aria-current={p.id === selected}
            data-npc-friend={p.friend?'yes':'no'} disabled={busy || sending} onClick={() => select(p.id)}>
            <Avatar person={p} />
            <span className="szd-person">
              <strong>{p.name}<small>{p.role}</small></strong>
              <span>{p.friend && <i>好友 · </i>}{drafts.has(p.id) && p.id !== selected && <b>[草稿] </b>}{p.distance != null ? '附近 · ' + p.distance.toFixed(1) + ' 米' : p.place}</span>
            </span>
          </button>)}
          {!matches.length && (term || !people.length) && <p>{people.length ? '没有找到匹配的街坊' : '暂无街坊'}</p>}
        </div>
      </aside>
      <div className="szd-chat">
        <div className="szd-bar">
          {person && <>
            <button type="button" className="szd-back" aria-label={editing || visiting ? '返回聊天' : '街坊列表'}
              onClick={() => visiting ? endVisit() : editing ? setProfileId(null) : setListOpen(true)}><Icon name="back" /></button>
            <button type="button" className="szd-title" ref={header} aria-expanded={editing}
              disabled={busy || sending}
              aria-label={person.name + (editing || visiting ? '，返回聊天' : '，查看资料与回忆')}
              onClick={() => { if(visiting)return endVisit(); setListOpen(false); setProfileId(editing ? null : selected) }}>
              <Avatar person={person} />
              <span className="szd-person">
                <strong>{person.name}<Icon name="next" /></strong>
                <span>{person.friend?'游戏好友':relation || '初识'} · {editing || visiting ? '返回聊天' : '资料与回忆'}</span>
              </span>
            </button>
            {person.friend && !visiting && !editing && onInvite &&
              <button type="button" className="szd-visit-button" data-npc-invite="open" disabled={busy || sending}
                onClick={()=>{setListOpen(false);setVisit(selected)}}>约见</button>}
            {onShare && !person.friend && <button type="button" disabled={busy || sending} onClick={onShare}>
              <Icon name="share" />公共库
            </button>}
          </>}
          {close}
        </div>
        {notice && !visiting && <div role="status" className="szd-notice">{notice}</div>}
        {!person ? <div className="szd-empty">选择一位街坊聊聊</div> : visiting ?
          <Visit key={selected} person={person} host={providerHost} onConfirm={onInvite}
            onSettings={onSettings} onBack={endVisit} onClose={onClose} busy={sending} setBusy={setSending}/> : editing ?
          <Profile key={selected} person={person} relation={relation || '初识'} memory={memory || ''}
            onUpdate={onUpdate} hasChat={!!messages.length} onRemove={onRemove?removeFriend:null} done={() => setProfileId(null)} /> :
          <Conversation key={selected} person={person} messages={messages} busy={busy} memory={memory}
            sending={sending} setSending={setSending}
            draft={drafts.get(selected)?.card===card ? drafts.get(selected)?.value || '' : ''}
            setDraft={setDraft} onSend={onSend} />}
      </div>
    </section>
  </div>
}
