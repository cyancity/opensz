import {movementControls} from '../sz3/guide/controls.js'
import {cyclingControls,cyclingStations} from '../sz3/guide/cycling.js'
import React, {useEffect, useLayoutEffect, useRef, useState} from 'react'
import {createPortal} from 'react-dom'
import {addAfterEffect, useFrame, useThree} from '@react-three/fiber'
import {getState, set, sz, useSz} from '../sz3/store.js'
import {drive} from '../drive/store.js'
import {metrics} from '../perf/CityRenderer.jsx'
import {canvasJpeg, diagnostics, helpShortcut, hideLabels, publicIntakeAvailable, readNews, report, reportTopics, sendReport} from './reports.js'
import {servicesEnabled} from './services.js'
import {createPreview,reviewReady} from './preview.js'
import ReportLinks from './ReportLinks.jsx'
import './feedback.css'
import {preparePhoto} from './shutter.js'
import {useDialogViewport} from './useDialogViewport.js'

let takeFrame = null
export const captureStreet=(onFrame,format)=>takeFrame?takeFrame(onFrame,format):Promise.reject(new Error('街景暂不可用'))

// Mount next to CityRenderer. Its normal render runs at priority 1. A one-shot
// after-effect reads only this canvas before WebGL discards its drawing buffer.
export function FeedbackCapture() {
  const invalidate = useThree(s => s.invalidate)
  const pending = useRef(null),reset = useRef(null)
  useEffect(() => {
    function capture(onFrame,format) {
      if (pending.current) return Promise.reject(new Error())
      return new Promise((resolve,reject) => {
        const timer = setTimeout(() => job.cancel(),5000)
        const job = {
          format,report: typeof onFrame!=='function',
          cancel() {
            job.restore?.()
            job.detach?.()
            clearTimeout(timer)
            pending.current = null
            reject(new Error())
          },
          finish(canvas) {
            job.restore()
            job.detach()
            clearTimeout(timer)
            pending.current = null
            let format
            try{if(typeof onFrame==='function')format=onFrame()}catch(error){reject(error);return}
            canvasJpeg(canvas,format).then(resolve,reject)
          }
        }
        pending.current = job
        invalidate()
      })
    }
    takeFrame = capture
    return () => {
      pending.current?.cancel()
      reset.current?.()
      reset.current=null
      if (takeFrame === capture) takeFrame = null
    }
  },[invalidate])
  useFrame(({scene,gl,size}) => {
    if(reset.current){reset.current();reset.current=null}
    const job = pending.current
    if (!job || job.detach) return
    // Only a player shutter can request a boost. The permission and crop
    // are rechecked by onFrame immediately before the synchronous copy.
    if(!job.report)reset.current=preparePhoto(gl,size,job.format,metrics)
    job.restore = hideLabels(scene,job.report)
    job.detach = addAfterEffect(() => job.finish(gl.domElement))
  },.99)
  return null
}

function snapshot() {
  const vehicle = drive.mode === 'drive' && drive.vehicle
  return diagnostics({x:sz.pos[0],z:sz.pos[1],yaw:vehicle ? vehicle.yaw : sz.viewYaw ?? sz.yaw,
    speed:vehicle ? vehicle.speed : undefined,driving:!!vehicle,fps:metrics.fps})
}

function download(blob,name) {
  const a = document.createElement('a')
  const url = URL.createObjectURL(blob)
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url),30000)
}

