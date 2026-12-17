import {useState} from 'react'
import {getAudioCtx} from '../../../../audio/engine/sharedCtx.js'
import {audioBus} from '../../../../audio/mixer.js'
import Street from './Street.jsx'
import './survey.css'

export const meta={title:'深南大道步行调查',place:'城市观察小组',introMs:2600}

const captions=['车开走了，先把起点记下来。','站在路口，看看树下的指引。','推着婴儿车，能顺利过街吗？','到了南广场，核对今天的足迹。']
const records=['投资大厦公交站 · 深南大道','信号灯西侧 · 上午观察到遮挡','有缘石坡道 · 过街 12 米','已剔除两条未走支路，走访表已提交']
const times=['09:10','09:25','09:40','10:00']

// 每个取景点用插画坐标标记，点击区域随画幅缩放。
const actions=[
  [
    {ask:'点一下街景里的公交站牌。',targets:[[130,290,155,174,'广告灯箱'],[490,254,230,230,'公交站牌'],[707,372,116,110,'分类箱']],answer:1,
      hint:'找带有公交车图标和线路表的牌子。',note:'找到站牌，读一下站名。'},
    {ask:'把站牌上的站名抄进起点栏。',choices:['市民广场','福田站','投资大厦'],answer:2,hint:'看站牌上方的绿色横栏。',note:'起点 · 投资大厦公交站'},
  ],
  [
    {ask:'点出被枝叶挡住的导向牌。',targets:[[226,194,258,136,'蓝色路牌'],[485,177,96,150,'信号灯'],[674,315,160,120,'便民服务牌']],answer:0,
      hint:'找树下那块有白色箭头的蓝牌。',note:'枝叶遮住了部分指路文字。'},
    {ask:'图上方为北。导向牌在信号灯的哪一侧？',choices:['东侧','西侧','南侧'],answer:1,hint:'面朝北，左手边是西。',note:'位置 · 信号灯西侧'},
    {ask:'对照现场时间，标上亲眼见到遮挡的时段。',choices:['全天','下午','上午'],answer:2,hint:'查看画面左上角的时间，只记这次观察。',note:'信号灯西侧 · 上午有遮挡'},
  ],
  [
    {ask:'找出近处能推婴儿车下路沿的缘石坡道，点按放下卷尺。',targets:[[138,433,160,105,'路沿台阶'],[404,437,200,92,'缘石坡道'],[669,438,151,108,'花坛']],answer:1,
      hint:'沿斑马线找与路面齐平的斜坡。',note:'尺头已固定在坡道口。'},
    {ask:'沿斑马线点到对面路沿，拉开卷尺。',targets:[[405,257,166,85,'对面路沿'],[405,351,166,82,'车道中央'],[174,260,172,99,'对面花坛']],answer:0,
      hint:'终点在斑马线最远的一端。',note:'卷尺已拉到对面路沿。'},
    {ask:'读出卷尺终点的刻度，记下过街距离。',choices:['6 米','12 米','18 米'],answer:1,hint:'从近处的 0 开始，读到对面路沿。',note:'坡道可通行 · 过街 12 米'},
  ],
]
const roads=['公交站 → 益田路口','路口 → 地铁口','路口 → 市民广场','广场 → 商场']

function tone(ok){
  try{
    const ctx=getAudioCtx()
    if(!ctx)return
    const osc=ctx.createOscillator(),vol=ctx.createGain(),t=ctx.currentTime
    osc.frequency.setValueAtTime(ok?620:290,t)
    osc.frequency.setValueAtTime(ok?880:190,t+.065)
    vol.gain.setValueAtTime(.0001,t)
    vol.gain.linearRampToValueAtTime(.045,t+.012)
    vol.gain.exponentialRampToValueAtTime(.0001,t+.2)
    osc.connect(vol).connect(audioBus(ctx,'ambient'))
    osc.onended=()=>{osc.disconnect();vol.disconnect()}
    osc.start(t);osc.stop(t+.21)
  }catch{/* 音频设备不可用时仍可记录。 */}
}

