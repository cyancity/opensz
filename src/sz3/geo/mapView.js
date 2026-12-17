// 坐标是 CSS 像素，绘制时才乘 DPR。打开地图总是先看当前街区。
export function neighbourhood(w,h,[cx,cz]){
  const short=Math.max(1,Math.min(w,h))
  const span=Math.min(148,Math.max(78,short*.19))
  return {cx,cz,w,h,pxPerU:short/span}
}
export function screenPoint(view,x,y){
  return [view.cx+(x-view.w*.5)/view.pxPerU,view.cz+(y-view.h*.5)/view.pxPerU]
}
export function focusPixel(view,x,y,scale,nextX=x,nextY=y){
  const [wx,wz]=screenPoint(view,x,y)
  view.pxPerU=scale
  view.cx=wx-(nextX-view.w*.5)/scale
  view.cz=wz-(nextY-view.h*.5)/scale
  return view
}
export function ruler(scale){
  const ideal=430/scale
  const unit=Math.pow(10,Math.floor(Math.log10(ideal)))
  const m=(ideal/unit<2?1:ideal/unit<5?2:5)*unit
  return {px:m*scale/5,text:m<1000?m+' m':(m/1000)+' km'}
}
export function validPin(pin,b){
  return pin?.kind==='pin'&&Array.isArray(pin.pos)&&pin.pos.length===2&&pin.pos.every(Number.isFinite)&&
    pin.pos[0]>=b.xmin&&pin.pos[0]<=b.xmax&&pin.pos[1]>=b.zmin&&pin.pos[1]<=b.zmax
}
