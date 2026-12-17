import {useEffect,useRef,useState} from 'react'
import Office from './Office.jsx'
import './pingan.css'

export const meta={title:'程序员加班',place:'平安金融中心 · 58F',introMs:2700,done:'交接完成'}

export function Intro({reduced}){
  return <div className="pa-film" data-still={reduced}>
    <Office/>
    {!reduced&&<>
      <div className="pa-door"/><div className="pa-door pa-right"/>
      <div className="pa-floor">▲ <span><b>01</b><b>18</b><b>36</b><b>52</b><b>58</b></span> F</div>
    </>}
    <div className="pa-caption"><small>{meta.place}　22:00</small>
      <h2>今晚你值班</h2>转账成功了，客户却查不到回执。</div>
  </div>
}

const logs=[
  ['01:12','登录','成功','86','登录正常，找回执查询的失败记录。'],
  ['01:16','回执','超时','300'],
  ['01:17','转账','成功','218','钱已到账，出问题的是回执。'],
  ['01:20','回执','超时','300'],
  ['01:25','回执','成功','192','这笔查询成功了，只标记超时的。'],
  ['01:28','短信','重试','430','短信在重试，和回执查询无关。'],
  ['01:31','回执','超时','300'],
]
const steps=['查日志','找原因','修复','交接']
const diagnosis=[
  ['转账服务中断','转账成功了，日志里有记录。'],
  ['查询的等待时间太短'],
  ['短信重试拖慢了查询','第一次查询超时发生在短信重试之前。'],
]
const patch=[
  ['再缩短到 100 毫秒','100 毫秒连正常的查询都等不到。'],
  ['直接取消等待上限','值班手册要求保留超时保护。'],
  ['恢复到 1500 毫秒'],
]
const release=[
  ['发布到全部机器'],
  ['撤回这次修改','试跑没有超时，耗时也在正常范围。'],
]
const notes=[
  ['故障','转账失败','回执超时',1,'钱已到账，客户查不到的是回执。'],
  ['处理','恢复原时限','关闭短信',0,'我们恢复了查询的等待时间。'],
  ['复查','仍有超时','全部通过',1,'复查的 500 笔查询全部成功。'],
]

function useChime(){
  const audio=useRef(null)
  useEffect(()=>()=>{audio.current?.close().catch(()=>{})},[])
  return good=>{
    try{
      const Audio=window.AudioContext||window.webkitAudioContext
      if(!Audio)return
      const ctx=audio.current??=new Audio()
      if(ctx.state==='suspended')ctx.resume().catch(()=>{})
      const osc=ctx.createOscillator(),gain=ctx.createGain(),t=ctx.currentTime
      osc.frequency.setValueAtTime(good?523:270,t)
      osc.frequency.setValueAtTime(good?784:190,t+.07)
      gain.gain.setValueAtTime(.001,t)
      gain.gain.linearRampToValueAtTime(.035,t+.01)
      gain.gain.exponentialRampToValueAtTime(.001,t+.21)
      osc.connect(gain).connect(ctx.destination)
      osc.start(t)
      osc.stop(t+.22)
    }catch{/* 静音环境下照常值班 */}
  }
}

function Deploy({full,setPhase,setFeedback}){
  const [value,setValue]=useState(0)
  useEffect(()=>{
    const start=performance.now()
    const timer=setInterval(()=>{
      const percent=Math.floor((performance.now()-start)/50)
      if(percent>=100){
        clearInterval(timer)
        setFeedback({text:full?'全部机器已更新，告警解除。':'试跑结束，请核对发布条件。'})
        setPhase(full?'note':'review')
      }else setValue(percent)
    },100)
    return()=>clearInterval(timer)
  },[full,setFeedback,setPhase])
  return <div className="pa-deploy">
    <b>{full?'全量发布':'小范围试跑'}　{value}%</b>
    <progress max="100" value={value}/>
    {value<30?'同步配置…':value<60?'重载回执服务…':`正在复查 ${full?500:100} 笔回执…`}
  </div>
}

