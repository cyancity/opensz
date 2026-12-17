const clip=v=>Math.max(1,Math.round(v))
export function fitPhoto(width,height,instant=false){
  if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||Math.min(width,height)<32||
     Math.max(width,height)>32768)throw Error('画面还没准备好')
  const cap=instant?1920:4096,pixels=instant?3000000:8388608
  const ratio=Math.min(1,cap/Math.max(width,height),Math.sqrt(pixels/(width*height)))
  return {width:clip(width*ratio),height:clip(height*ratio),scaled:ratio<1}
}

export function cleanCaption(text){
  if(typeof text!=='string')return ''
  const safe=text.slice(0,128).replace(/[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/gu,' ').replace(/\s+/gu,' ')
  if(typeof Intl.Segmenter==='function'){
    const words=new Intl.Segmenter('zh',{granularity:'grapheme'}).segment(safe)
    return Array.from(words,item=>item.segment).slice(0,18).join('')
  }
  return Array.from(safe).slice(0,18).join('')
}

function encode(canvas,quality){
  return new Promise((resolve,reject)=>{
    let done=false
    const timer=setTimeout(()=>finish(null),6500)
    function finish(blob){
      if(done)return
      done=true
      clearTimeout(timer)
      canvas.width=canvas.height=1
      if(!blob?.size||blob.type!=='image/jpeg')reject(Error('照片压缩失败，请重拍。'))
      else resolve(blob)
    }
    try{canvas.toBlob(finish,'image/jpeg',quality)}catch{finish(null)}
  })
}

// Copy synchronously in the renderer's after-effect, before the default
// framebuffer is discarded. There is no DOM, screen or microphone capture.
export function copyFrame(source,create=()=>document.createElement('canvas')){
  const {width,height,scaled}=fitPhoto(source.width,source.height)
  const canvas=create()
  canvas.width=width;canvas.height=height
  try{
    const ctx=canvas.getContext('2d',{alpha:false})
    if(!ctx)throw Error()
    ctx.drawImage(source,0,0,width,height)
    return encode(canvas,.955).then(blob=>({blob,width,height,scaled}))
  }catch{
    canvas.width=canvas.height=1
    throw Error('无法读取这一帧。')
  }
}

// The original is never painted over. Only an explicit custom dedication and
// generic city lettering are added, never an account name, location or clock.
export function instantPrint(image,text,create=()=>document.createElement('canvas')){
  const {width:w,height:h}=fitPhoto(image.naturalWidth,image.naturalHeight,true)
  const canvas=create()
  const pad=Math.ceil(Math.min(w,h)*.062),foot=Math.ceil(w*.194)
  const width=canvas.width=w+pad*2,height=canvas.height=h+pad+foot
  try{
    const ctx=canvas.getContext('2d',{alpha:false})
    if(!ctx)throw Error()
    const bg=ctx.createLinearGradient(0,0,width,height)
    bg.addColorStop(0,'#fffdf3');bg.addColorStop(1,'#efe6d1')
    ctx.fillStyle=bg;ctx.fillRect(0,0,width,height)
    ctx.drawImage(image,pad,pad,w,h)
    ctx.fillStyle='#fda55c13';ctx.fillRect(pad,pad,w,h)
    ctx.strokeStyle='#61483334'
    ctx.lineWidth=Math.max(1,w*.001)
    ctx.strokeRect(pad,pad,w,h)
    const bottom=pad+h
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.direction='ltr'
    ctx.font='600 '+Math.round(w*.045)+'px system-ui, sans-serif'
    ctx.fillStyle='#203e47'
    ctx.fillText(cleanCaption(text).trim()||'把这一刻，留在福田',width/2,bottom+foot*.4,w*.94)
    ctx.font='600 '+Math.round(w*.021)+'px system-ui, sans-serif'
    ctx.fillStyle='#516a72'
    ctx.fillText('S H E N Z H E N    /    F U T I A N',width/2,bottom+foot*.755,w*.65)
    ctx.strokeStyle='#ca775d';ctx.lineWidth=w*.003
    ctx.beginPath()
    const mid=bottom+foot*.755
    for(const j of [-1,1]){
      const x=width/2+j*w*.286
      ctx.moveTo(x,mid);ctx.lineTo(x+j*w*.105,mid)
    }
    ctx.stroke()
    return encode(canvas,.94)
  }catch{
    canvas.width=canvas.height=1
    throw Error('相纸暂时不可用，原图还在。')
  }
}
