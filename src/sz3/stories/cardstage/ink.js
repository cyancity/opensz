// All artwork is drawn locally, with no font, texture or image dependency.
export function brush(ctx){
  function paint(fill,stroke,width){
    if(fill){ctx.fillStyle=fill;ctx.fill()}
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}
  }
  function poly(points,fill,stroke,width=1){
    ctx.beginPath()
    points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))
    ctx.closePath()
    paint(fill,stroke,width)
  }
  function line(points,stroke,width=1,dash=[]){
    ctx.beginPath()
    points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))
    if(dash.length)ctx.setLineDash(dash)
    paint(null,stroke,width)
    if(dash.length)ctx.setLineDash([])
  }
  function circle(x,y,r,fill,stroke,width=1){
    ctx.beginPath()
    ctx.arc(x,y,r,0,Math.PI*2)
    paint(fill,stroke,width)
  }
  function rect(x,y,w,h,fill){
    ctx.fillStyle=fill
    ctx.fillRect(x,y,w,h)
  }
  function shade(y1,y2,...list){
    const g=ctx.createLinearGradient(0,y1,0,y2)
    list.forEach((c,i)=>g.addColorStop(i/(list.length-1),c))
    return g
  }
  function star(x,y,r,color){
    poly([[x-r,y],[x-1,y-1],[x,y-r*1.25],[x+1,y-1],[x+r,y],[x+1,y+1],[x,y+r*1.25],[x-1,y+1]],color)
  }
  function isolate(fn,alpha=1){
    ctx.save()
    ctx.globalAlpha*=alpha
    fn()
    ctx.restore()
  }
  function crop(x,y,w,h){
    ctx.beginPath()
    ctx.rect(x,y,w,h)
    ctx.clip()
  }
  return {ctx,poly,line,rect,circle,shade,isolate,crop,star}
}
