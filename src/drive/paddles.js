// Geometry in the touch controls' safe-area coordinates. In a short
// landscape viewport the door and horn are already on the outer edge.
// Place that paddle one column in, above the handbrake.
export function paddleBounds(w,h,layout,mirror=false){
  const bounds={left:14,right:14,y:Math.round(h*.48)}
  if(!layout)return bounds
  const {buttons,portrait}=layout
  const top=button=>h-button.bottom-button.height
  const nearest=Math.min(...Object.values(buttons).map(top))
  const side=mirror?'left':'right'
  if(portrait){
    bounds.y=Math.min(h*.445,Math.max(176,h-384),nearest-32)
  }else if(bounds.y+32>nearest){
    bounds[side]=Math.ceil((mirror?buttons.car.left+buttons.car.width:w-buttons.car.left)+12)
    bounds.y=Math.min(h*.47,top(buttons.park)-32)
  }
  return bounds
}

export function paddleStatus(v,touch){
  if(v.launchReady)return touch?'弹射 READY · 保持油门，松脚刹':'弹射 READY · 按住 W，松 S'
  if(v.launchHold>0)return touch?'弹射蓄力 · 油门 + 脚刹 2 秒':'弹射蓄力 · 按住 W+S 2 秒'
  if(v.launchDrive>0)return '弹射起步'
  if(v.paddleNote){
    if(v.paddleNote.startsWith('已锁定')&&v.spec.drive==='rwd'&&v.gear<=2&&v.speed<10&&v.condition>30)
      return touch?'M'+v.gear+' · 打满方向，点按油门起漂':'M'+v.gear+' · 打满方向，点按 W 起漂'
    return v.paddleNote
  }
  if(v.manual&&v.throttle>.7&&v.gear<v.spec.gears.length&&v.engineRpm>=v.spec.redline*.985)
    return touch?'升挡 +':'按 ↑ 升挡'
  if(v.coldStart>.12&&!v.throttle&&!v.brake&&Math.abs(v.speed)<.1)return '冷启动'
  return ''
}
