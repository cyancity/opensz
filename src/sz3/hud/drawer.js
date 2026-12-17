// 只监听当前抽屉。定时器不随 HUD 的时钟刷新而重置。
export function watchDrawer(doc,drawer,close){
  const zone='[data-hud-control="'+drawer+'"]'
  const trigger=doc.querySelector(zone+'[aria-expanded=true],'+zone+' [aria-expanded=true]')
  let timer
  const dismiss=()=>{
    clearTimeout(timer)
    if(doc.activeElement?.closest?.(zone))trigger?.focus({preventScroll:true})
    close()
  }
  const restart=()=>{
    clearTimeout(timer)
    timer=setTimeout(()=>{
      if(drawer==='menu'&&doc.querySelector(zone+' [data-park-card]'))restart()
      else dismiss()
    },4000)
  }
  const handle=e=>{
    if(e.key==='Escape')return dismiss()
    if(e.target.closest?.(zone))restart()
    else if(e.type==='pointerdown'||e.type==='focusin'||e.type==='click')close()
  }
  const events=['pointerdown','pointermove','focusin','keydown','scroll','click']
  for(const type of events)doc.addEventListener(type,handle,true)
  restart()
  return ()=>{
    clearTimeout(timer)
    for(const type of events)doc.removeEventListener(type,handle,true)
  }
}