export function Panel({finish,reduced}){
  const [phase,setPhase]=useState('logs')
  const [marked,setMarked]=useState([])
  const [filled,setFilled]=useState([])
  const [misses,setMisses]=useState(0)
  const [feedback,setFeedback]=useState(null)
  const chime=useChime()
  const step=phase==='logs'?0:phase==='cause'?1:phase==='note'?3:2
  const bonus=Math.max(0,60-misses*10)
  const tell=(error,success)=>{
    chime(!error)
    if(error)setMisses(n=>n+1)
    setFeedback({error,text:error||success})
    return !error
  }
  const advance=(next,message)=>{
    tell(null,message)
    setPhase(next)
  }
  const mark=(i,error)=>{
    if(!tell(error,'已标记。留意这几笔用了多久。'))return
    setMarked([...marked,i])
  }
  const choose=(choices,next,message)=><div className="pa-list">
    {choices.map(([label,error],i)=><button key={label} onClick={()=>error?tell(error):advance(next,message)}>
      <b>{'ABC'[i]}</b>{label}
    </button>)}
  </div>
  const write=(i,correct,hint)=>{
    if(tell(!correct&&hint,'已记入交接单。'))setFilled([...filled,i])
  }
  const clock={logs:'22:01',cause:'22:12',patch:'22:25',trial:'22:30',review:'22:38',full:'22:42',note:'22:55'}
  return <div className="pa-shift" data-still={reduced}>
    <div className="pa-window">
      <Office fixed={step===3}/>
      <div className="pa-time">{clock[phase]}　<span>福田 · 夜班</span></div>
      <div className="pa-status">{step===3?'● 回执服务已恢复':'● 回执查询告警'}</div>
    </div>
    <div className="pa-console" key={phase}>
      <div className="pa-track">{steps.map((name,i)=><span key={name} className={i<=step?'pa-lit':''}>
        {i<step?'✓':'0'+(i+1)} {name}</span>)}</div>
      {phase==='logs'&&<>
        <h2>标出超时的回执 <em>{marked.length} / 3</em></h2>
        <p>客户说钱已到账。点选三条查询失败的日志。</p>
        <div className="pa-list pa-logs">{logs.map(([time,service,status,ms,error],i)=>
          <button key={time} disabled={marked.includes(i)} onClick={()=>mark(i,error)}>
            <span>22:{time}</span><strong>{service}</strong><span>{status}</span>
            <span>{ms} ms</span><b>{marked.includes(i)?'✓':'+'}</b>
          </button>)}</div>
      </>}
      {phase==='cause'&&<>
        <h2>为什么都卡在 300 毫秒？</h2>
        <p>前一班刚改过配置。对照记录，找出最可能的原因。</p>
        <div className="pa-evidence">正常查询耗时　180 ～ 650 毫秒<br/>等待上限　　　1500 → 300 毫秒<br/>转账成功率　　100%</div>
        {choose(diagnosis,'patch','判断正确，超过 300 毫秒的查询被提前中断了。')}
      </>}
      {phase==='patch'&&<>
        <h2>修复回执查询</h2>
        <p>原来的等待上限是 1500 毫秒，现在只有 300 毫秒。选一个方案，在 10% 的机器上试跑。</p>
        {choose(patch,'trial','已恢复原时限，开始试跑。')}
      </>}
      {(phase==='trial'||phase==='full')&&<>
        <h2>正在部署修复</h2>
        <Deploy full={phase==='full'} setPhase={setPhase} setFeedback={setFeedback}/>
      </>}
      {phase==='review'&&<>
        <h2>可以全量发布吗？</h2>
        <p>值班手册要求零超时，且最慢一笔不超过 650 毫秒。</p>
        <div className="pa-evidence">试跑样本　100 笔<br/>查询超时　0 笔<br/>最慢一笔　612 毫秒</div>
        {choose(release,'full','试跑达标，正在同步全部机器。')}
      </>}
      {phase==='note'&&<>
        <h2>给下一班留张便签 <em>{filled.length} / 3</em></h2>
        <p>全量发布完成，500 笔回执全部查到。每行选一项，写下这次处理记录。</p>
        <div className="pa-list">{notes.map(([label,a,b,answer,hint],i)=>
          <div className="pa-field" key={label}><strong>{label}</strong>
            {[a,b].map((text,j)=><button key={text} disabled={filled.includes(i)} data-ok={filled.includes(i)&&j===answer}
              onClick={()=>write(i,j===answer,hint)}>{filled.includes(i)&&j===answer?'✓ ':''}{text}</button>)}
          </div>)}</div>
      </>}
      <div className="pa-feedback" role="status" data-error={!!feedback?.error}>
        {feedback?(feedback.error?'再看看 · ':'✓ ')+feedback.text:'每次选错，表现奖少 10 元。'}
      </div>
      {phase==='logs'&&<button className="pa-next" disabled={marked.length!==3}
        onClick={()=>advance('cause','三笔都在 300 毫秒时超时。')}>对照配置记录 →</button>}
      {phase==='note'&&<button className="pa-next" disabled={filled.length!==3}
        onClick={()=>finish({bonus,title:meta.done,note:'500 笔回执复查通过'})}>发送交接单 · 下班</button>}
      <div className="pa-pay">值班工资 ¥120 <span>表现奖 +¥{bonus}</span></div>
    </div>
  </div>
}

export function Outro({result,reduced}){
  return <div className="pa-film" data-still={reduced}>
    <Office fixed/>
    <div className="pa-caption"><small>23:00　{result.note}</small>
      <h2>{result.title}，下班！</h2>工资 ¥120　表现奖 +¥{result.bonus}</div>
  </div>
}

