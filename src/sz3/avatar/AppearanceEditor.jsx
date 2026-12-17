import {useLayoutEffect,useRef,useState} from 'react'
import {Canvas} from '@react-three/fiber'
import Avatar from './Avatar.jsx'
import {hairCuts,skinTones,hairColors,trouserColors,normalizeAppearance,eyeHeight} from './appearance.js'
import {categories,outfits,outfitById} from './lookbook.js'
import {set,toast} from '../store.js'
import './appearance.css'

const builds=[['slim','清瘦'],['normal','匀称'],['athletic','健壮']]
const presets=[['female',165,'bob'],['female',170,'pony'],['male',180,'part']]
const palettes=[
  ['skin','肤色',skinTones,['瓷白','杏白','暖杏','自然','暖麦','小麦']],
  ['hairColor','发色',hairColors,['黑','深棕','咖啡','栗色','浅金','灰蓝']],
  ['pants','裤装',trouserColors,['藏蓝','墨黑','蓝灰','军绿','卡其','米白']]
]
function Preview({p,cloth}){
  const [yaw,turn]=useState(.25)
  const [close,zoom]=useState(false)
  const drag=useRef(null)
  const scale=close?4.36*180/p.height:1
  return <div className="av-stage"
    onPointerDown={e=>{if(drag.current||e.target.closest('button'))return;e.currentTarget.setPointerCapture(e.pointerId);drag.current=[e.pointerId,e.clientX,yaw]}}
    onPointerMove={e=>{if(drag.current?.[0]===e.pointerId)turn(drag.current[2]+(e.clientX-drag.current[1])*.022)}}
    onLostPointerCapture={e=>{if(drag.current?.[0]===e.pointerId)drag.current=null}}>
    <Canvas frameloop="demand" dpr={[1,1.7]} camera={{position:[0,0,.87],fov:30,near:.025,far:5}}
      gl={{alpha:true,antialias:true,powerPreference:'low-power'}}>
      <hemisphereLight args={['#f5faff','#dfbca2',1.65]}/>
      <directionalLight position={[2,3,3]} color="#fff1dc" intensity={2.1}/>
      <directionalLight position={[-2,2,-1]} color="#9cdfff" intensity={3}/>
      <group position-y={close?-(eyeHeight(p)-.012*p.height/180)*scale:-.195} rotation-y={yaw} scale={scale}>
        <Avatar preview appearance={p} cloth={cloth}/>
      </group>
    </Canvas>
    <button onClick={()=>zoom(!close)}>{close?'看全身':'看面部'}</button>
    <small>拖动旋转</small>
  </div>
}

function Catalogue({selected,choose,filter,onFilter}){
  const {gender,category}=filter
  const matches=outfits.filter(item=>(!gender||gender===item.gender)&&(!category||category===item.category))
  const list=useRef(null)
  useLayoutEffect(()=>{
    const grid=list.current
    const active=grid.querySelector('[aria-pressed=true]')
    grid.scrollTop=active?Math.max(0,active.offsetTop-(grid.clientHeight-active.offsetHeight)/2):0
  },[gender,category])
  return <>
    <div className="av-filter">
      <div role="group" aria-label="筛选身形">
        {[['','全部'],['female','女'],['male','男']].map(([key,text])=>
          <button key={key} aria-pressed={gender===key} onClick={()=>onFilter({...filter,gender:key})}>{text}</button>)}
      </div>
      <select aria-label="筛选场合" value={category} onChange={e=>onFilter({...filter,category:e.target.value})}>
        <option value="">所有场合</option>
        {categories.map(label=><option key={label}>{label}</option>)}
      </select>
      <small aria-live="polite">{matches.length} 套</small>
    </div>
    <div className="av-cards" ref={list} role="group" aria-label="整套造型">
      {matches.map(item=>{
        const {id,card,name,caption,category,gender}=item
        const active=id===selected
        return <button key={id} className="av-card" aria-pressed={active} onClick={()=>choose(item)}
          aria-label={name+' · '+(gender==='male'?'男':'女')+' · '+category+' · '+caption}>
          <span className="av-thumb" aria-hidden="true" style={{backgroundPosition:
            (card%6*20)+'% '+(Math.floor(card/6)*25)+'%'}}/>
          {active&&<span className="av-check" aria-hidden="true">✓</span>}
          <b>{name}</b><small>{category}</small>
        </button>
      })}
    </div>
  </>
}

