import {useLayoutEffect,useRef,useState} from 'react'
import {capturePhoto,portraitFor} from '../postcard/capture.js'
import {pocket,phoneLens} from './state.js'
import {playHandSound} from './sound.js'
import {Glyph} from './Shop.jsx'
import Rescue from '../motoring/Rescue.jsx'
import Viewfinder from './Viewfinder.jsx'
import {fmtTime,set} from '../store.js'
import {Places,Friends,Wallet,stores} from './PhoneApps.jsx'
import {PostcardBook,PostcardResult,postcards,resumePage,clearPage,Stroll} from '../stories/gate.jsx'
import {yuan} from '../life/economy.js'
import {LOC_MAP} from '../locations.js'
import {drive} from '../../drive/store.js'
export {Glyph} from './Shop.jsx'

const close=()=>set({panel:null})
const titles={start:'随身手机',friends:'联系朋友',stores:'附近商店',money:'钱包明细',camera:'街景照片',rescue:'道路救援',postcard:'城市相册'}

function Original({photo,retake,preview}){
  const [confirm,ask]=useState(false)
  const {image,player,filename}=photo
  if(preview&&!player)return <div className="frame-last">
    <button onClick={preview} aria-label="查看刚拍的照片"><img src={image} alt=""/></button>
    <a download={filename} href={image}>保存到本机</a>
  </div>
  return <>
    <div className="phone-save"><button onClick={retake}>重拍</button>
      {player&&!confirm?<button onClick={()=>ask(true)}>保存到本机</button>:
        <a download={filename} href={image} onClick={()=>ask(false)}>
          {player?'已获同意，下载':'保存到本机'}</a>}
    </div>
    <p role={player?'status':undefined}>{player?'下载原图前，请另行征得对方同意。重拍合影需重新邀请。':'想保留原图，可以先下载到设备。'}</p>
  </>
}

