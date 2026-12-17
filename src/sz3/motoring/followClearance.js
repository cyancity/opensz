// All distances are street units. The boom runs opposite (sx,sz).
// Aim at the car, even after correcting the orbit. Do not turn the vehicle,
// consume input, hide buildings or change the first-person seat.
const pivot=.33, pad=.085, radius=.105
export function createBoom(){
  return {hit:{shape:null},turn:0,low:false,cap:Infinity,limit:0,sx:0,sz:0,height:0,dist:0,slope:0}
}

// Tangents of the pole inflated by the camera footprint. Use the nearer
// side, keeping the previous side right over the centre to avoid chatter.
function poleTurn(shape,x,z,sx,sz,r,previous,other=false){
  if(!shape?.r||shape.base>0)return 0
  const a=x-shape.x,b=z-shape.z
  const to=Math.atan2(a*sz-b*sx,a*sx+b*sz)
  const edge=Math.asin(Math.min(1,(shape.r+r+.014)/Math.hypot(a,b)))
  const side=previous&&Math.abs(to)<.17?Math.sign(previous):to>0?-1:1
  const turn=to+(other?-side:side)*edge
  return Math.abs(turn)<1.34?turn:0
}

// Test the entire corrected arm, never interpolate the camera through a
// trunk. If a second obstacle is suspended, try one pass below its lip.
function tryArm(b,sweep,x,z,sx,sz,dist,height,turn,minimum){
  const c=Math.cos(turn),s=Math.sin(turn)
  const u=sx*c+sz*s,w=sz*c-sx*s
  const probe=dist+pad
  let cap=Infinity
  for(let i=0;i<2;i++){
    const slope=(height-pivot)/dist
    const t=sweep(x,z,x-u*probe,z-w*probe,radius,pivot,pivot+slope*probe,b.hit)
    const reach=t===1?dist:probe*t-pad
    const bottom=b.hit.shape?.base
    if(i===0&&bottom>.44&&height>bottom-.065&&reach<minimum){
      height=cap=bottom-.065
      continue
    }
    if(reach<minimum)return false
    b.sx=u;b.sz=w;b.turn=turn;b.dist=dist;b.limit=reach
    b.slope=slope;b.height=height
    b.cap=Math.min(cap,bottom>pivot?bottom-.045:Infinity)
    return true
  }
  return false
}

// The normal path does exactly one sweep. Alternate shots are only needed
// for a severe obstruction or while easing out of the previous detour.
export function fitBoom(b,sweep,x,z,sx,sz,dist,height,high,dt,reset){
  const probe=dist+pad,slope=(height-pivot)/dist
  b.hit.shape=null
  const fraction=sweep(x,z,x-sx*probe,z-sz*probe,radius,pivot,pivot+slope*probe,b.hit)
  const safe=fraction<1?probe*fraction-pad:dist
  const shape=b.hit.shape
  const resetOrbit=reset||sx*b.sx+sz*b.sz<.18
  const previous=resetOrbit?0:b.turn
  const under=!resetOrbit&&b.low&&b.height<height-.003
  const eased=under?height-(height-b.height)*Math.exp(-9*dt):height
  b.low=false
  b.turn=0;b.sx=sx;b.sz=sz;b.dist=dist;b.height=height;b.slope=slope
  b.cap=shape?.base>pivot+.05?shape.base-.045:Infinity
  b.limit=Math.max(.37,safe)
  if(!shape||safe>=.68){
    // As the obstacle clears, unwind the correction along a tested arc.
    // Abrupt user yaw reversals discard the old shoulder immediately.
    const turn=previous*Math.exp(-12*dt)
    if((Math.abs(turn)>.004||under)&&
      tryArm(b,sweep,x,z,sx,sz,dist,eased,Math.abs(turn)>.004?turn:0,Math.min(.76,b.limit))){
      b.low=b.height<height-.003
    }
    return
  }

  // A rigid .37 u minimum can put a side-looking camera right through a
  // trunk. Keep a shoulder shot long enough to see the whole rear axle.
  // Convert a steep requested orbit into a lower one at the same radius.
  // Merely flattening its pitch crops long cars on a portrait phone.
  const target=Math.min(1.68,Math.hypot(dist,height-pivot))
  let pole=shape
  if(shape.base>.44){
    const low=Math.min(height,shape.base-.065)
    const length=high?.37:target
    if(tryArm(b,sweep,x,z,sx,sz,length,low,0,high?.37:.68)){
      b.low=b.height<height-.003
      return
    }
    pole=b.hit.shape
  }
  if(pole?.r&&!pole.base){
    for(let i=0;i<2;i++){
      const turn=poleTurn(pole,x,z,sx,sz,radius,previous,i===1)
      if(turn&&tryArm(b,sweep,x,z,sx,sz,target,Math.min(height,.88),turn,.68)){
        b.low=b.height<height-.003
        return
      }
    }
  }

  // Boxed in against a full-height wall. Prefer greater pitch to putting
  // the near plane inside the boot. The available space wins over the
  // usual minimum, including in a side view and while paused.
  const room=Math.max(.012,Math.min(.68,safe+pad-.012))
  const lift=Math.min(.96,pivot+1.52*room)
  if(lift>.44&&sweep(x,z,x-sx*room,z-sz*room,radius,pivot,lift+.04)===1){
    b.dist=b.limit=room;b.slope=(lift-pivot)/room;b.height=lift
    return
  }
  b.limit=Math.max(.012,safe)
  b.cap=Math.max(.35,pivot+slope*b.limit)
}

