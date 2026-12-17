import {useEffect,useState} from 'react'
import {circle} from './runtime.js'
import {label,phrases} from './presence.js'
import {Clock,SendCode} from './Invite.jsx'
import Relative from './Relative.jsx'
import Choice from './choice/Choice.jsx'
import {AfterOuting} from './choice/AfterOuting.jsx'
import StreetPhoto from './portrait/StreetPhoto.jsx'
import Listen from './Listen.jsx'
import Talk from './Talk.jsx'
import {useReveal} from './reveal.js'

function Member({peer,m,roof,close}){
  const [ask,check]=useState('')
  const host=m.id===m.host&&m.mode==='room'
  function change(value){
    circle.setHidden(peer.id,value)
    check('')
  }
  return <li className="meet-person" data-peer-hidden={!!peer.hidden}>
    <span className="meet-avatar" aria-hidden="true" style={{'--meet-tint':(peer.name*47)%360}}>{label(peer).slice(0,1)}</span>
    <span className="meet-member"><b>{label(peer)}</b>
      {peer.id===m.host&&m.mode==='room'&&<small>房主</small>}
      {peer.hidden?<small>本机已隐藏</small>:!ask&&<Relative {...{peer,roof,close}}/>}
    </span>
    {!peer.hidden&&!ask&&circle.canCall&&peer.online&&m.mode==='room'&&!m.chat&&
      <button aria-describedby="meet-call-notice" onClick={()=>circle.callPeer(peer.id,'ask')}>私聊</button>}
    {!ask&&(peer.hidden?
      <button data-safe="restore" aria-label={'恢复显示 '+label(peer)} onClick={()=>change(false)}>恢复显示</button>:
      <button data-safe="hide" aria-label={'暂时隐藏 '+label(peer)} onClick={()=>check('hide')}>隐藏</button>)}
    {host&&ask!=='hide'&&<>
      {ask==='kick'&&<button className="meet-end" onClick={()=>circle.command('kick',{id:peer.id})}>确认移出</button>}
      <button aria-label={ask?'取消移出':'移出 '+label(peer)} onClick={()=>check(ask?'':'kick')}>{ask?'取消':'⋯'}</button>
    </>}
    {ask==='hide'&&<div className="meet-hide-review">
      <p>只在本机隐藏这位朋友的角色和气泡，停止私聊、同听、翻卡、同车和合影邀请。{m.mode==='direct'?'恢复显示后，私聊和声音仍关闭。':''}</p>
      <small>对方仍能看到你{m.mode==='room'?'和你发的房间短语':''}。可随时恢复，离开同行后自动清除。</small>
      <div className="meet-row">
        <button data-safe="cancel" onClick={()=>check('')}>取消</button>
        <button data-safe="confirm" className="meet-major" onClick={()=>change(true)}>仅本机隐藏</button>
      </div>
    </div>}
  </li>
}