function Customize({p,update,look,cloth,original,dye}){
  const row=(key,title,items)=><div className={'av-row av-'+key}><h3>{title}</h3><div>
    {items.map(([id,name])=><button key={id} aria-pressed={p[key]===id} onClick={()=>update({[key]:id})}>{name}</button>)}
  </div></div>
  return <div className="av-options">
          <div className="av-row"><h3>身形预设</h3><div>
            {presets.map(([gender,height,hair])=><button key={height} aria-pressed={p.height===height&&gender===p.gender} onClick={()=>update({gender,height,hair})}>{gender==='female'?'女':'男'} · {height}</button>)}
          </div></div>
          <div className="av-row"><h3>身高　{p.height} cm</h3>
            <input aria-label="身高" aria-valuetext={p.height+' 厘米'} type="range" min={150} max={200} value={p.height} onChange={e=>update({height:+e.target.value})}/>
          </div>
          {row('build','体型',builds)}
          {row('hair','发型',hairCuts)}
          {palettes.map(([k,name,colors,labels])=><div className="av-row av-palette" key={k}><h3>{name}</h3><div>{colors.map((color,i)=>
            <button key={color} aria-label={name+' · '+labels[i]} className="av-swatch" style={{'--swatch':color}} aria-pressed={p[k]===color} onClick={()=>update({[k]:color})}>
              <span aria-hidden="true">{p[k]===color?'✓':''}</span>{labels[i]}
            </button>
          )}</div></div>)}
          <div className="av-row"><h3>配饰</h3><div>
            <button aria-pressed={p.glasses} onClick={()=>update({glasses:!p.glasses})}>眼镜</button>
            {look&&look.detail!=='none'&&<button aria-pressed={p.details} onClick={()=>update({details:!p.details})}>套装配饰</button>}
          </div></div>
          <div className="av-row"><h3>背包</h3><div>
            <button aria-pressed={!p.bag} onClick={()=>update({bag:false})}>无</button>
            <button aria-pressed={p.bag&&p.pack==='sling'} onClick={()=>update({bag:true,pack:'sling'})}>斜挎</button>
            <button aria-pressed={p.bag&&p.pack==='books'} onClick={()=>update({bag:true,pack:'books'})}>双肩</button>
          </div></div>
          {look&&<div className="av-row"><h3>上衣</h3><div>
            <button aria-pressed={cloth===look.top} onClick={()=>dye(look.top)}>套装色</button>
            {original!==look.top&&<button aria-pressed={cloth===original} onClick={()=>dye(original)}>当前色</button>}
            <button onClick={()=>{update({look:null});dye(original)}}>初始款</button>
          </div></div>}
          <small>第一人称眼高 {Math.round(eyeHeight(p)*500)} cm。街区店铺可购买其他上衣颜色。</small>
        </div>
}

export default function AppearanceEditor({player,onClose}){
  const [p,change]=useState(()=>normalizeAppearance(player.appearance))
  const [cloth,dye]=useState(player.cloth)
  const [custom,edit]=useState(false)
  const [filter,onFilter]=useState({gender:'',category:''})
  const look=outfitById(p.look)
  const update=patch=>change(v=>normalizeAppearance({...v,...patch}))
  function choose(item){
    change(normalizeAppearance({look:item.id}))
    dye(item.top)
  }
  function revert(){
    change(normalizeAppearance(player.appearance))
    dye(player.cloth)
    onFilter({gender:'',category:''})
  }
  function apply(){
    set({appearance:p,cloth,panel:null})
    toast((look?.name??'外观已更新')+' · 身高 '+p.height+' cm')
  }
  return <div className="life-mask av-mask">
    <section className="life-panel av-panel" role="dialog" aria-label="定制外观" aria-modal="true">
      <header className="life-row"><h2>定制外观</h2><span aria-live="polite">{look?.name??'自定义'} · {p.height} cm</span><button aria-label="关闭" onClick={onClose}>×</button></header>
      <div className="av-body">
        <Preview p={p} cloth={cloth}/>
        <div className="av-sidebar">
          <div className="av-tabs" role="group" aria-label="外观编辑模式">
            <button aria-pressed={!custom} onClick={()=>edit(false)}>造型库</button>
            <button aria-pressed={custom} onClick={()=>edit(true)}>自定义</button>
          </div>
          {custom?<Customize {...{p,update,look,cloth,dye}} original={player.cloth}/>:
            <Catalogue selected={p.look} {...{choose,filter,onFilter}}/>}
        </div>
      </div>
      <footer className="life-row"><button onClick={revert}>撤销修改</button>
        <small>{look?.caption??'先试穿，保存后生效'}</small>
        <button className="life-primary" onClick={apply}>保存外观</button></footer>
    </section>
  </div>
}
