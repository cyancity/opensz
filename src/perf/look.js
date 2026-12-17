import {quality} from './settings.js'

// 用屏幕 CSS 像素累计拖动量。物理鼠标锁定时只消费相对值，避免绝对值和增量重复。
// 移动事件直接改角度，渲染使用最新姿态，指针移动不会排进 React 或缓动队列。
export const lookInput={at:0,sequence:0}
export function radiansForDrag(delta,touch=false,gain=1,vertical=false){
  return delta*(touch?quality.touchSensitivity*.0056:quality.sensitivity*.00365)*gain*(vertical?quality.vertical:touch?1:quality.horizontal)
}

// 浏览器锁鼠、切屏时可能一次报出整屏位移。按帧限制纵向输入，丢掉多余量，
// 不补到下一帧。正反向分开计数，撞到边界后同帧回拉仍有额度。
export const MAX_PITCH_STEP=.12
export function makePitchGuard(win){
  let up=0,down=0,scheduled=false
  function reset(){up=down=0;scheduled=false}
  return (dy,touch=false,scale=radiansForDrag(1,touch,1.23,true))=>{
    if(!dy||!Number.isFinite(dy))return 0
    if(!scheduled&&win.requestAnimationFrame){
      scheduled=true
      win.requestAnimationFrame(reset)
    }
    const used=dy>0?down:up
    const amount=Math.min(Math.abs(dy)*scale,MAX_PITCH_STEP-used)
    if(scheduled){
      if(dy>0)down+=amount
      else up+=amount
    }
    return amount===Math.abs(dy)*scale?dy:Math.sign(dy)*amount/scale
  }
}

// 按每秒 CSS 像素计算增益，使用连续曲线。只平滑增益，位移不排队、不补帧。
// 用指数函数在本次事件区间内的平均值积分，使 125/1000Hz 鼠标的转角相近。
export function makeLookCurve(){
  let time=null,gain=1,prevX=0,prevY=0
  function reset(at=null){time=at;gain=1;prevX=0;prevY=0}
  function sample(dx,dy,at,touch=false,curve=quality.curve){
    const gap=time==null?0:at-time
    time=at
    if(curve==='linear'){gain=1;return 1}
    if(gap>90||dx*prevX+dy*prevY<0)gain=1
    prevX=dx;prevY=dy
    const dt=gap>0&&gap<=90?Math.max(.5,gap):gap===0&&gain!==1?1:8
    const speed2=(dx*dx+dy*dy)*1e6/(dt*dt)
    const pivot=touch?420:620
    const t=speed2/(speed2+pivot*pivot)
    const target=curve==='soft'?.58+.47*t:.73+.50*t
    const a=dt/(curve==='soft'?30:18)
    const change=(target-gain)*(-Math.expm1(-a))
    gain+=change
    return target-change/a
  }
  return {sample,reset}
}

// 步行俯仰范围（弧度，正值为仰视）。第三人称是绕人物头部的环绕镜头：
// 俯视到约 72° 为止，仰视到约 34° 为止，再往上镜臂只会贴地收短，不让镜头
// 转离人物。第一人称就是眼睛，可以低头看脚、抬头看楼顶，留约 10° 死区。
export const FOOT_PITCH={third:[-1.25,.6],first:[-1.4,1.4]}
export const footPitchRange=mode=>mode==='first'?FOOT_PITCH.first:FOOT_PITCH.third

// 只有继续向极限推时才减速，反向拖动立刻脱离极限区。不会积存越界后的角度。
export function tiltPitch(pitch,delta,min=-1.49,max=1.51,curve=quality.curve){
  pitch=Math.max(min,Math.min(max,pitch))
  if(!Number.isFinite(delta)||!delta)return pitch
  // 减速带中速度按剩余距离的平方根衰减。积分后能在有限行程内
  // 以零速度到达限位，拆成多次同向事件与一次拖动的结果一致。
  const width=Math.min((max-min)/2,curve==='soft'?.38:curve==='linear'?.06:.24)
  const sign=Math.sign(delta),limit=sign>0?max:min
  const gap=Math.max(0,(limit-pitch)*sign),amount=Math.abs(delta)
  const linear=Math.max(0,gap-width)
  if(amount<=linear)return pitch+delta
  const remaining=Math.max(0,Math.sqrt(Math.min(gap,width)/width)-(amount-linear)/(2*width))
  return limit-sign*width*remaining*remaining
}