const controls = [
  ['Tab','查看操作、反馈或公告','右上四格按钮打开菜单'],
  ...movementControls,
  ['按住中键','拖选快捷轮盘，拖出圈外也能选，松开确认','常用操作在右下角，更多选项在游戏菜单'],
  ['轻点中键','方向键选择，Enter 确认','点「动作」，再选表情或姿势'],
  ['Y / E','动作表情 / 和街坊交谈','点动作键，靠近街坊后可点对话'],
  ['E → 4','交朋友。用方向键选择，Enter 确认交换游戏名片','点街坊 → 交朋友 → 模拟扫码'],
  ['K','打开游戏通讯录，重逢已认识的街坊','手机 → 联系朋友 → 联系街坊'],
  ['同行','与真人连线后可一起听歌，也能玩「今晚想去哪」','手机 → 联系朋友，双方同意后开始'],
  ['\\','坐下或靠近停好的车时收起界面，Esc 恢复','在游戏菜单选「看风景」，天台步行时点「公共观景天台」'],
  ['左键 / Esc','拖动转镜头，单击街景锁定鼠标，Esc 释放','拖动空白处转镜头'],
  ['右键','按住原地自由环视，松开回正','环视时避开摇杆和按键'],
  ['滚轮','拉近人物特写','双指缩放'],
  ['B','手机 · 联系、消费、拍照','游戏菜单 → 手机'],
  ['R / T','喝、吃或提袋 / 摇一摇','购物后点手持物旁的动作'],
  ['V / G','步行切换视角 / 俯瞰街区','点「视角」或在菜单选「俯瞰街区」'],
  ['M','打开地图，中键直接标记，右键查看选项','点小地图打开大地图'],
  ['J / N','城市委托 / 步行带路','点左上任务或菜单里的城市委托'],
  ['E / F','购物、交付等交互 / 上下车或骑车','走近出现操作提示，点「交互」「上车」或「骑车」'],
  ['C / V','车上按 C 循环切换近景 → 远景 → 驾驶席。V 直切驾驶席或返回','点「视角」按同一顺序循环切换'],
  ['车上环视','右键左右看，不影响转向。左键拖动或锁定时转头，稍后回正','滑动看两侧，稍后回正，不影响转向'],
  ['空格','转向拉手刹甩尾，松开恢复抓地力。地面胎印保留 1 分钟','转向时按住汽车油门上滑拉手刹，滑回松手刹。也可单按「手刹」'],
  ['↑ / ↓','WASD 驾驶，↑ 升挡、↓ 降挡。一挡按 ↓ 锁 M1，同按 ↑↓ 恢复自动','点「自动」锁挡，+ 升挡、− 降挡。再点挡位恢复自动'],
  ['动力漂移','后驱车在空地锁 M1 画小圈或 M2 画大圈。打满方向点按 W，反打画八字，无需手刹','后驱车在空地锁 M1 或 M2。打满方向点按油门，反打画八字，无需手刹'],
  ['H','步行叫车，驾驶按喇叭','试驾可在菜单叫车，上车后点喇叭'],
  ['单手辅助','在操作设置中选择竖屏驾驶方案','点方向起步，刹停再点继续。倒车请切双拇指'],
  ['O','调节灵敏度、引导、画质和声音','右上菜单 → 设置'],
]
function Guide({switchTo}) {
  const [cycling,showCycling]=useState(false)
  return <>
    <div className="sfb-quick">
      <button type="button" aria-expanded={cycling} style={{minHeight:44}} onClick={() => showCycling(!cycling)}>
        {cycling?'收起指南':'共享单车'}
      </button>
      <button onClick={() => switchTo('display')}>画质与灵敏度</button>
      <button onClick={() => switchTo('mod-workshop')}>模组工坊</button>
    </div>
    {cycling&&<h3>共享单车</h3>}
    <dl>{(cycling?cyclingControls:controls).map(([key,action,touch]) =>
      <div key={key}><dt><kbd>{key}</kbd></dt><dd>{action}</dd><dd>{touch}</dd></div>)}</dl>
    {cycling&&<>
      <p>在人行道上留出空位再下车。附近无法停车时，单车会自动归还站点。</p>
      <h3>取车点</h3>
      <p>{cyclingStations.map((title,i)=>
        <span key={title} style={{display:'inline-block'}}>{title}{i<cyclingStations.length-1?'、':''}</span>)}</p>
    </>}
    <small className="sfb-attribution">地图 © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a> · ODbL
      {import.meta.env.PROD&&<>　<a href="./LICENSE.txt" target="_blank" rel="noreferrer">代码许可</a>
       　<a href="./THIRD_PARTY_NOTICES.txt" target="_blank" rel="noreferrer">第三方组件</a></>}
    </small>
  </>
}

function Bulletin({news,refresh}) {
  return <div className="sfb-news">
    <div className="sfb-row"><span role="status">{news.message}</span>
      <button onClick={refresh} disabled={news.busy}>刷新公告</button></div>
    {news.items.map(({id,title,body,date},i) => <article key={id+i}>
      <time>{date}</time><h3>{title}</h3><p>{body}</p>
    </article>)}
  </div>
}

function useNews(active) {
  const [news,setNews] = useState({items:[],message:'',busy:false})
  const [refresh,bump] = useState(0)
  useEffect(() => {
    if (!active) return
    let current, last = 0
    async function update() {
      if (current || document.hidden || Date.now()-last < 300000) return
      if (navigator.onLine === false) {
        setNews(prev => ({...prev,busy:false,message:'已离线，网络恢复后再试。'}))
        return
      }
      last = Date.now()
      const controller = new AbortController()
      current = controller
      const timer = setTimeout(() => controller.abort(),8000)
      setNews(prev => ({...prev,message:'正在更新…',busy:true}))
      try {
        const items = await readNews(controller.signal)
        if (current) setNews({items,message:items.length ? '来自本站维护者' : '暂时没有新公告。',busy:false})
      } catch {
        if (current) setNews(prev => ({...prev,busy:false,message:'暂时无法更新公告。'}))
      } finally {clearTimeout(timer); current = null}
    }
    update()
    const timer = setInterval(update,300000)
    document.addEventListener('visibilitychange',update)
    window.addEventListener('online',update)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange',update)
      window.removeEventListener('online',update)
      current?.abort()
      current = null
    }
  },[active,refresh])
  return [news,() => bump(n => n + 1)]
}

