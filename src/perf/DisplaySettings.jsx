import {useEffect,useRef,useState,useSyncExternalStore} from 'react'
import {useSz,set,saveNow,getState} from '../sz3/store.js'
import {prefs,subscribeQuality,quality,editQuality,resetQuality,names,distanceUnits,wantsAA,initialAA,targetRate} from './settings.js'
import {useRangeInput} from './rangeInput.js'
import {metrics} from './CityRenderer.jsx'
import {AudioSettings,ControlSettings,resetInput} from './InputSettings.jsx'
import './display.css'

const modes=[['natural','自然'],['soft','柔和'],['linear','线性']]
const tiers=['自动',...names,'自定']
const pct=n=>Math.round(n*100)+'%'
const close=()=>set({panel:null})
const custom=patch=>editQuality({preset:'custom',...patch})
const pages=[['feel','镜头手感'],['quality','画面质量'],['perf','性能'],['controls','操作'],['audio','声音'],['about','关于']]

function Row({title,children,hint}){
  return <div className="ds-row"><div><b>{title}</b>{hint&&<small>{hint}</small>}</div>{children}</div>
}
function Range({title,k,from,to,step,format=pct,hint,visual=false}){
  const n=quality[k]
  const range=useRangeInput(value=>(visual?custom:editQuality)({[k]:value}))
  return <Row title={title} hint={hint}><label>
    <input type="range" aria-label={title} aria-valuetext={format(n)} value={n} min={from} max={to} step={step}
      {...range}/>
    <output>{format(n)}</output>
  </label></Row>
}
function LiveNumbers({inPanel=false}){
  const [,tick]=useState(0)
  useEffect(()=>{const id=setInterval(()=>tick(x=>x+1),750);return ()=>clearInterval(id)},[])
  const m=metrics
  return <div className={inPanel?'ds-live':'ds-monitor'}>
    <b>{m.fps?Math.round(m.fps):'—'} FPS</b>
    <span>{m.width||'—'} × {m.height||'—'}</span>
    <span>P95 {m.p95?m.p95.toFixed(1):'—'} ms</span>
    {inPanel&&<>
      <span>{names[quality.tier]} · {pct(quality.scale)}</span>
      <span>{m.msaa?(m.samples?m.samples+'× MSAA':'MSAA'):'未开 MSAA'}</span>
      {m.gpu>0&&<span>GPU {m.gpu.toFixed(1)} ms</span>}
      {m.heap>0&&<span>JS 堆 {Math.round(m.heap)} MB</span>}
      <span>{m.draws} 次绘制</span>
      {m.latency>0&&<span>输入至提交 {m.latency.toFixed(1)} ms</span>}
    </>}
  </div>
}

