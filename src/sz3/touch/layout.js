// Coordinates are relative to the viewport *inside* the safe area. Layout only
// runs on resize / preference changes. Pointer movement does not relayout HUD.
const bound=(x,a,b)=>Math.max(a,Math.min(b,x))
const gap=12
const minHit=44

// These are two independent buttons, not a resized joystick. Keep the
// physical left and right turns in that order when mirroring the cluster.
function turnKeys(zone,pad,assist,buttonSize){
  if(assist){
    const half={width:'50%',height:'50%',bottom:0}
    return {left:{...half,left:0},right:{...half,right:0}}
  }
  const size=Math.min((zone.width-gap-8)/2,Math.max(48,60*buttonSize))
  const half=size+gap/2
  const inset=Math.min(12,zone.width/2-half)
  const centre=zone.left+bound(pad.left+pad.width/2,half+inset,zone.width-half-inset)
  const key={width:size,height:size,bottom:pad.bottom}
  return {left:{...key,left:centre-half},right:{...key,left:centre+gap/2}}
}

function arrangements(scale,portrait,drive,assist,edge){
  const button=n=>Math.max(minHit,Math.round(n*scale))
  const main=button(drive?(portrait?64:76):(portrait?60:72))
  const sub=button(drive?(portrait?52:56):(portrait?48:52))
  const pitch=sub+gap,step=(main+sub)/2+gap
  const base=edge+main/2
  const positions={}
  function add(key,x,y,d=sub){positions[key]={x:base+x,y:base+y,d}}
  if(assist){
    // Keep the whole column inside the outer 95px (83px brake + 12px
    // minimum inset). The half-screen turn labels reserve this in touch.css.
    const offset=Math.min(0,95-main-edge)
    add('left',offset,0,main)
    add('horn',offset,step)
    add('car',offset,step+pitch)
    add('view',offset,step+pitch*2)
  }else if(drive){
    add('right',0,0,main)
    add('left',step,portrait?sub*.6:0)
    add('park',step,pitch+(portrait?sub*.6:0))
    add('horn',0,step)
    add('car',0,step+pitch)
    if(portrait)add('view',0,step+pitch*2)
    else add('view',step+pitch,pitch)
  }else if(portrait){
    add('left',0,0,main)
    ;['right','gesture','view','run','car'].forEach((slot,i)=>add(slot,0,step+i*pitch))
  }else{
    add('left',0,0,main)
    // At 315° the final button would sit beyond the right edge. Compress
    // the fan and grow its radius just enough for a 12 px finger gap.
    const reach=base-sub/2-7
    let radius=Math.max(96*scale,step)
    const spread=()=>Math.PI/2+Math.asin(reach/radius)
    while(2*radius*Math.sin(spread()/6)<pitch+.1)radius++
    const arc=spread()/3
    ;['right','gesture','view','run'].forEach((slot,i)=>{
      add(slot,radius*Math.cos(arc*i),radius*Math.sin(arc*i))
    })
    add('car',radius+pitch,pitch)
  }
  return positions
}

export function touchLayout(w,h,prefs,driving){
  const portrait=h>=w,mirror=prefs.mirror
  const assist=driving&&portrait&&prefs.portrait==='assist'
  const edge=Math.min(24,Math.max(12,Math.min(w,h)-320))
  // Short portrait HUD starts the notice at about 140px. Leave room
  // for one line and a gap. The guide measures any additional wrapping.
  const header=portrait&&!driving?Math.min(184,h*.36):Math.min(96,h*.26)
  const area=portrait?(driving ? .5 : .45):.7
  const height=h*area
  let width=w*(portrait?(driving ? .58 : .72):.45)
  let keys
  for(let s=prefs.buttonSize;;s-=.025){
    keys=arrangements(s,portrait,driving,assist,edge)
    if(s<=.6)break
    // In landscape two more actions can sit one pitch above the car.
    if(!portrait&&!driving&&keys.car.y+1.5*keys.car.d+gap>=h-header)continue
    if(Object.values(keys).every(({x,y,d})=>y+d/2<h-header&&x+d/2<w*.55))break
  }
  if(!driving){
    const {x,d}=keys.car
    const pitch=d+gap
    // Reserve the entire contextual row, even before the next nearby
    // action mounts. Keep the horizontal pitch used by the bench stack.
    if(portrait&&x+2*pitch+d/2+gap>w-width)
      keys.car.y=Math.max(keys.car.y,Math.ceil(height)+gap+d/2)
    const {y}=keys.car
    keys.near2=portrait?{x:x+pitch,y,d}:{x,y:y+pitch,d}
    keys.near3=portrait?{x:x+2*pitch,y,d}:{x:x-pitch,y:y+pitch,d}
  }
  const buttons={}
  for(const [slot,{x,y,d}] of Object.entries(keys)){
    buttons[slot]={left:(mirror?x:w-x)-d/2,bottom:y-d/2,width:d,height:d}
  }
  // A floating pad can touch every edge of its zone. Limit the zone by
  // every key that reaches its vertical band, before applying the mirror.
  for(const {x,y,d} of Object.values(keys)){
    if(y-d/2<height+gap)width=Math.min(width,w-x-d/2-gap)
  }
  const zone={left:mirror?w-width:0,bottom:0,width,height}
  const radius=Math.min(56*prefs.stickSize,width/2-5,zone.height/2-5)
  const bar=driving&&portrait
  const padH=bar?Math.max(48,radius*.92):radius*2
  const padW=bar?Math.min(width-12,radius*2.65):radius*2
  const cx=portrait?width*.5:Math.min(width/2,edge+padW/2)
  const pad={left:(mirror?width-cx:cx)-padW/2,bottom:edge,width:padW,height:padH}
  const handStart=cx+padW/2
  const handEnd=keys.right?w-keys.right.x-keys.right.d/2:w
  const compact=!portrait&&handEnd-handStart<230
  const handX=portrait?Math.max(width*.5,Math.min(116,(w-keys.left.x-keys.left.d/2)/2)):
    compact?(handStart+handEnd)/2:Math.min(w*.5,handEnd-114)
  const turns=driving?turnKeys(zone,pad,assist,prefs.buttonSize):null
  return {portrait,assist,zone,pad,buttons,turns,handX:mirror?w-handX:handX,
    handBottom:portrait?edge+padH+14:9,compact}
}

export function placeStick(zone,pad,x,y,fixed){
  const {width:w,height:h}=pad
  return {
    left:fixed?pad.left:bound(x-w/2,0,zone.width-w),
    bottom:fixed?pad.bottom:bound(y-h/2,0,zone.height-h),
    width:w,height:h
  }
}