function Menu({start,close}) {
  const dialog = useRef(null)
  useDialogViewport(dialog)
  const [tab,setTab] = useState(start)
  const [text,write] = useState('')
  const [photo,setPhoto] = useState(null)
  const [decoded,markDecoded]=useState(null)
  const [preview]=useState(createPreview)
  const [stats] = useState(snapshot)
  const [located,locate] = useState(false)
  const [publicIntake,enableIntake]=useState(false)
  const [topic,selectTopic]=useState('')
  useEffect(()=>{
    if (!servicesEnabled) return
    const request=new AbortController()
    publicIntakeAvailable(request.signal).then(enableIntake).catch(()=>{})
    return ()=>request.abort()
  },[])
  const [consent,approve] = useState(false)
  const [busy,setBusy] = useState('')
  const [message,say] = useState('')
  const sending = useRef(null)
  const [news,refresh] = useNews(servicesEnabled)
  const ready = reviewReady(text,photo,decoded)
  const contents = {topic,text,screenshot:photo,diagnostics:located ? stats : null}

  function edit() {approve(false); say('')}
  async function capture(automatic=false) {
    if(sending.current)return
    const ticket=preview.start(automatic)
    if(!ticket)return
    edit()
    setBusy('正在截取游戏画面…')
    let image
    try {
      // Do not let an unexpected capture result become a network image
      // or download target. Reuse the exporter's bounded JPEG check.
      image=report({text:'',screenshot:await takeFrame()}).screenshot
    } catch { /* Keep an already reviewed image on a failed retake. */ }
    if(!preview.finish(ticket))return
    if(image)setPhoto(image)
    else say(photo?'重拍失败，仍使用上一张截图。请核对或移除。':'未能截图，可重试或只保留文字。')
    setBusy('')
  }
  function removePhoto(failed=false){
    preview.remove()
    edit()
    markDecoded(null)
    setPhoto(null)
    setBusy('')
    if(failed)say('图片无法预览，已移除。你可以重试或只保留文字。')
  }
  useLayoutEffect(() => {
    const el = dialog.current
    el.showModal()
    // Delay one microtask so a StrictMode remount does not take two photos.
    let alive = true
    if (start === '反馈') queueMicrotask(() => {if (alive) capture(true)})
    return () => {alive = false; preview.cancel(); sending.current?.abort(); el.close()}
  },[start])

  function save() {
    if(!ready||busy)return
    try {
      const data = JSON.stringify(report(contents),null,2)
      download(new Blob([data],{type:'application/json'}),'深圳街景反馈.json')
      say('已请求下载本机副本，不会自动上传。')
    } catch { say('无法导出，请检查本机下载权限。') }
  }
  async function submit() {
    if (!servicesEnabled || !ready || busy || !consent || sending.current || (topic&&!publicIntake)) return
    const controller = new AbortController()
    sending.current = controller
    const timer = setTimeout(() => controller.abort(),15000)
    setBusy('正在提交…')
    say('')
    approve(false)
    try {
      const id = await sendReport(contents,consent,controller.signal)
      say('已提交给维护者，编号 ' + id)
      write('')
      preview.remove()
      markDecoded(null)
      setPhoto(null)
      selectTopic('')
      locate(false)
    } catch {
      say('没有收到提交确认。内容仍在本页，可先下载到本机。')
    } finally {
      clearTimeout(timer)
      sending.current = null
      setBusy('')
    }
  }
  const stop = e => e.stopPropagation()
  const switchTo = next => {if (!sending.current) close(next)}
  return <dialog className="sfb" ref={dialog} aria-label="深圳街景帮助与反馈"
    onCancel={e => {e.preventDefault(); switchTo(null)}} onKeyDown={stop} onKeyUp={stop}
    onWheel={stop} onPointerDown={stop} onPointerUp={stop} onClick={stop}>
    <header><h2>街景助手</h2>
      <button type="button" aria-label="关闭帮助" disabled={!!sending.current} onClick={() => switchTo(null)}>关闭 <kbd>Esc</kbd></button>
    </header>
    <nav aria-label="街景助手功能">
      {(servicesEnabled ? ['操作指南','反馈','社区公告'] : ['操作指南','反馈']).map(name => <button key={name} aria-pressed={tab === name}
        disabled={!!sending.current} onClick={() => {setTab(name); if (name === '反馈' && !photo && !busy && !text) capture(true)}}>
        {name}</button>)}
    </nav>
    <div className="sfb-body" key={tab}>
      {tab === '操作指南' ? <Guide switchTo={switchTo}/> : tab === '社区公告' ? <Bulletin news={news} refresh={refresh}/> :
        <div className="sfb-form">
          <ReportLinks/>
          <div className="sfb-review">
            <div className="sfb-picture">
              {photo && <img src={photo} alt="本机游戏画面预览，可移除"
                onLoad={e=>e.currentTarget.naturalWidth&&e.currentTarget.naturalHeight?markDecoded(photo):removePhoto(true)}
                onError={()=>removePhoto(true)}/>}
              <div className="sfb-row">
                <button disabled={!!busy} onClick={()=>capture()}>{photo ? '重新截图' : '添加截图'}</button>
                {photo && <>{ready&&<a download="深圳街景.jpg" href={photo}>下载图片</a>}
                  <button disabled={!!sending.current} onClick={() => removePhoto()}>移除截图</button></>}
              </div>
            </div>
            <label>本机草稿 · 遇到了什么问题？<span>{text.length} / 1500</span>
              <textarea rows={3} value={text} maxLength={1500} disabled={!!sending.current}
                autoComplete="off" autoCorrect="off" spellCheck={false}
                placeholder="记录复现步骤。请勿填写完整网址、邀请、私聊、密钥或个人信息。"
                onChange={e => {edit(); write(e.target.value)}}/>
            </label>
          </div>
          <p>截图只取游戏画布，隐藏界面、多人姓名与聊天气泡。请检查车牌、自定义内容和入镜人物，必要时移除截图。</p>
          <label className="sfb-check"><input type="checkbox" checked={located} disabled={!!busy}
            onChange={e => {edit(); locate(e.target.checked)}}/>附上游戏位置和性能数据</label>
          {located && <p className="sfb-data">X {stats.x} · Z {stats.z} · 朝向 {stats.yaw} rad · {stats.driving ? '驾驶 ' + stats.speed + ' m/s' : '步行'} · {stats.fps} FPS</p>}
          {publicIntake&&<label>公开工单　<select value={topic} disabled={!!busy} onChange={e=>{edit();selectTopic(e.target.value)}}>
            <option value="">仅发给维护者</option>
            {reportTopics.map(t=><option key={t}>{t}</option>)}
          </select></label>}
          {servicesEnabled && <label className="sfb-check"><input type="checkbox" checked={consent} disabled={!ready || !!busy}
            onChange={e => approve(e.target.checked)}/>
            我同意将{[text.trim() && '说明',photo && '截图',located && '游戏位置和性能数据'].filter(Boolean).join('、') || '以上反馈'}发送给本站维护者处理。{topic?'仅分类和编号会发往 Gitee 公开，并可能同步至 GitHub。':'不自动公开。'}</label>}
          <p>{servicesEnabled ? '下载仅供本机保留。' : '本站仅支持本机下载，不会上传反馈。'}请勿公开原始 JSON。关闭窗口会丢弃草稿。</p>
          <div role="status">{busy || (photo&&!ready?'正在读取本机截图…':message)}</div>
          <div className="sfb-row">
            <button onClick={save} disabled={!ready || !!busy}>下载到本机</button>
            <button className="sfb-submit" disabled={!servicesEnabled || !consent || !ready || !!busy} onClick={submit}>发送给维护者</button>
          </div>
        </div>}
    </div>
  </dialog>
}