function Settings({roof,options}){
  const [tab,switchTab]=useState('feel')
  const [resetFailed,setResetFailed]=useState(false)
  function resetTab(){
    if(tab==='controls')setResetFailed(!resetInput.controls(!roof))
    else (resetInput[tab]||resetQuality)()
  }
  const root=useRef(null)
  const reload=wantsAA(options)!==initialAA
  useEffect(()=>{
    const dialog=root.current
    const previous=document.activeElement
    if(document.pointerLockElement)document.exitPointerLock()
    dialog.showModal()
    return ()=>{dialog.close();previous?.focus?.({preventScroll:true})}
  },[])
  const current=quality.preset==='auto'?0:quality.preset==='custom'?5:Number(quality.preset)+1
  return <dialog className="ds-panel" ref={root} aria-label="游戏设置" onCancel={e=>{e.preventDefault();close()}}
    onClick={e=>{if(e.target===root.current){const b=e.target.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)close()}}}>
    <header><h2>游戏设置</h2><button onClick={close} aria-label="关闭">×</button></header>
    {!roof&&new URLSearchParams(location.search).get('npc')==='1'&&
      <button type="button" onClick={()=>{close();setTimeout(()=>window.dispatchEvent(new Event('sz-npc-settings')),0)}}>街坊对话与隐私设置</button>}
    <nav aria-label="设置分类">{pages.map(([k,label])=>
      <button key={k} aria-pressed={tab===k} onClick={()=>switchTab(k)}>{label}</button>)}</nav>
    <section key={tab}>
    {tab==='controls'?<>
      {resetFailed&&<p role="alert">本机保存失败，原设置仍有效</p>}
      <ControlSettings roof={roof}/>
    </>:tab==='audio'?<AudioSettings/>:tab==='about'?<>
      <b>来了就是深圳人 · OpenSZ</b>
      <p>深圳福田中心区街景。建筑、道路和玩法均有简化。</p>
      <button onClick={()=>{close();setTimeout(()=>window.dispatchEvent(new Event('sz-credits')),0)}}>
        地图数据 © OpenStreetMap 贡献者
      </button>
      <p>点上方署名查看制作与许可。</p>
    </>:tab==='feel'?<>
      <Range title="左右灵敏度" k="horizontal" from={.1} to={2} step={.01} hint="只调鼠标横向"/>
      <Range title="上下灵敏度" k="vertical" from={.35} to={1.5} step={.01}/>
      <div className="ds-segments ds-turn" aria-label="左右灵敏度预设">{[[.45,'精细'],[.68,'舒缓'],[1,'原速']].map(([gain,label])=>
        <button key={label} aria-pressed={quality.horizontal===gain} onClick={()=>editQuality({horizontal:gain})}>{label} {pct(gain)}</button>)}</div>
      <Range title="鼠标灵敏度" k="sensitivity" from={.25} to={3} step={.05} hint="同时影响两个方向"/>
      <Range title="触屏灵敏度" k="touchSensitivity" from={.25} to={3} step={.05}/>
      <div className="ds-segments">{modes.map(([id,name])=><button key={id} aria-pressed={quality.curve===id} onClick={()=>editQuality({curve:id})}>{name}</button>)}</div>
      <p>{quality.curve==='linear'?'拖动距离相同，转过的角度也相同。':quality.curve==='soft'?'减轻快速抬头和低头的幅度，方便缓慢扫过街景。':'慢拖微调，快拖转身。靠近上下极限会逐渐放慢，反向马上响应。'}</p>
      <Range title="快速转头回弹" hint="调至 0% 可关闭" k="rebound" from={0} to={1} step={.01}/>
      <Range title="第一人称视野" k="fov" from={54} to={96} step={1} format={n=>n+'°'}/>
      <p>左键或触屏拖动空白处转镜头。单击街景锁定鼠标，按 Esc 释放。</p>
      {!roof&&<p>按住右键原地环视，松开回正。车上环视不影响转向。用左键、锁定鼠标或触屏转头，镜头稍后回正。</p>}
    </>:tab==='quality'?<>
      <div className="ds-segments">{tiers.map((name,i)=><button key={name} aria-pressed={current===i} onClick={()=>editQuality({preset:i===0?'auto':i===5?'custom':String(i-1)})}>{name}</button>)}</div>
      <p>{!current?'自动根据帧耗时调整清晰度和细节，手动改动单项会切换到自定。':'保留完整任务、碰撞和车流规则。档位只改变画面的绘制细节。'}</p>
      <Range title="渲染比例" k="scale" from={.5} to={1.25} step={.05} visual/>
      {!roof&&[['distance','可视距离'],['shadows','动态阴影'],['traffic','车流细节'],['effects','碰撞特效']].map(([k,title])=>
        <Row key={k} title={title}><select aria-label={title} value={quality[k]} onChange={e=>custom({[k]:Number(e.target.value)})}>
          {names.map((n,i)=><option key={i} value={i}>{k==='distance'?n+' · '+distanceUnits[i]*5+' m':i===0&&k!=='traffic'?'关闭':n}</option>)}
        </select></Row>)}
      {!roof&&<Row title="街头天气" hint="只影响本机画面，极低特效下关闭">
        <select aria-label="街头天气" value={options.weather} onChange={e=>editQuality({weather:e.target.value})}>
          <option value="clear">晴朗</option><option value="after">雨后</option><option value="rain">细雨</option>
        </select>
      </Row>}
      <Row title="抗锯齿" hint="切换采样需要重载"><select aria-label="抗锯齿" value={options.aa} onChange={e=>editQuality({aa:e.target.value})}>
        <option value="auto">自动</option><option value="off">关闭</option><option value="msaa">MSAA</option>
      </select></Row>
    </>:<>
      <LiveNumbers inPanel/>
      <label className="ds-row ds-toggle">
        <span><b>显示帧率</b><small>常驻画面左下角</small></span>
        <input type="checkbox" role="switch" aria-label="显示帧率" checked={options.stats} onChange={e=>editQuality({stats:e.target.checked})}/>
      </label>
      <Row title="自动调节目标" hint="自动画质使用"><select aria-label="自动调节目标" value={options.target} onChange={e=>editQuality({target:Number(e.target.value)})}>
        <option value="0">自动{options.target?'':' · '+targetRate()}</option>{[60,100,144,200,400].map(f=><option key={f} value={f}>{f} FPS</option>)}
      </select></Row>
      <p>游戏没有额外限帧。实际帧率还取决于浏览器、刷新率、分辨率和设备负载。P95 显示 95% 的帧间隔低于多少毫秒。</p>
    </>}
    </section>
    <footer>{tab!=='about'&&<button onClick={resetTab}>恢复默认</button>}
      {reload&&<button disabled={!!getState().job||getState().saveError} onClick={()=>{saveNow();if(!getState().saveError)location.reload()}}>重载应用抗锯齿</button>}
      <button className="done" onClick={close}>完成</button></footer>
  </dialog>
}

export default function DisplaySettings({roof}){
  const {panel}=useSz()
  const options=useSyncExternalStore(subscribeQuality,prefs)
  useEffect(()=>{
    function handle(e){
      if(e.repeat||e.altKey||e.ctrlKey||e.metaKey)return
      const open=getState().panel==='display'
      if(open&&document.querySelector('.tc-editor[open]'))return
      if(open&&(e.key==='Escape'||e.code==='KeyO')){
        e.preventDefault();e.stopImmediatePropagation();close()
      }else if(open){
        e.stopImmediatePropagation()
      }else if(e.code==='KeyO'&&!document.querySelector('dialog[open]')&&!getState().panel&&!getState().ride&&!/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName)){
        e.preventDefault();set({panel:'display'})
      }
    }
    window.addEventListener('keydown',handle,true)
    return ()=>window.removeEventListener('keydown',handle,true)
  },[])
  return <>{panel==='display'&&<Settings roof={roof} options={options}/>}
    {options.stats&&!panel&&<LiveNumbers/>}</>
}
