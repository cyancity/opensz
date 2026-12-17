import React,{useEffect,useState} from 'react'
import {readScene} from './runtime.js'
import {hands,wraps,heights,sideLabel,flip,fits,clear,ready,routeLine} from './pattern.js'

export function Button({act,id,value,children,primary,disabled,onClick,...props}){
  return <button type="button" data-fl-action={id} data-fl-value={value} className={primary?'fl-primary':undefined}
    disabled={!!disabled} onClick={onClick||(()=>act(id,value))} {...props}>{children}</button>
}

function selectText(name,i){
  if(name==='hand')return sideLabel(i)+'手'
  if(name==='strap')return '带朝'+sideLabel(i)
  if(name==='slot')return sideLabel(i)+'格'
  if(name==='wrap')return wraps[i]
  if(name==='ending')return i==='pass'?'递给来客':'留在取花台'
  return heights[i]
}
function Pick({label,d,id,act,choices=hands}){
  return <div className="fl-pick" role="group" aria-label={label}>
    <span>{label}</span>
    {choices.map(value=><Button key={value} {...{act,id,value}} aria-pressed={d[id]===value}>
      {id==='wrap'&&<i aria-hidden="true"/>}{selectText(id,value)}
    </Button>)}
  </div>
}
function Partner({peer,d,act,getPeers}){
  if(!peer)return null
  const turning=d.stage==='turn'
  const cue=peer==='left'||peer==='right'
  function preview(){
    if(readScene(d.stage,getPeers).peer!==peer)return
    if(turning)act('mirror')
    else act('hand',peer)
  }
  return <div className="fl-peer">
    <span>{cue?(peer==='left'?'身旁有人挥手。':'身旁有人点赞。')+'可以试试'+sideLabel(peer)+'手。':
      '同行人可挥手示意试左手，点赞试右手。'}</span>
    {cue&&<Button id="suggest" onClick={preview} disabled={d.hand===peer}>
      {d.hand===peer?'正在试':'预览'}{sideLabel(peer)}手
    </Button>}
  </div>
}

function Paper({d,act}){
  return <>
    <Pick {...{act,d}} label="试用手" id="hand"/>
    <Pick {...{act,d}} label="选纸" id="wrap" choices={[0,1]}/>
    <div className="fl-fold" role="group" aria-label="折两角">
      {['l','r'].map((side,i)=>{
        const folded=d.crease.includes(side)
        return <Button key={side} id="fold" act={act} value={side} disabled={folded}>
          {folded?'✓ ':i?'↖ ':'↗ '}{i?'右':'左'}角{folded?'已折':'向内'}
        </Button>
      })}
      <Button act={act} id="unfold" disabled={!d.crease}>退一折</Button>
    </div>
    <div className="fl-status" role="status">
      {d.crease.length===2?'两边叠好了，外面一层朝'+(d.crease[1]==='l'?'左':'右')+'。':
        d.crease?'再把另一角折到缎带下面。':'先挑一张纸，再依次把两侧折进来。'}
    </div>
    <Button id="advance" act={act} primary disabled={d.crease.length!==2}>系上提带</Button>
  </>
}
function Grip({d,act}){
  const okay=fits(d)
  return <>
    <Pick {...{act,d}} label="试用手" id="hand"/>
    <Pick {...{act,d}} label="提带" id="strap"/>
    <Pick {...{act,d}} label="花头" id="lift" choices={[0,1,2]}/>
    <div className="fl-status" role="status" data-ok={okay}>
      {!d.tried?'对准手掌，试试提带有没有落在手心。':
        !okay?'提带偏'+sideLabel(d.strap)+'，换到'+sideLabel(d.hand)+'边再握一次。':
        d.lift===2?'握住了。花头有点高，转身时再看看。':'握住了。到门楣下试试另一只手。'}
    </div>
    {okay?<Button act={act} id="advance" primary>去门楣下试拿</Button>:
      <Button act={act} id="test" primary disabled={d.tried}>试握</Button>}
  </>
}

function Turn({d,act}){
  return <>
    <Pick {...{act,d}} label="花头" id="lift" choices={[0,1,2]}/>
    <div className="fl-fold">
      <Button act={act} id="mirror">改用{sideLabel(flip(d.hand))}手</Button>
      {!!d.wrap&&<Button act={act} id="tuck" disabled={!d.turned}>{d.tucked?'放开纸角':'折短纸角'}</Button>}
    </div>
    <div className="fl-status" role="status" data-ok={clear(d)}>{routeLine(d)}</div>
    {!d.turned?<Button act={act} id="turn" primary>转身</Button>:
      clear(d)?<Button act={act} id="advance" primary>带去南门前庭</Button>:
      <Button act={act} id="read" primary disabled={d.read}>看看路线</Button>}
  </>
}

function Offer({d,act,kept}){
  const hand=d.ending==='pass'
  const [secured,secure]=useState(null)
  useEffect(()=>{
    if(!d.shown||!hand)return
    if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){secure(d);return}
    const timer=setTimeout(()=>secure(d),610)
    return ()=>clearTimeout(timer)
  },[d,hand])
  const waiting=hand&&secured!==d
  return <>
    <Pick label="交接" {...{d,act}} id="ending" choices={['pass','shelf']}/>
    {hand?<div className="fl-status" role="status" data-ok={d.shown&&!waiting}>
      {!d.out?'换乘的来客一只手拿着手机。把提带朝外转。':!d.shown?'提带转向外侧。等来客伸出手。':
        waiting?'来客伸手了，先别松开。':'来客已经握住。现在可以松手了。'}
    </div>:<>
      <Pick {...{d,act}} label="取花台" id="slot"/>
      <Button act={act} id="curl">翻转弧边 · 当前向{sideLabel(d.face)}</Button>
      <div className="fl-status" role="status" data-ok={ready(d)}>
        {!d.shown?'把纸上的白边摆成门楣的弧线，退一步看看。':ready(d)?
          '两道弧线平行，从站口也能认出来。':'弧边反了。对照台面翻一下，或者换到另一格。'}
      </div>
    </>}
    {kept&&ready(d)&&<small>收尾会替换本机保存的上一束花。</small>}
    {ready(d)?<Button act={act} id="finish" primary disabled={waiting}>{hand?'轻轻松手':'放稳花束'}</Button>:
      hand?<Button act={act} id={d.out?'reach':'rotate'} primary>{d.out?'等来客接花':'转动提带'}</Button>:
      <Button act={act} id="check" primary disabled={d.shown}>从站口方向看</Button>}
  </>
}

export default function Folding({d,act,getPeers,peer,kept}){
  const Panel={paper:Paper,grip:Grip,turn:Turn,offer:Offer}[d.stage]
  return <>
    {d.stage!=='offer'&&<Partner {...{getPeers,peer,d,act}}/>}
    <Panel {...{d,act,kept}}/>
  </>
}