// 真实朝向立即更新。镜头叠加一个受限的临界阻尼弹簧，快速转头后轻微回到落点。
// 仅渲染使用这个偏角，行走方向、存档、下一次输入和点击都不累积弹簧误差。
export function makeLookSpring(){
  const view={x:0,y:0}
  let dx=0,dy=0,sx=0,sy=0,vx=0,vy=0
  function reset(){dx=dy=sx=sy=vx=vy=view.x=view.y=0}
  function push(x,y){
    dx+=x;dy+=y
    if(x*sx<0)sx=0
    if(y*sy<0)sy=0
  }
  function impulse(speed){
    const t=Math.min(1,Math.max(0,(Math.abs(speed)-1.1)/6.6))
    return Math.sign(speed)*t*t*(3-2*t)
  }
  function step(dt,amount=quality.rebound){
    if(!(amount>0)||dt>.12){reset();return view}
    if(!(dt>0))return view
    const decay=Math.exp(-dt/.023)
    const inputY=dy,previousY=view.y
    sx=decay*sx+(1-decay)*dx/dt
    sy=decay*sy+(1-decay)*dy/dt
    dx=dy=0
    const gx=amount*.046*impulse(sx)
    const gy=amount*.018*impulse(sy)
    const w=56,d=Math.exp(-w*dt)
    const ax=view.x-gx,ay=view.y-gy
    const bx=(vx+w*ax)*dt,by=(vy+w*ay)*dt
    view.x=gx+(ax+bx)*d
    view.y=gy+(ay+by)*d
    vx=(vx-w*bx)*d;vy=(vy-w*by)*d
    // 快拖转微调时，弹簧回落不能抵消仍在进行的纵向拖动。
    if(inputY&&(view.y-previousY)/inputY<-.5){
      view.y=previousY-inputY*.5
      vy=0
    }
    if(!gx&&Math.abs(view.x)<1e-6&&Math.abs(vx)<1e-4)view.x=vx=0
    if(!gy&&Math.abs(view.y)<1e-6&&Math.abs(vy)<1e-4)view.y=vy=0
    return view
  }
  return {push,step,reset}
}

export function attachLook(element,turn,{allow=()=>true,allowLock=false,start}={}){
  const curve=makeLookCurve()
  const guard=makePitchGuard(window)
  let pointer=null,x=0,y=0,lastTouch=false
  const release=e=>{
    if(e?.pointerId!=null&&pointer!==e.pointerId)return
    const id=pointer;pointer=null
    if(id!=null && element.hasPointerCapture?.(id))element.releasePointerCapture(id)
  }
  function down(e){
    if(e.isPrimary!==false)lastTouch=e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents===true
    if(pointer!=null||(e.isPrimary===false&&e.pointerType!=='touch')||e.button!==0||!allow()||document.pointerLockElement)return
    pointer=e.pointerId;x=e.clientX;y=e.clientY
    try{ element.setPointerCapture(pointer) }catch{ /* 系统合成事件可能没有实际指针 */ }
    curve.reset(e.timeStamp)
    start?.()
  }
  function move(e){
    if(document.pointerLockElement||pointer!==e.pointerId)return
    if(!(e.buttons&1)&&e.pointerType==='mouse'){release(e);return}
    const dx=e.clientX-x,dy=e.clientY-y
    x=e.clientX;y=e.clientY
    if((dx||dy)&&allow()){
      const touch=e.pointerType==='touch'
      const gain=curve.sample(dx,dy,e.timeStamp,touch)
      turn(dx,guard(dy,touch,radiansForDrag(1,touch,gain,true)),touch,gain)
      lookInput.at=e.timeStamp;lookInput.sequence++
    }
  }
  function relative(e){
    if(document.pointerLockElement===element&&allow()&&(e.movementX||e.movementY)){
      const gain=curve.sample(e.movementX,e.movementY,e.timeStamp)
      turn(e.movementX,guard(e.movementY,false,radiansForDrag(1,false,gain,true)),false,gain)
      lookInput.at=e.timeStamp;lookInput.sequence++
    }
  }
  async function lock(e){
    // 连续触屏微调会合成鼠标双击。没有来源信息时看最近一次主指针按下，真鼠标随时可以接管。
    if(e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents||(!e.pointerType&&lastTouch))return
    if(!allowLock||!allow()||document.body.classList.contains('photo-mode')||!element.requestPointerLock)return
    release()
    try{ await element.requestPointerLock({unadjustedMovement:true}) }
    catch{ try{ await element.requestPointerLock() }catch{ /* 内嵌浏览器仍可拖动 */ } }
  }
  function reset(){curve.reset();release()}
  const oldStyle=element.style.touchAction
  element.style.touchAction='none'
  element.addEventListener('pointerdown',down)
  element.addEventListener('pointermove',move)
  element.addEventListener('pointerup',release)
  element.addEventListener('pointercancel',release)
  element.addEventListener('lostpointercapture',release)
  window.addEventListener('blur',reset)
  if(allowLock){
    element.addEventListener('dblclick',lock)
    document.addEventListener('mousemove',relative)
    document.addEventListener('pointerlockchange',reset)
  }
  return ()=>{
    release()
    if(document.pointerLockElement===element)document.exitPointerLock()
    element.style.touchAction=oldStyle
    element.removeEventListener('pointerdown',down)
    element.removeEventListener('pointermove',move)
    element.removeEventListener('pointerup',release)
    element.removeEventListener('pointercancel',release)
    element.removeEventListener('lostpointercapture',release)
    window.removeEventListener('blur',reset)
    element.removeEventListener('dblclick',lock)
    document.removeEventListener('mousemove',relative)
    document.removeEventListener('pointerlockchange',reset)
  }
}
