import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {circle} from './runtime.js'
import {label} from './presence.js'
import {observeMessages} from './visibleMessages.js'
import {inVisibleViewport,useReveal} from './reveal.js'

function Headset({active}){
  return <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="8.5" y="2" width="7" height="13" rx="3.5" fill={active?'currentColor':'none'}/>
    <path d="M5 11a7 7 0 0 0 14 0M12 18v4m-3 0h6"/>
  </svg>
}
// Do not start capture if a photo, a drawer or another overlay would
// obscure the speaking indicator. On the sheet the mic may be scrolled
// offscreen, so a keyboard press also needs a visible control.
export function visibleMic(doc=document){
  if(doc.hidden||doc.body.classList.contains('photo-mode'))return false
  const el=doc.querySelector('.meet-mic')
  if(!el||el.disabled||!el.getClientRects().length)return false
  const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2
  return inVisibleViewport(doc,x,y)&&el.contains(doc.elementFromPoint(x,y))
}
export function HoldToTalk({voice,compact=false}){
  const press=useRef(null)
  function stop(){
    if(press.current===null)return
    press.current=null
    circle.chat.release()
  }
  useEffect(()=>{
    function blur(){stop()}
    window.addEventListener('blur',blur)
    return ()=>{window.removeEventListener('blur',blur);stop()}
  },[])
  const {active,pending}=voice
  return <button type="button" className="meet-mic" data-mic={active?'live':pending?'ask':'off'}
    aria-label="按住说话" aria-pressed={active} aria-keyshortcuts="`"
    onContextMenu={e=>e.preventDefault()} onLostPointerCapture={stop} onBlur={stop}
    onPointerDown={e=>{
      e.preventDefault()
      if(e.button!==0||press.current!==null||!visibleMic())return
      e.currentTarget.setPointerCapture(e.pointerId)
      press.current=e.pointerId
      circle.chat.press()
    }}
    onPointerCancel={stop} onPointerUp={e=>{if(e.pointerId===press.current)stop()}}
    onKeyDown={e=>{
      if(!['Space','Enter'].includes(e.code)||e.repeat||press.current!==null||!visibleMic())return
      e.preventDefault()
      press.current=e.code
      circle.chat.press()
    }}
    onKeyUp={e=>{if(e.code===press.current)stop()}}>
    <Headset active={active}/>{!compact&&(active?'松开结束':pending?'请求授权':'按住说话')}
  </button>
}

function Chat({voice}){
  const [text,write]=useState(''),[warning,warn]=useState('')
  const log=useRef(null),tail=useRef(0),follow=useRef(true)
  useLayoutEffect(()=>{
    const view=log.current,last=voice.log.at(-1)
    if(!last){follow.current=true;return}
    // A read receipt or an expiry must not drag a reader back to the bottom.
    if(view&&last.id>tail.current&&(follow.current||last.mine))view.scrollTop=view.scrollHeight
    tail.current=Math.max(tail.current,last.id)
  },[voice.log])
  useEffect(()=>{
    if(voice.unread)return observeMessages(log.current,circle.chat.seen)
  },[voice.log,voice.unread])
  useEffect(()=>{
    function visible(){
      if(document.hidden){write('');warn('')}
    }
    document.addEventListener('visibilitychange',visible)
    visible()
    return ()=>document.removeEventListener('visibilitychange',visible)
  },[])
  function send(e){
    e.preventDefault()
    if(!text.trim())return
    if(!circle.chat.say(text))return warn('未送出，请稍候重试。')
    write('')
    warn('')
    e.currentTarget.querySelector('input')?.blur()
  }
  const muted=voice.muted
  return <>
    <div role="log" ref={log} className="meet-chat" aria-label="这次私聊" onScroll={e=>{
      const view=e.currentTarget
      follow.current=view.scrollHeight-view.clientHeight-view.scrollTop<=4
    }}>
      {!voice.log.length&&<p>聊点什么吧。消息读后 18 秒消失，未读最长 45 秒。切到后台会清空记录。</p>}
      {voice.log.map(r=><p key={r.id} className="meet-line" data-mine={r.mine}
        data-unread={r.read?undefined:r.id}><bdi>{r.text}</bdi></p>)}
    </div>
    <form className="meet-row" onSubmit={send}>
      <input type="text" autoComplete="off" spellCheck={false} maxLength={140} aria-label="临时消息"
        value={text} onChange={e=>write(e.target.value)} placeholder="写给同行的朋友…"
        onKeyDown={e=>{if(e.key==='Enter'&&(e.nativeEvent.isComposing||e.keyCode===229))e.preventDefault()}}/>
      <button type="submit" disabled={!text.trim()} className="meet-major">发送</button>
    </form>
    <div className="meet-row meet-speaker">
      <HoldToTalk voice={voice}/>
      <button aria-pressed={muted} onClick={circle.chat.mute}>{muted?'恢复声音':'静音对方'}</button>
      {voice.blocked&&!muted&&<button onClick={circle.chat.speak}>启用声音</button>}
    </div>
    {warning&&<p role="alert">{warning}</p>}
    {!!voice.micError&&!voice.pending&&<p role="status">麦克风未开启。可以点上方短语、打字，或检查权限后重新按住。</p>}
  </>
}

export default function Talk({m}){
  const peer=m.people.find(p=>p.id===m.partner)
  const ref=useReveal(m.chat==='incoming'?'incoming':'',m.partner)
  if(!peer||!m.chat)return null
  const live=m.chat==='live'
  const incoming=m.chat==='incoming'
  return <section className="meet-talk" ref={ref}>
    <h3>{incoming?'私聊邀请':live?'私聊':'正在连线'} · {label(peer)}</h3>
    {live&&<Chat key={m.partner} voice={m.voice}/>}
    {incoming&&<p>接受后你们可以发送临时消息和语音。直连可能向对方显示网络地址。按住说话才会请求麦克风。</p>}
    <small>仅你们两人可见，游戏不保存。对方仍可能截屏或录音。</small>
    {m.mode==='room'&&<div className="meet-row" data-reveal-actions="">
      {incoming&&<button className="meet-major" onClick={()=>circle.callPeer(peer.id,'allow')}>接受私聊</button>}
      <button onClick={()=>circle.callPeer(peer.id,incoming?'deny':'end')}>{incoming?'婉拒':live?'结束私聊':'取消呼叫'}</button>
    </div>}
  </section>
}
