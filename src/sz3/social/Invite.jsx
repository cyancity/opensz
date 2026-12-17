import {useEffect,useRef,useState} from 'react'
import {codeFrom,replyCode,shareLink} from './link.js'
import {names} from './presence.js'
import {circle} from './runtime.js'
import {Clock} from './InviteTime.jsx'

export {Clock}

export function SendCode({m,roof}){
  const reply=m.stage==='reply'
  const [manual,show]=useState(false),[copied,mark]=useState(false)
  useEffect(()=>{mark(false);show(false)},[m.invite])
  const data=reply?m.invite:shareLink(m.invite,roof,location)
  const caption=reply?'回执':'邀请链接'
  function valid(){
    if(circle.canShare(m.invite))return true
    show(false)
    mark(false)
    return false
  }
  async function copy(){
    if(!valid())return
    try{await navigator.clipboard.writeText(data);if(valid())mark(true)}
    catch{if(valid())show(true)}
  }
  async function share(){
    if(!valid())return
    try{await navigator.share({title:'来了就是深圳人',...(reply?{text:data}:{url:data})})}
    catch(err){if(err.name!=='AbortError'&&valid())show(true)}
  }
  return <div className="meet-code">
    <div className="meet-row">
      <button className="meet-major" aria-label={'复制'+caption} onClick={copy}>{copied?'已复制':'复制'+caption}</button>
      {navigator.share&&<button onClick={share}>分享</button>}
      <button aria-expanded={manual} onClick={()=>{if(valid())show(!manual)}}>{manual?'收起':'手动复制'}</button>
    </div>
    {manual&&<textarea className="meet-raw" aria-label={caption} readOnly
      value={data} autoComplete="off" spellCheck={false} onFocus={e=>{if(valid())e.target.select()}}
      onCopy={e=>{if(!valid())e.preventDefault()}}/>}
  </div>
}

function AcceptReply(){
  const [value,enter]=useState('')
  const input=useRef(null)
  const code=replyCode(value)
  const invalid=!!value&&!code
  return <form onSubmit={e=>{e.preventDefault();if(code){circle.complete(code);enter('')}}}>
    <label className="meet-field">朋友发来的回执
      <input ref={input} value={value} name="reply" maxLength={8192} onChange={e=>enter(e.target.value)}
        aria-invalid={invalid} aria-describedby={invalid?'meet-reply-error':undefined}
        autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="在原页面粘贴 SZ1_ 开头的回执"/>
    </label>
    {invalid&&<div className="meet-reply-help">
      <span id="meet-reply-error" role="status">只粘贴 SZ1_ 开头的完整回执，不含说明文字。</span>
      <button type="button" onClick={()=>{enter('');input.current?.focus()}}>清空重贴</button>
    </div>}
    <button type="submit" className="meet-wide meet-major" disabled={!code}>确认连线</button>
  </form>
}