export function Intro({scene:{index,step},reduced}){
  return <div className="sv-film" data-still={reduced}>
    <div className="sv-shot"><Street index={index} intro/></div>
    <div className="sv-caption"><small>0{index+1} / 04　{step.name}</small><h2>{captions[index]}</h2></div>
  </div>
}

export function Panel({scene:{index,step},finish,reduced}){
  const [phase,setPhase]=useState(0)
  const [removed,setRemoved]=useState([])
  const [error,setError]=useState('')
  const [perfect,setPerfect]=useState(true)
  const last=index===3
  const count=last?2:actions[index].length
  const checking=last&&phase<count
  const task=actions[index]?.[phase]
  const ready=phase>count
  const targets=task?.targets
  const ask=checking?'对照足迹图，勾掉两条没走过的虚线路段。':ready?'已核对两段实走路线，确认交给城市观察小组？':task?.ask||step.brief
  const note=last?('已剔除 '+removed.length+' / 2 条支路'):actions[index][phase-1]?.note
  const total=count+(last?2:1)
  function miss(message){
    setPerfect(false)
    setError(message)
    tone(false)
  }
  function advance(){
    setError('')
    tone(true)
    if(phase===total-1){
      finish({title:last?'走访表已交接':step.title+' · 已记录',note:records[index],bonus:perfect?1:0})
    }else setPhase(phase+1)
  }
  function select(i){
    if(checking){
      if(i!==1&&i!==3)return miss('实线是走过的路段，保留这条记录。')
      setRemoved([...removed,i])
    }else if(!ready&&i!==(task?task.answer:step.correct)){
      return miss(task?.hint||['站名下方还有一行路名。','要让同事知道何时、在哪儿复查。','想想车轮怎么下台阶、要推多远。','没有实地走过的数据不能填。'][index])
    }
    advance()
  }
  return <div className="sv-field" data-still={reduced}>
    <section className="sv-view">
      <div className="sv-location"><b>0{index+1} / 04</b>　{step.name}</div>
      <div className="sv-frame">
        <Street index={index} phase={phase} removed={removed}/>
        <span className="sv-clock">●　{times[index]}</span>
        {targets?.map(([x,y,w,h,name],i)=><button key={phase+name} className="sv-target" aria-label={name} onClick={()=>select(i)}
          style={{left:x/8+'%',top:y/5.2+'%',width:w/8+'%',height:h/5.2+'%'}}><span>{'ABC'[i]}</span></button>)}
      </div>
      <div className="sv-log">●　{note||'现场调查中 · 点按画面中的标记'}</div>
    </section>
    <section className="sv-paper">
      <div className="sv-title"><h2>{step.title}</h2><b>{phase} / {total}</b></div>
      <div className="sv-progress">{Array.from({length:total},(_,i)=><i key={i} data-filled={i<phase}/>)}</div>
      <p>{ask}</p>
      {targets?<div className="sv-focus">⌖　点按 A、B 或 C 取证</div>:
        (checking?roads:ready?['提交走访表']:task?.choices||step.choices).map((label,i)=>{
          const crossed=checking&&removed.includes(i)
          return <button key={phase+label} disabled={crossed} onClick={()=>select(i)} className={ready?'sv-submit':''}>
            {!ready&&<b>{crossed?'✓':'ABCD'[i]}</b>}{label}</button>
        })}
      <div className="sv-error" role="status">{error}</div>
    </section>
  </div>
}

export function Outro({scene:{index},result,reduced}){
  return <div className="sv-film sv-end" data-still={reduced}>
    <div className="sv-shot"><Street index={index} phase={4} removed={[1,3]}/></div>
    <div className="sv-caption"><small>城市观察小组　{result.bonus?'一次核对通过':'已复核'}</small>
      <h2>{result.title}</h2>{result.note}</div>
  </div>
}
