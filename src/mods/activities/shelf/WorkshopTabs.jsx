import {useEffect,useRef,useState,useSyncExternalStore} from 'react'
import {cardLimit,example,readWalkFile,shelf} from './shelf.js'
import '../../workshop.css'

export function WorkshopTabs({source,count,onExamples,onLibrary,onPick,onWalk}){
  return <nav aria-label="作品来源">
    <button aria-pressed={source==='examples'} onClick={onExamples}>使用示例</button>
    <button aria-pressed={source==='library'} onClick={onLibrary}>已安装<span aria-hidden="true"> {count}</span></button>
    <label className={'mod-pick'+(source==='file'?' is-file':'')}>导入 JSON
      <input type="file" accept=".json,application/json" onChange={onPick}/>
    </label>
    <button aria-pressed={source==='walk'} onClick={onWalk}>漫游卡</button>
  </nav>
}

const actions={checkIn:'打卡',gesture:'动作',photo:'拍照',companion:'同行打卡',wavePair:'互挥'}
const gestures={wave:'挥手',like:'点赞',heart:'比心',clap:'鼓掌',selfie:'自拍姿势',
  dance:'跳舞',call:'打电话',stretch:'伸懒腰',crouch:'蹲下',sit:'坐下'}

function requirement(binding){
  if(!binding)return '到点通过'
  if(binding.gesture)return gestures[binding.gesture]
  const label=actions[binding.template]
  return binding.solo?label+' 或 '+gestures[binding.solo]:label
}

function Card({work,children}){
  const [expanded,expand]=useState(false)
  const builtIn=work===example
  const steps=work.missions.reduce((sum,m)=>sum+m.steps.length,0)
  return <section className={'mod-walk-card'+(builtIn?' is-example':'')}>
    <div className="mod-title">
      <small>{builtIn?'内置示例 · 只读':'漫游卡'}　{work.id}</small>
      <h3>{work.title}</h3>
    </div>
    <details onToggle={e=>expand(e.currentTarget.open)}>
      <summary>{work.missions.length} 条路线 · {steps} 站 · {expanded?'收起站点':'查看站点'}</summary>
      {expanded&&work.missions.map((mission,i)=><div key={i}>
        <strong>{mission.title}</strong>
        <ol>{mission.steps.map((step,j)=>{
          const binding=work.activities.find(b=>b.mission===i&&b.step===j)
          return <li key={j}>
            <small>{requirement(binding)}　({step.x}, {step.z}) 米</small>
            <p>{step.text}</p>
          </li>
        })}</ol>
      </div>)}
    </details>
    {children}
  </section>
}

export function WalkCards({saveFile,active,onOpenWalk}){
  const {items,error}=useSyncExternalStore(shelf.subscribe,shelf.read,shelf.read)
  const [review,setReview]=useState(null)
  const [loading,wait]=useState(false)
  const [message,report]=useState('')
  const [problem,explain]=useState('')
  const body=useRef(null),pending=useRef(0)
  const removing=review?.remove
  useEffect(()=>()=>{pending.current++},[])

  function show(next,note=''){
    pending.current++
    wait(false);setReview(next);report(note);explain('')
    if(body.current)body.current.scrollTop=0
  }
  async function pick(e){
    const file=e.target.files?.[0]
    if(!file)return
    e.target.value=''
    show(null)
    wait(true)
    const token=pending.current
    try{
      const work=await readWalkFile(file)
      if(token!==pending.current)return
      if(work.id===example.id)throw Error('示例已内置，创作新卡请先修改 JSON 中的 id。')
      if(shelf.get(work.id))throw Error('此编号已安装，请修改 id 或先卸载原卡。')
      show({work,remove:false})
    }catch(e){
      if(token===pending.current){wait(false);explain(e.message)}
    }
  }
  function commit(){
    try{
      if(removing)shelf.remove(review.work,{consent:true})
      else shelf.install(review.work,{consent:true})
      show(null,removing?'已卸载漫游卡。':'已安装，去创意路线选择这张卡。')
    }catch(e){explain(e.message)}
  }
  function download(){
    try{
      saveFile(example.id,JSON.stringify(example,null,2))
      show(null,'已请求下载示例。创作新卡时，请先修改 id。')
    }catch{explain('无法导出，请检查浏览器的下载权限。')}
  }
  function open(work){
    if(shelf.get(work.id)!==work)return explain('卡片已变更，请重新选择。')
    onOpenWalk(work.id)
  }
  return <>
    <div className="mod-body mod-walk" ref={body}>
      {review?<Card work={review.work}>
        <p>{removing?'从当前角色卸载此卡，将中断这张卡的漫游并清除对应进度。已下载的文件不受影响。':
          '仅含路线和活动两项权限。安装只将卡片保存到当前角色，试玩时再授权。'}</p>
      </Card>:<>
        <div className="mod-walk-tools">
          <div>
            <small>当前角色 · 已安装 {items.length-1}/{cardLimit}</small>
            <p>手机 → 城市漫游 → 创意路线</p>
          </div>
          <label className="mod-pick">{loading?'校验中…':'导入漫游卡'}
            <input type="file" accept=".json,application/json" disabled={!!error||loading} onChange={pick}/>
          </label>
        </div>
        <p>从本机选取 API 2 的 UTF-8 JSON 文件，最多 128 KiB。导出示例后，请修改 id 再导入。</p>
        {active&&<p>请先在作品页停用模组预览，再去玩漫游卡。</p>}
        {items.map(work=><Card key={work.id} work={work}>
          <div className="mod-walk-tools">
            {work===example?<button onClick={download}>导出示例</button>:
              <button disabled={!!error} onClick={()=>show({work,remove:true})}>卸载</button>}
            {onOpenWalk&&<button className="mod-start" disabled={active}
              onClick={()=>open(work)}>去创意路线</button>}
          </div>
        </Card>)}
      </>}
    </div>
    <div className="mod-bottom">
      {(error||problem||message)&&<p className="mod-notice" role={error||problem?'alert':'status'}>
        {error||problem||message}
      </p>}
      {review&&<footer>
        <button onClick={()=>show(null)}>取消</button>
        <button className={'mod-start'+(removing?' mod-remove':'')} disabled={!!error} onClick={commit}>
          {removing?'确认卸载':'确认安装'}
        </button>
      </footer>}
    </div>
  </>
}