export default function Feedback() {
  const {panel,portrait} = useSz()
  const [start,select] = useState('操作指南')
  function open(tab) {
    if (getState().panel || document.querySelector('dialog[open],.szscript-overlay,.life-mask')) return
    document.exitPointerLock?.()
    select(tab)
    set({panel:'feedback'})
  }
  useEffect(() => {
    const help = () => open('操作指南')
    const feedback = () => open('反馈')
    const shortcut = e => {
      if (!helpShortcut(e,getState().panel) || document.querySelector('dialog[open],.szscript-overlay,.life-mask')) return
      e.preventDefault()
      e.stopPropagation()
      open('操作指南')
    }
    window.addEventListener('sz-help',help)
    window.addEventListener('sz-feedback',feedback)
    window.addEventListener('keydown',shortcut)
    return () => {
      window.removeEventListener('sz-help',help)
      window.removeEventListener('sz-feedback',feedback)
      window.removeEventListener('keydown',shortcut)
      if (getState().panel === 'feedback') set({panel:null})
    }
  },[])
  if (panel && panel !== 'feedback' || !panel && portrait) return null
  return createPortal(panel === 'feedback'
    ? <Menu start={start} close={next => set({panel:next})}/>
    : <div className="sfb-launch">
        <button aria-keyshortcuts="Tab" onClick={() => open('操作指南')}>帮助 <kbd>Tab</kbd></button>
        <button title="在本机预览游戏截图并反馈" onClick={() => open('反馈')}>上报</button>
      </div>,document.body)
}
