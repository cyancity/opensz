import React,{useEffect,useState} from 'react'
import {cleanCaption,instantPrint} from './print.js'

function useObjectURL(blob){
  const [entry,assign]=useState(null)
  useEffect(()=>{
    if(!blob)return
    const url=URL.createObjectURL(blob)
    assign({blob,url})
    return ()=>URL.revokeObjectURL(url)
  },[blob])
  return entry?.blob===blob?entry?.url:''
}

function usePrint(original,text,enabled){
  const [output,assign]=useState(null)
  useEffect(()=>{
    if(!original||!enabled){assign(null);return}
    let active=true,image
    const timeout=setTimeout(()=>{
      image=new Image()
      image.onload=async()=>{
        if(!active)return
        try{
          const blob=await instantPrint(image,text)
          if(active)assign({text,original,blob})
        }catch{if(active)assign({text,original,error:true})}
      }
      image.onerror=()=>{if(active)assign({text,original,error:true})}
      image.src=original
    },220)
    return ()=>{
      active=false
      clearTimeout(timeout)
      if(image)image.onload=image.onerror=null
    }
  },[original,text,enabled])
  return enabled&&output?.text===text&&output.original===original?output:null
}

export default function Review({photo,again,close}){
  const [film,style]=useState(false)
  const [caption,write]=useState('')
  const original=useObjectURL(photo.blob)
  const print=usePrint(original,caption,film)
  const framed=useObjectURL(print?.blob)
  const words=['天台见，老地方。','风吹到这里，刚好。','下次再一起看。']
  const file=film?framed:original
  return <div className="mc-review">
    <div className="mc-image">
      {(framed||original)&&<img src={framed||original} alt={framed?'天台拍立得预览':'天台原图预览'}/>}
    </div>
    <div className="mc-sheet">
      <p className="mc-kicker">福田天台　 /　留在这一刻</p>
      <h2>{film?'写给下一次见面':'拍好啦'}</h2>
      <div className="mc-tabs">
        <button type="button" data-mc-action="original" aria-pressed={!film} onClick={()=>style(false)}>原图</button>
        <button type="button" data-mc-action="instant" aria-pressed={film} onClick={()=>style(true)}>拍立得</button>
      </div>
      {film?<div className="mc-write">
        <label>纪念短句 · 最多 18 个字
          <input autoComplete="off" autoCorrect="off" spellCheck={false} maxLength={96} value={caption}
            placeholder="把这一刻，留在福田" onChange={e=>write(cleanCaption(e.target.value))}/>
        </label>
        <div className="mc-words">
          {words.map(line=><button type="button" key={line} onClick={()=>write(line)}>{line}</button>)}
        </div>
        <small role="status">{print?.error?'相纸生成失败，原图仍可下载。':!framed?
          '正在印制，原图会保留。':'短句只印在这版上，请勿填写私人信息。'}</small>
      </div>:<p>{photo.width} × {photo.height}　{photo.scaled?'已按设备限制缩小':'原画布尺寸'}</p>}
      <p>仅本次预览。没有上传或自动保存。重拍、关闭会清除未下载的照片。</p>
      <div className="mc-save">
        {file?<a href={file} download={film?'futian-instant.jpg':'futian-roof.jpg'} data-mc-action="download"
          className="mc-yes">下载{film?'拍立得':'原图'}</a>:<button type="button" disabled>准备照片</button>}
        <button type="button" data-mc-action="again" onClick={again}>再拍</button>
        <button type="button" data-mc-action="done" onClick={close}>完成</button>
      </div>
      <small>也可长按预览图，使用设备的存图功能。</small>
    </div>
  </div>
}