export default function Phone({state,contact,camera}){
  const dialog=useRef(null),snapshot=useRef(null)
  const [page,open]=useState(()=>camera||phoneLens.guest||phoneLens.pair?'view':resumePage()),[error,failed]=useState('')
  const [clean,hide]=useState(!!camera?.clean)
  const [portrait,setPortrait]=useState(()=>portraitFor(phoneLens))
  const [photo,setPhoto]=useState(null)
  const image=photo?.image
  const [busy,lock]=useState(false)
  const paidAt=useRef(-Infinity)
  function guardReceipt(){paidAt.current=performance.now()}
  function isRecent(){return performance.now()-paidAt.current<480}
  const shop=stores.includes(LOC_MAP[state.near])?LOC_MAP[state.near]:null
  useLayoutEffect(()=>{
    const el=dialog.current,guest=phoneLens.guest
    el.showModal()
    pocket.use('phone')
    playHandSound('phone')
    return ()=>{
      snapshot.current=null
      phoneLens.pair?.cancel()
      phoneLens.pair=null
      guest?.cancel()
      pocket.hide(false)
      pocket.closePhone()
      clearPage()
      postcards.closePhone()
      el.close()
    }
  },[])
  useLayoutEffect(()=>{dialog.current.scrollTop=0},[page])
  function leavePreview(next){
    if(photo?.player){
      setPhoto(null)
      if(next==='view')postcards.clearPreview()
      else postcards.closePhone()
    }
    if(next!=='view')phoneLens.guest?.cancel()
    open(next)
  }
  async function snap(){
    if(snapshot.current)return
    const job={}
    snapshot.current=job
    lock(true);failed('')
    try{
      playHandSound('photo')
      const preview=await capturePhoto(phoneLens,portrait,postcards,()=>snapshot.current===job)
      if(snapshot.current!==job)return
      setPortrait(null)
      setPhoto({...preview,filename:'OpenSZ-'+Date.now()+'.jpg'})
      // 合影邀请只能消费一次，保留原有确认和下载流程。
      if(preview.player||phoneLens.guest)open('camera')
    }catch{
      if(snapshot.current===job){
        hide(false)
        failed(portrait?'这次没拍成，请返回同行重新邀请。':'相机暂时不可用，请重试。')
      }
    }
    finally{
      if(snapshot.current===job){
        snapshot.current=null
        lock(false)
      }
    }
  }
  const app=(icon,label,action)=><button className={'phone-app app-'+icon} onClick={action}>
    <i><Glyph name={icon} size={24}/></i>{label}</button>
  return <dialog ref={dialog} className={page==='stroll'?'stroll-window':'hand-phone photo-keep'} data-page={page} data-clean={clean&&page==='view'} data-first={state.camMode==='first'} aria-label="随身手机"
    onCancel={e=>{e.preventDefault();close()}} onPointerDown={e=>{if(e.target===dialog.current&&!isRecent())close()}}
    onClickCapture={e=>{
      if(e.detail&&isRecent()){e.preventDefault();e.stopPropagation()}
    }}>
    {page==='stroll'?<Stroll exit={()=>{clearPage();open('start')}} onClose={close}/>:page==='view'?<Viewfinder atStore={!!shop} snap={snap} busy={busy} error={error}
      close={close} toggleHud={()=>hide(value=>!value)}
      back={()=>{if(portrait||phoneLens.pair||drive.mode==='drive')return close();phoneLens.guest?.cancel();failed('');open(image?'camera':'start')}}>
      {image&&!busy&&<Original photo={photo} retake={()=>leavePreview('view')} preview={()=>open('camera')}/>}
    </Viewfinder>:<div className="phone-body">
      <div className="phone-status"><strong>{fmtTime(state.minute)}</strong><span>第 {state.day} 天</span></div>
      <header>{page!=='start'&&drive.mode!=='drive'&&<button className="hand-x" aria-label="返回手机首页" onClick={()=>leavePreview('start')}>
        <Glyph name="back"/></button>}<h2>{titles[page]}</h2>
        <button className="hand-x" aria-label="放下手机" onClick={close}><Glyph name="close"/></button></header>
      {page==='start'&&<>
        <button className="phone-money" onClick={()=>open('money')}>
          <span>钱包余额 <small>查看收支 ›</small></span><b>{yuan(state.money)}</b>
        </button>
        {shop&&<button className="phone-line" onClick={()=>set({panel:shop.id})}>
          <span><small>你在这里</small>{shop.name}</span><b>选购</b></button>}
        <div className="phone-apps">
          {app('person','联系朋友',()=>open('friends'))}
          {app('bag','附近商店',()=>open('stores'))}
          {app('photo','拍照',()=>open('view'))}
          {app('pin','道路救援',()=>open('rescue'))}
        </div>
        <button className="phone-line phone-journal" data-app="stroll" onClick={()=>open('stroll')}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#b4f5df" strokeWidth="1.65" aria-hidden="true">
            <path d="M3 5 9 3l6 2 6-2v16l-6 2-6-2-6 2ZM9 3v16m6-14v16"/>
            <path d="M5 15q3-8 7-4t7-2" stroke="#ffce8d" strokeDasharray="2 2"/>
          </svg><span>城市漫游<small>随走随停 · 福田手记</small></span><b>›</b>
        </button>
        <button className="phone-line phone-album" onClick={()=>open('postcard')}>
          <Glyph name="photo"/><span>城市相册<small>边走边拍 · 福田五景</small></span><b>›</b>
        </button>
      </>}
      {page==='postcard'&&<PostcardBook onClose={close} onCamera={()=>open('view')}/>}
      {page==='rescue'&&<Rescue onClose={close} onPaid={guardReceipt}/>}
      {page==='friends'&&<Friends contact={contact}/>}
      {page==='money'&&<Wallet state={state}/>}
      {page==='stores'&&<Places near={state.near}/>}
      {page==='camera'&&<>
        <img className="phone-shot" alt="本次拍摄的街景" src={image}/>
        {!photo.player&&phoneLens.guest?.result(image)}
        <PostcardResult image={image} onBook={()=>leavePreview('postcard')}/>
        <Original photo={photo} retake={()=>leavePreview('view')}/>
      </>}
      {error&&<p role="alert">{error}</p>}
    </div>}
    {busy&&<div className="phone-flash" role="status">拍摄中…</div>}
  </dialog>
}