export function boomY(b,arm,kick){
  const y=arm===b.dist?b.height:Math.max(.44,pivot+b.slope*arm)
  return Math.min(y+kick,b.cap,b.low?b.height:Infinity)
}

// Test the actual smoothed motorcycle eye, not just its future target.
// Never feed the corrected point back into the smoothing accumulator.
export function frameMoto(b,sweep,eye,look,x,y,z,dt,reset){
  const dx=x-eye.x,dz=z-eye.z,dist=Math.hypot(dx,dz)
  if(dist<.001)return
  fitBoom(b,sweep,x,z,dx/dist,dz/dist,dist,eye.y-y,false,dt,reset)
  if(!b.turn&&b.limit===dist&&b.height===eye.y-y)return
  eye.set(x-b.sx*b.limit,y+boomY(b,b.limit,0),z-b.sz*b.limit)
  const aim=Math.min(.64,b.limit*.56)
  look.set(x+b.sx*aim,y+.23,z+b.sz*aim)
}

// The walker can legally stand closer to a post than the camera's near
// plane. Swing just past it rather than hiding the whole player. Retest
// both the chosen shoulder and the intervening space under a low crown.
export function walkPastPole(camera,sweep,x,z,y,desired,ground,hit){
  const shape=hit.shape,dx=x-desired.x,dz=z-desired.z
  const dist=Math.hypot(dx,dz)
  if(dist<.38)return 0
  const sx=dx/dist,sz=dz/dist,h=y-ground
  const rise=Math.min(.083,Math.max(-.025,desired.y-y))
  const gap=Math.max(0,Math.hypot(x-shape.x,z-shape.z)-shape.r)
  const close=Math.min(.94,dist,.45+1.16*gap)
  for(let i=0;i<2;i++){
    const turn=poleTurn(shape,x,z,sx,sz,.05,hit.pole===shape?hit.turn:0,i===1)
    if(!turn)continue
    const c=Math.cos(turn),s=Math.sin(turn)
    // Ease in from the unmodified arm as the outside edge starts to touch.
    const reach=dist+(close-dist)*Math.min(1,Math.abs(turn)*1.8)
    const u=-(sx*c+sz*s)*reach,w=-(sz*c-sx*s)*reach
    const t=sweep(x,z,x+u,z+w,.05,h,h+rise)
    const k=t<1?Math.max(0,t-.045):1
    if(k*reach<.35)continue
    camera.position.set(x+u*k,y+rise*k,z+w*k)
    hit.shape=null;hit.pole=shape;hit.turn=turn
    return k*reach/dist
  }
  return 0
}
