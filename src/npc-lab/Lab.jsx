import React, {useEffect, useLayoutEffect, useRef, useState} from 'react'
import {createPortal} from 'react-dom'
import {getState, set, useSz} from '../sz3/store.js'
import {scopedKey} from '../sz3/life/profiles.js'
import {notebook as notes, roster, forget, hasCard} from './friends/book.js'
import {requestVisit, visitHost} from './friends/visit.js'
import {citizen, localReply} from './identity.js'
import {replyTo} from './contacts.js'
import {createLibrary} from './library.js'
import {ask} from './provider.js'
import NpcDialog from './NpcDialog.jsx'
import NpcLibrary from './NpcLibrary.jsx'
import NpcProvider from './NpcProvider.jsx'

const panelId = 'npc-lab'
const credentialKey = scopedKey('opensz-npc-credential-v1')

function Launcher({onOpen}) {
  const {panel,portrait} = useSz()
  if (panel || portrait) return null
  return <button type="button" className="szd-meet" aria-keyshortcuts="K" onClick={onOpen}>
    遇见 <kbd>K</kbd>
  </button>
}

function Sandbox({phoneOnly,initialId}) {
  const [listFirst,startWithList] = useState(true)
  const [library] = useState(() => createLibrary(scopedKey('opensz-npc-library-v1')))
  const [view,show] = useState(null)
  const [people,setPeople] = useState([])
  const [selected,select] = useState('0')
  const [config,configure] = useState(null)
  const [warning,warn] = useState('')
  const [current,setCurrent] = useState(() => notes.read('0'))
  const request = useRef(null)
  const active = useRef(null)
  const [revision,resetDialog] = useState(0)

  function pick(id) {
    warn('')
    select(id)
    active.current = notes.read(id)
    setCurrent(active.current)
  }
  function refresh(id) {
    if (!active.current || active.current!==current) return
    const next = roster()
    setPeople(next)
    if ((id!==null && id!==selected) || notes.read(selected)===current) return
    cancelVisit()
    const person = next.find(p=>p.id===selected)
    const replaced = !person || notes.read(selected).card!==current.card
    startWithList(replaced)
    pick((person||next[0]).id)
    // Discard old profile drafts, pending confirmations and message editors.
    resetDialog(n=>n+1)
    warn(replaced?'名片已变更，已返回通讯录。':'本机记录已变更，请核对后继续。')
  }
  function fresh() {
    if (getState().panel!==panelId || active.current!==current) return false
    if (current===notes.read(selected)) return true
    refresh(selected)
    return false
  }
  function choose(id) {
    const next=roster()
    setPeople(next)
    if(next.some(p=>p.id===id))return pick(id)
    // The row may have been removed before the queued storage event.
    startWithList(true)
    resetDialog(n=>n+1)
    pick(next[0].id)
    warn('名片已变更，已返回通讯录。')
  }
  useLayoutEffect(() => {
    if (!view || view==='setup') return
    const unsubscribe = notes.subscribe((id,external)=>{if(external) refresh(id)})
    const resume = () => refresh(null)
    window.addEventListener('pageshow',resume)
    window.addEventListener('focus',resume)
    fresh()
    return () => {
      unsubscribe()
      window.removeEventListener('pageshow',resume)
      window.removeEventListener('focus',resume)
    }
  },[view,selected,current])
  function update(delta,signal) {
    return notes.exclusive(localOnly=>{
      if (signal?.aborted || !fresh()) return false
      const saved = notes.update(selected,delta,current,localOnly)
      if (saved===null) {refresh(selected);return false}
      pick(selected)
      warn(saved ? '' : '本机存储不可用，修改仅在本页有效，原有本机记录可能未删除。')
      return true
    })
  }
  function remove() {
    return notes.exclusive(localOnly=>{
      if (!fresh() || !current.friend) return
      cancelVisit()
      const saved = forget(notes,selected,current,localOnly)
      if (saved===null) {refresh(selected);return}
      const next = roster()
      setPeople(next)
      pick(next[0].id)
      warn(saved ? '已移除游戏好友并清空本机记录。' : '存储不可用，本机原记录可能未删除。')
    })
  }
  function open(setup,id,list=false) {
    if (getState().panel === panelId || (!setup && getState().panel)) return
    window.dispatchEvent(new Event('sz-controls-release'))
    document.exitPointerLock?.()
    if (!setup) {
      const people = roster()
      const requested = people.find(p => p.id === id)
      setPeople(people)
      startWithList(list&&!requested)
      pick((requested || people[0]).id)
    }
    set({panel:panelId})
    show(setup ? 'setup' : 'chat')
  }
  function close() {
    cancelVisit()
    active.current = null
    setCurrent(notes.read('0'))
    setPeople([])
    show(null)
    window.dispatchEvent(new Event('sz-controls-release'))
    if (getState().panel === panelId) set({panel:null})
  }
  useEffect(() => {
    const settings = () => open(true)
    const meet = event => open(false,event.detail?.id,event.detail?.list)
    if(phoneOnly)open(false,initialId,true)
    window.addEventListener('sz-npc-meet',meet)
    window.addEventListener('sz-npc-settings',settings)
    return () => {
      window.removeEventListener('sz-npc-meet',meet)
      window.removeEventListener('sz-npc-settings',settings)
      request.current?.abort()
      active.current = null
      if (getState().panel === panelId) set({panel:null})
    }
  }, [phoneOnly])

  async function send(text) {
    if (request.current || !text.trim() || !fresh()) return false
    const controller = new AbortController()
    request.current = controller
    const person = citizen(selected)
    try {
      const answer = await replyTo(notes,selected,current,controller,({memory,relation,messages})=>config?.key
        ? ask({...config,person,text,memory,relation,history:messages,signal:controller.signal})
        : localReply(person,text,{turn:messages.length / 2,hour:Math.floor(getState().minute / 60) % 24,memory,relation}))
      if (!fresh() || controller.signal.aborted || answer===null) return false
      return await update({messages:[...current.messages,{role:'user',content:text},{role:'assistant',content:answer}]},controller.signal)
    } catch {
      if (!controller.signal.aborted) warn('对话未完成，请检查 AI 设置或切回离线模式。')
      return false
    } finally {
      if (request.current === controller) request.current = null
    }
  }

  function cancelVisit() {
    request.current?.abort()
    request.current = null
  }
  async function invite(confirmed) {
    if (request.current || !fresh() || !hasCard(notes,selected)) return 'cancelled'
    const controller = new AbortController()
    request.current = controller
    try {
      const result = await requestVisit({book:notes,id:selected,config,confirmed,signal:controller.signal})
      if (controller.signal.aborted || !fresh() || !hasCard(notes,selected)) {
        controller.abort()
        return 'cancelled'
      }
      if (result.status === 'accepted') {
        request.current = null
        close()
        window.dispatchEvent(new CustomEvent('sz-friend-arriving',{detail:result.detail}))
      }
      return result.status
    } catch {
      return controller.signal.aborted ? 'cancelled' : 'failed'
    } finally {
      if (request.current === controller) request.current = null
    }
  }

  const host = visitHost(config)
  const mode = host ? 'AI 对话 · ' + host : '离线对话'
  return createPortal(<>
    {!phoneOnly && !view && <Launcher onOpen={() => open(false)} />}
    {view && view !== 'setup' && <NpcDialog key={revision} people={people} selected={selected} {...current}
      subscribe={notes.subscribe}
      onSelect={choose} onUpdate={update} onSend={send} onClose={close} listFirst={listFirst}
      onRemove={remove} onInvite={invite} onCancelInvite={cancelVisit} providerHost={host}
      notice={<>{mode} · {warning || (config?.key ? '发送内容含近期对话和回忆' : '聊天和回忆仅在本机存档')} <button type="button"
        disabled={!!request.current} onClick={() => {if (!request.current) show('settings')}}>对话设置</button></>}
      onSettings={() => show('settings')} onShare={library.enabled ? () => show('library') : undefined} />}
    {(view === 'settings' || view === 'setup') && <NpcProvider storageKey={credentialKey} config={config}
      onApply={next => {configure(next.key ? next : null); warn('')}}
      onClose={() => view === 'setup' ? close() : show('chat')} />}
    {library.enabled && view === 'library' && <NpcLibrary library={library} selected={selected} onClose={() => show('chat')} />}
  </>,document.body)
}

export default function Lab({phoneOnly=false,initialId}) {
  return phoneOnly || new URLSearchParams(globalThis.location?.search).get('npc') === '1' ?
    <Sandbox phoneOnly={phoneOnly} initialId={initialId}/> : null
}