export function Lobby({m,roof,incoming='',until,problem,remember,consume,finishEditing,checking,hint,valid}){
  const [partial,enter]=useState('')
  const value=incoming||partial
  const [name,alias]=useState(()=>1+Math.floor(Math.random()*32))
  const [stun,enable]=useState(false)
  const [join,joining]=useState(!!(incoming||problem))
  const code=codeFrom(value,location)
  const [group,choose]=useState(false)
  useEffect(()=>{
    if(incoming&&m.stage==='idle'){enter('');joining(true);enable(false)}
  },[incoming,m.stage])
  useEffect(()=>finishEditing,[finishEditing])
  function edit(text){
    const next=codeFrom(text,location)
    enable(false)
    remember(next,!!text)
    enter(next?'':text)
  }
  function discard(){
    consume()
    enter('')
    enable(false)
    joining(false)
  }
  const undecided=join&&!code
  const multi=join?!!code&&!code.startsWith('SZ1_'):group
  const directAvailable=!!globalThis.RTCPeerConnection&&!!globalThis.CompressionStream&&!!globalThis.DecompressionStream
  const possible=multi?circle.hasRooms:directAvailable
  function start(){
    if(!possible||join&&(!code||checking||until<=Date.now()||valid&&!valid()))return
    if(multi)circle.join(name,join?code:'')
    else circle.make(name,stun,join?code:'')
    enter('')
    consume()
  }

  if(m.stage!=='idle'){
    const out=m.stage==='offer',answer=m.stage==='reply'
    const pending=m.stage==='waiting'
    return <section className="meet-step">
      <h3>{out?'把邀请发给一位朋友':answer?'把回执发回给朋友':pending?'等房主确认':'正在建立连线…'}
        {!!m.expiry&&<Clock expiry={m.expiry}/>}</h3>
      <p>{out?'让朋友打开链接，点「接受并生成回执」。把对方的回执粘贴到下面。':
        answer?'让对方回到发出邀请的原页面，粘贴这份回执并确认。连线成功后这里会自动更新。':
        pending?'申请已发出，对方有 30 秒可以确认。':'请保留这个页面，可以先收起面板。'}</p>
      {(out||answer)&&<SendCode m={m} roof={roof}/>}
      {out&&<AcceptReply/>}
      <p>邀请仅发给认识的人。关闭或刷新网页会中断连线。</p>
      <button onClick={()=>circle.leave()}>{answer||pending?'取消加入':'取消邀请'}</button>
    </section>
  }
  return <section className="meet-invite">
    <div className="meet-switch" aria-label="邀请方式">
      <button aria-pressed={!join} onClick={()=>{if(join)enable(false);joining(false)}}>邀请朋友</button>
      <button aria-pressed={join} onClick={()=>{if(!join)enable(false);joining(true)}}>{incoming?'继续加入':'加入朋友'}</button>
    </div>
    <label className="meet-field meet-alias">本次昵称
      <select value={name} onChange={e=>alias(Number(e.target.value))}>
        {names.slice(1).map((n,i)=><option value={i+1} key={n}>{n}</option>)}
      </select>
    </label>
    {join?<><label className="meet-field">邀请链接或邀请码
      <input autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="粘贴朋友发来的完整邀请"
        data-received={incoming?'true':undefined} onFocus={e=>{if(incoming)e.currentTarget.select()}}
        value={value} maxLength={8192} onChange={e=>edit(e.target.value)}/>
      {problem?<span role="alert">{problem}</span>:value&&!code&&<span role="alert">这份邀请不完整，或来自另一个站点。</span>}
    </label>
    {incoming&&<div className="meet-draft">
      <small>{checking?'正在本机核验邀请…':hint?.kind==='direct'?
        <>邀请剩余 <Clock expiry={hint.until}/> · 收起后可继续加入</>:
        '只在本页暂存 · 加入时由房间核验'}</small>
      <button className="meet-light" onClick={discard}>放弃邀请</button>
    </div>}</>:circle.hasRooms?<div className="meet-modes">
      <button aria-pressed={!group} onClick={()=>choose(false)}><b>双人直连</b><small>可同车 · 交换回执</small></button>
      <button aria-pressed={group} onClick={()=>{enable(false);choose(true)}}><b>好友房</b><small>房主确认 · 最多 8 人</small></button>
    </div>:<p>两个人各用一台设备。发出邀请，收到朋友的回执后粘贴到这里，就能见面。</p>}
    {undecided?<p>粘贴后会显示邀请方式和权限，由你确认是否加入。</p>:<div className="meet-consent">
      <strong>{multi?'好友房 · 仅获准成员可见':'双人直连 · 私聊、同听和翻卡'}</strong>
      <p>{multi?'房间转发游戏位置、造型、动作、载具和快捷短语。每人一份邀请，2 分钟有效。':
        '只发给认识的人。双方可见游戏位置、造型、动作和载具，也可能获知对方的网络地址。邀请 2 分钟有效，默认使用本地网络。'}</p>
      {multi&&possible&&<p className="meet-reach">{circle.canCall?
        '入房后，选一位朋友申请私聊。对方同意后可同听、翻卡。':
        '本房可用快捷短语。私聊、同听和翻卡请用双人直连。'}</p>}
      {!multi&&<label className="meet-opt"><input type="checkbox" checked={stun} onChange={e=>enable(e.target.checked)}/>
        <span>尝试跨网络连接<small>通过 Cloudflare STUN 查询公网地址。双方都勾选更容易连上，部分网络仍会失败。</small></span>
      </label>}
      {multi?<p>想一起坐车，请让朋友发双人直连邀请。</p>:
        <p>同车看景需双方确认，只同步游戏镜头和附近车流，不共享屏幕。</p>}
      <p>不发送存档、钱包或联系人。{!multi||circle.canCall?'按住说话才请求麦克风权限。':''}</p>
    </div>}
    {!undecided&&!possible&&<p role="alert">{multi?'这里没有接入好友房。可以用双人直连。':'此浏览器不支持双人直连，请用新版浏览器和安全连接。'}</p>}
    <button className="meet-wide meet-major" disabled={!possible||undecided||join&&checking} onClick={start}>
      {undecided?'等待粘贴邀请':join?multi?'申请加入':'接受并生成回执':multi?'创建好友房':'生成双人邀请'}
    </button>
  </section>
}
