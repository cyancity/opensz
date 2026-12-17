import {useState,useEffect,useRef} from 'react'
import {useReveal} from './reveal.js'
import {songs} from '../../audio/radio/songs.js'
import {circle} from './runtime.js'
import './listen.css'

const colors=['#ed9757','#4bbdbe','#a987f2','#649bee']
function Cover({song}){
  const i=songs.indexOf(song)
  return <svg className="listen-cover" viewBox="0 0 56 56" aria-hidden="true">
    <rect rx="13" width="56" height="56" fill={colors[i%4]}/>
    <circle cx={i%2?17:38} cy="18" r="9" fill="#ffefd2"/>
    <path fill="#20234866" d="M0 36L10 32V23H15V31H25V16H30V26H34V23H44V33H56V43H0Z"/>
    <path fill="#1b2540" d="M0 39H7V31H15V37H20L23 25L26 37H36V33H43V40H56V43Q56 56 43 56H13Q0 56 0 43Z"/>
    <path stroke="#fbf0d9" strokeWidth="1.3" d="M5 42H51M14 46H23M31 46H40M26 49H34"/>
  </svg>
}
const status={offered:'等对方加入',incoming:'朋友邀请你同听',waiting:'正在对齐播放位置',playing:'你们正在一起听'}
export default function Listen({duet,partner}){
  const [list,open]=useState(false)
  const [failure,warn]=useState(null)
  const error=failure&&failure.duet===duet?failure.message:duet?.joinError
  const sent=useRef(-Infinity)
  const [index,pick]=useState(0)
  const ref=useReveal(duet?.mode||(list?'choose':''),error||duet)
  const song=duet?songs.find(s=>s.id===duet.id):songs[index]
  useEffect(()=>{if(duet){open(false);warn(null)}},[duet])
  if(!song)return null
  if(!duet&&!list)return <button className="meet-wide listen-open" data-listen="open" onClick={()=>open(true)}
    title={partner?'邀请 '+partner+' 一起听首歌':undefined}>
    <span aria-hidden="true">♫</span> 一起听首歌
  </button>
  const step=i=>{pick((index+i+songs.length)%songs.length);warn(null)}
  const incoming=duet?.mode==='incoming'
  const action=incoming?(error?'重试加入':'加入同听'):'播放并邀请'
  function stop(){
    open(false)
    warn(null)
    if(duet&&circle.read().duet===duet)circle.listen.stop()
  }
  function act(){
    if(duet){
      if(circle.read().duet!==duet)return
      if(!circle.listen.accept()&&circle.read().duet===duet)
        warn({duet,message:'私聊暂时不可用，恢复后请重试。'})
      return
    }
    const time=Date.now()
    const ok=circle.listen.offer(song.id)
    if(ok)sent.current=time
    warn(ok?null:{duet,message:time-sent.current<4000?'等几秒再邀请吧。':'暂时无法播放，请检查音乐音量、网络或稍后再试。'})
  }
  return <section ref={ref} className="listen" data-listen={duet?.mode||'choose'} data-radio-controls="" aria-label="一起听">
    <header>
      <Cover song={song}/>
      <div><small role="status">{duet?status[duet.mode]:'挑一首歌寄给朋友'}</small>
        <strong>{song.title}</strong><small>{song.artist}</small>
      </div>
      {duet?.mode==='playing'&&<i aria-hidden="true"><b/><b/><b/><b/></i>}
    </header>
    {!duet&&<div className="listen-select">
      <button aria-label="上一首候选曲" onClick={()=>step(-1)}>‹</button>
      <span>{index+1} / {songs.length}</span>
      <button aria-label="下一首候选曲" onClick={()=>step(1)}>›</button>
    </div>}
    <small className="listen-peer">{partner?'仅你和 '+partner:'仅你们两人'}
      {(incoming||duet?.mode==='offered')&&(error?' · 重试不延长邀请时间':' · 邀请 30 秒有效')}
    </small>
    {(!duet||incoming)&&<small>只听这一首。各用自己的流量和音量，仅同步曲目和播放位置。</small>}
    <div className="meet-row" data-reveal-actions={incoming?'':undefined}>
      {error&&<small role="alert">{error}</small>}
      {(!duet||incoming)&&<button className="meet-major" data-listen="join" onClick={act}>{action}</button>}
      <button data-listen="stop" onClick={stop}>
        {incoming?'这次不了':duet?.mode==='offered'?'取消邀请':duet?'结束同听':'返回'}
      </button>
    </div>
  </section>
}