function PhraseIcon({i}){
  const paths=[
    'M4 13v-2q0-2 2-1l2 2V6a1.5 1.5 0 0 1 3 0v4-6a1.5 1.5 0 0 1 3 0v6-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v6a7 7 0 0 1-7 7c-4 0-6-3-9-8Z',
    'M12 21S5 14 5 9a7 7 0 0 1 14 0c0 5-7 12-7 12Zm3-12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
    'M5 13C1 9 5 2 8 3c3 1 2 6 1 10H5Zm0 3h4v1a2 2 0 0 1-4 0v-1Zm14 0c4-4 0-11-3-10-3 1-2 6-1 10h4Zm0 3h-4v1a2 2 0 0 0 4 0v-1Z',
    'M5 7h3l1.5-3h5L16 7h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Zm11 6a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  ]
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeLinejoin="round" strokeLinecap="round" strokeWidth="1.65" aria-hidden="true">
    <path d={paths[i]}/>
  </svg>
}

function Ping({close,room,hidden}){
  const [limit,hint]=useState(false)
  const [more,toggle]=useState(false)
  useEffect(()=>{
    if(!limit)return
    const id=setTimeout(()=>hint(false),960)
    return ()=>clearTimeout(id)
  },[limit])
  function choose(i){
    if(circle.sendPing(i))close()
    else hint(true)
  }
  return <section className="meet-phrases">
    <h3>{room?'发给房内所有人':'发给同行的朋友'}<button onClick={()=>toggle(!more)} aria-expanded={more}>{more?'收起':'更多短语'}</button></h3>
    {room&&hidden&&<small>本机已隐藏的成员也能收到这些短语。</small>}
    <div className="meet-cards">
      {phrases.slice(0,more?16:4).map((p,i)=><button key={p} onClick={()=>choose(i)}>
        {i<4&&<PhraseIcon i={i}/>}{p}
      </button>)}
    </div>
    {limit&&<p role="status">稍等一下再说。</p>}
  </section>
}

function Host({m,roof}){
  const [expand,show]=useState(false)
  const joined=m.people.some(person=>person.id!==m.id)
  useEffect(()=>{if(!joined)show(false)},[joined])
  const first=m.pending[0]
  const request=useReveal(first?'incoming':'',first?.id)
  return <>
    {m.pending.map(p=><section key={p.id} className="meet-request" ref={p===first?request:null}>
      <strong>{label(p)} 想要加入</strong>
      <small>申请剩余 <Clock expiry={p.expiresAt}/></small>
      <div className="meet-row" data-reveal-actions="">
        <button className="meet-major" onClick={()=>circle.command('allow',p)}>同意加入</button>
        <button onClick={()=>circle.command('deny',p)}>婉拒</button>
      </div>
    </section>)}
    {!m.invite&&m.stage==='live'&&<section className="meet-next">
      <small>邀请已过期。生成新邀请后，旧链接不能再用。</small>
      <button className="meet-wide" onClick={()=>circle.command('refresh')}>生成新邀请</button>
    </section>}
    {!!m.invite&&<section className="meet-next">
      {joined?<button className="meet-next-toggle" aria-expanded={expand}
        onClick={()=>show(!expand)}>邀请下一位朋友<span aria-hidden="true">{expand?'−':'＋'}</span></button>:
        <h3>邀请下一位朋友 <Clock expiry={m.expiry}/></h3>}
      {(!joined||expand)&&<>
        {joined&&<small>邀请有效期剩余 <Clock expiry={m.expiry}/></small>}
        <SendCode m={m} roof={roof}/>
        <small>每人一份，只可用一次。换新后，正在等待确认的申请也会失效。</small>
        <button className="meet-light" onClick={()=>circle.command('refresh')}>撤销并换新</button>
      </>}
    </section>}
  </>
}

export default function Company({m,roof,close,go}){
  const [confirm,ask]=useState(null)
  const others=m.people.filter(p=>p.id!==m.id)
  const room=m.mode==='room'
  const host=room&&m.host===m.id
  const current=others.find(p=>p.id===m.partner)
  const partner=label(current)
  const visible=others.some(p=>p.online&&!p.hidden)
  return <>
    {host&&<Host {...{m,roof}}/>}
    {room&&visible&&!m.chat&&circle.canCall&&<small id="meet-call-notice" className="meet-reach">
      {circle.relayOnly?'本房私聊仅通过中继服务器连接。':'私聊直连时，双方可能看到对方的网络地址。'}
    </small>}
    {!!others.length&&<ul className="meet-list">
      {others.map(peer=><Member key={peer.id} {...{m,peer,roof,close}}/>)}
    </ul>}
    {room&&!m.chat&&(visible||!others.length)&&<small className="meet-reach">{circle.canCall?
      (others.length?'选一位朋友私聊，可一起听歌、翻卡。':'朋友加入后，可申请私聊、同听和翻卡。'):
      '本房支持快捷短语。私聊、同听和翻卡请用双人直连。'}</small>}
    {!room&&visible&&m.talkGate&&<section className="meet-request">
      <strong>现在只看得到彼此的角色</strong>
      <small>恢复私聊后可接收新消息和对方声音，保留之前的静音设置。按住说话才会开启麦克风。</small>
      <button type="button" data-safe="chat" className="meet-major" disabled={m.talkGate==='waiting'}
        onClick={()=>circle.resumeTalk()}>{m.talkGate==='waiting'?'正在连接…':'恢复私聊'}</button>
    </section>}
    {visible&&!m.talkGate&&m.chat!=='incoming'&&<Ping close={close} room={room} hidden={others.some(p=>p.hidden)}/>}
    {!current?.hidden&&<Talk m={m}/>}
    {!roof&&!room&&!current?.hidden&&m.chat==='live'&&<p className="meet-ride-tip">
      想兜风？一人开车在路边停稳，另一人站在车旁 8 米内的人行道上。两人收起面板后，司机点「邀坐副驾」。
    </p>}
    {!current?.hidden&&m.chat==='live'&&<>
      {!roof&&<StreetPhoto value={m.portrait} camera={circle.portrait} id={m.partner} partner={partner}/>}
      <Choice followUp={m.outing?.count&&!confirm?<AfterOuting onRoof={roof}/>:null} choice={m.choice} stops={m.stops} outing={m.outing} actions={circle.choice} roof={roof} close={close} partner={partner}/>
      <Listen duet={m.duet} partner={partner}/>
    </>}
    {visible&&m.chat==='incoming'&&<Ping close={close} room={room} hidden={others.some(p=>p.hidden)}/>}
    <div className="meet-row meet-end-row">
      {confirm?
        <><button className="meet-end" onClick={()=>confirm==='close'?circle.command('close'):circle.leave()}>
          {confirm==='close'?'确认全员散场':'确认离开'}</button><button onClick={()=>ask(null)}>取消</button></>:
        <><button onClick={go}>{roof?'回福田街头':'去天台见面'}</button>
        {host&&<button onClick={()=>ask('close')}>全员散场</button>}
        <button onClick={close}>收起</button>
        <button className="meet-end" onClick={()=>ask('leave')}>离开同行</button></>}
    </div>
    <small>{host?'单独离开后，房主会交给下一位在线成员。':'离开会清除这次连线和消息。'}</small>
  </>
}
